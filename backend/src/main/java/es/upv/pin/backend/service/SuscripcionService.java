package es.upv.pin.backend.service;

import com.stripe.exception.StripeException;
import es.upv.pin.backend.client.StripePasarelaClient;
import es.upv.pin.backend.model.EstadoSuscripcion;
import es.upv.pin.backend.model.Plan;
import es.upv.pin.backend.repository.SuscripcionRepository;
import es.upv.pin.backend.repository.SuscripcionRepository.Suscripcion;
import es.upv.pin.backend.repository.UsuarioRepository;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import static es.upv.pin.backend.service.MetricaUsoService.Tipo.CHECKOUT_INICIADO;
import static es.upv.pin.backend.service.MetricaUsoService.Tipo.PORTAL_ABIERTO;

@Service
public class SuscripcionService {
    public record CheckoutDto(String checkoutUrl, String sessionId) {}
    public record PortalDto(String portalUrl) {}
    public record ResultadoCheckoutDto(String sessionId, String estado, Plan planEfectivo, String mensaje) {}
    public record EstadoSuscripcionDto(boolean pagosHabilitados, Plan planEfectivo, EstadoSuscripcion estado,
            boolean enPeriodoGracia, boolean cancelaAlFinPeriodo, OffsetDateTime finPeriodoActual,
            OffsetDateTime graciaHasta, boolean tienePortal) {}

    private final StripePasarelaClient stripe;
    private final SuscripcionRepository suscripciones;
    private final UsuarioRepository usuarios;
    private final PlanService planes;
    private final MetricaUsoService metricas;

    public SuscripcionService(StripePasarelaClient stripe, SuscripcionRepository suscripciones,
            UsuarioRepository usuarios, PlanService planes, MetricaUsoService metricas) {
        this.stripe = stripe;
        this.suscripciones = suscripciones;
        this.usuarios = usuarios;
        this.planes = planes;
        this.metricas = metricas;
    }

    @Transactional(rollbackFor = StripeException.class)
    public CheckoutDto checkout(UUID usuarioId) throws StripeException {
        exigirStripe();
        var usuario = usuarios.bloquearPorId(usuarioId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.UNAUTHORIZED, "La cuenta ya no existe."));
        var suscripcion = suscripciones.buscar(usuarioId).orElse(null);
        if (suscripcion != null && suscripcion.estado().concedePremium()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya tienes una suscripción Premium.");
        }

        var previo = suscripciones.ultimoCheckout(usuarioId).orElse(null);
        if (previo != null && "PENDIENTE".equals(previo.estado())) {
            var sesion = stripe.consultarCheckout(previo.id());
            if ("open".equals(sesion.getStatus()) && sesion.getUrl() != null) {
                return new CheckoutDto(sesion.getUrl(), previo.id());
            }
            if ("expired".equals(sesion.getStatus())) {
                suscripciones.cambiarCheckout(usuarioId, previo.id(), "EXPIRADA");
            } else if ("complete".equals(sesion.getStatus()) && "unpaid".equals(sesion.getPaymentStatus())
                    && sesion.getSubscription() != null && suscripcionFallida(sesion.getSubscription())) {
                suscripciones.cambiarCheckout(usuarioId, previo.id(), "FALLIDA");
            } else {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Estamos comprobando tu contratación anterior.");
            }
        }

        String cliente = suscripcion == null ? null : suscripcion.clienteId();
        if (cliente == null) {
            cliente = stripe.crearCliente(usuarioId, usuario.getCorreo());
            suscripciones.guardarCliente(usuarioId, cliente);
        }
        var sesion = stripe.crearCheckout(usuarioId, cliente, previo == null ? "inicial" : previo.id());
        if (sesion.getId() == null || sesion.getUrl() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Stripe no ha devuelto una sesión de pago válida.");
        }
        suscripciones.guardarCheckout(usuarioId, sesion.getId());
        metricas.registrar(CHECKOUT_INICIADO, usuarioId, Plan.PREMIUM);
        return new CheckoutDto(sesion.getUrl(), sesion.getId());
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public EstadoSuscripcionDto estado(UUID usuarioId) {
        Plan plan = planes.actual(usuarioId);
        boolean habilitada = stripe.habilitada();
        return suscripciones.buscar(usuarioId).map(s -> new EstadoSuscripcionDto(habilitada, plan, s.estado(),
                s.estado() == EstadoSuscripcion.PERIODO_GRACIA, s.cancelaAlFinPeriodo(), s.finPeriodoActual(),
                s.graciaHasta(), habilitada && s.clienteId() != null))
                .orElseGet(() -> new EstadoSuscripcionDto(habilitada, plan, EstadoSuscripcion.INACTIVA, false, false, null, null, false));
    }

    public PortalDto portal(UUID usuarioId) throws StripeException {
        exigirStripe();
        var suscripcion = suscripciones.buscar(usuarioId).filter(s -> s.clienteId() != null).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.CONFLICT, "Todavía no tienes acceso al portal de Stripe."));
        String url = stripe.crearPortal(suscripcion.clienteId());
        if (url == null || url.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Stripe no ha devuelto un enlace al portal válido.");
        }
        metricas.registrar(PORTAL_ABIERTO, usuarioId, suscripcion.estado().concedePremium() ? Plan.PREMIUM : Plan.FREE);
        return new PortalDto(url);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ResultadoCheckoutDto resultadoCheckout(UUID usuario, String sesionId) {
        var sesion = suscripciones.buscarCheckout(usuario, sesionId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "No se ha encontrado la sesión de pago."));
        Plan plan = planes.actual(usuario);
        return switch (sesion.estado()) {
            case "PENDIENTE" -> new ResultadoCheckoutDto(sesion.id(), "PENDIENTE", plan, "Estamos comprobando tu pago.");
            case "COMPLETADA" -> plan == Plan.PREMIUM
                    ? new ResultadoCheckoutDto(sesion.id(), "ACTIVO", plan, "Tu plan Premium está activo.")
                    : new ResultadoCheckoutDto(sesion.id(), "FALLIDO", plan, "La suscripción de este pago ya no está activa.");
            case "CANCELADA" -> new ResultadoCheckoutDto(sesion.id(), "CANCELADO", plan, "Has cancelado el proceso de pago.");
            case "EXPIRADA" -> new ResultadoCheckoutDto(sesion.id(), "FALLIDO", plan, "La sesión de pago ha caducado.");
            default -> new ResultadoCheckoutDto(sesion.id(), "FALLIDO", plan, "No se ha podido confirmar tu pago.");
        };
    }

    public boolean gestionaPlan(UUID usuarioId) {
        return stripe.habilitada() || suscripciones.buscar(usuarioId).map(Suscripcion::clienteId).isPresent();
    }

    private boolean suscripcionFallida(String suscripcionId) throws StripeException {
        String estado = stripe.consultarSuscripcion(suscripcionId).getStatus();
        return "incomplete_expired".equals(estado) || "canceled".equals(estado);
    }

    private void exigirStripe() {
        if (!stripe.habilitada()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "La contratación con Stripe no está disponible.");
        }
    }
}
