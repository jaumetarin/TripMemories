package es.upv.pin.backend.service;

import com.stripe.exception.StripeException;
import com.stripe.model.Event;
import com.stripe.model.Invoice;
import com.stripe.model.StripeObject;
import com.stripe.model.Subscription;
import com.stripe.model.checkout.Session;
import es.upv.pin.backend.client.StripePasarelaClient;
import es.upv.pin.backend.model.EstadoSuscripcion;
import es.upv.pin.backend.model.Plan;
import es.upv.pin.backend.repository.SuscripcionRepository;
import es.upv.pin.backend.repository.SuscripcionRepository.Suscripcion;
import es.upv.pin.backend.repository.UsuarioRepository;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static es.upv.pin.backend.service.MetricaUsoService.Tipo.*;

@Service
public class StripeWebhookService {
    private final StripePasarelaClient stripe;
    private final SuscripcionRepository suscripciones;
    private final UsuarioRepository usuarios;
    private final MetricaUsoService metricas;

    public StripeWebhookService(StripePasarelaClient stripe, SuscripcionRepository suscripciones,
            UsuarioRepository usuarios, MetricaUsoService metricas) {
        this.stripe = stripe;
        this.suscripciones = suscripciones;
        this.usuarios = usuarios;
        this.metricas = metricas;
    }

    @Transactional(rollbackFor = StripeException.class)
    public void procesar(Event evento) throws StripeException {
        if (!suscripciones.registrarEvento(evento.getId(), evento.getType())) return;
        switch (evento.getType()) {
            case "checkout.session.completed", "checkout.session.expired",
                    "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed" ->
                    checkout((Session) datos(evento), evento);
            case "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted" -> {
                var suscripcion = (Subscription) datos(evento);
                sincronizarExistente(suscripcion.getCustomer(), suscripcion.getId(), evento);
            }
            case "invoice.paid", "invoice.payment_failed" -> {
                var factura = (Invoice) datos(evento);
                String suscripcion = suscripcionDeFactura(factura);
                if (suscripcion == null && factura.getParent() == null && factura.getId() != null && factura.getCustomer() != null
                        && suscripciones.usuarioDelCliente(factura.getCustomer()).isPresent()
                        && evento.getDataObjectDeserializer().getObject().isEmpty()) {
                    // El formato anterior a Basil no trae parent en el snapshot firmado.
                    suscripcion = suscripcionDeFactura(stripe.consultarFactura(factura.getId()));
                }
                sincronizarExistente(factura.getCustomer(), suscripcion, evento);
            }
            default -> { /* Stripe también puede enviar eventos que no afectan al plan. */ }
        }
    }

    private static StripeObject datos(Event evento) throws StripeException {
        var deserializador = evento.getDataObjectDeserializer();
        var objeto = deserializador.getObject();
        return objeto.isPresent() ? objeto.get() : deserializador.deserializeUnsafe();
    }

    private static String suscripcionDeFactura(Invoice factura) {
        var parent = factura.getParent();
        return parent != null && "subscription_details".equals(parent.getType()) && parent.getSubscriptionDetails() != null
                ? parent.getSubscriptionDetails().getSubscription() : null;
    }

    private void checkout(Session sesion, Event evento) throws StripeException {
        if (sesion.getId() == null || !"subscription".equals(sesion.getMode())) return;
        UUID usuario = bloquearCliente(sesion.getCustomer());
        if (usuario == null || !usuario.toString().equals(sesion.getClientReferenceId())) return;
        var previo = suscripciones.ultimoCheckout(usuario).orElse(null);
        if (previo == null || !previo.id().equals(sesion.getId()) || !"PENDIENTE".equals(previo.estado())) return;
        if ("checkout.session.expired".equals(evento.getType())) {
            suscripciones.cambiarCheckout(usuario, sesion.getId(), "EXPIRADA");
            return;
        }
        if ("checkout.session.async_payment_failed".equals(evento.getType())) {
            suscripciones.cambiarCheckout(usuario, sesion.getId(), "FALLIDA");
            return;
        }
        String estadoPago = sesion.getPaymentStatus();
        if (!"paid".equals(estadoPago) && !"no_payment_required".equals(estadoPago)) return;

        var actual = suscripciones.buscar(usuario).orElseThrow();
        if (sesion.getSubscription() == null || (actual.estado().concedePremium()
                && !Objects.equals(actual.suscripcionId(), sesion.getSubscription()))) return;

        EstadoSuscripcion estado = sincronizar(usuario, actual, sesion.getSubscription(), evento);
        actualizarCheckout(usuario, sesion.getId(), estado);
    }

    private void sincronizarExistente(String cliente, String remoto, Event evento) throws StripeException {
        if (remoto == null) return;
        UUID usuario = bloquearCliente(cliente);
        if (usuario == null) return;
        var actual = suscripciones.buscar(usuario).orElseThrow();
        // Solo una sesión local completada puede vincular una suscripción nueva.
        if (!remoto.equals(actual.suscripcionId())) return;

        EstadoSuscripcion estado = sincronizar(usuario, actual, remoto, evento);
        if (actual.estado() == EstadoSuscripcion.INACTIVA) {
            suscripciones.ultimoCheckout(usuario).ifPresent(checkout -> actualizarCheckout(usuario, checkout.id(), estado));
        }
    }

    private UUID bloquearCliente(String cliente) {
        if (cliente == null) return null;
        return suscripciones.usuarioDelCliente(cliente).flatMap(usuarios::bloquearPorId).map(u -> u.getId()).orElse(null);
    }

    private EstadoSuscripcion sincronizar(UUID usuario, Suscripcion actual, String remoto, Event evento) throws StripeException {
        // Consultar bajo el bloqueo del usuario resuelve entregas fuera de orden, incluso dentro del mismo segundo.
        var vigente = stripe.consultarSuscripcion(remoto);
        if (!remoto.equals(vigente.getId()) || !actual.clienteId().equals(vigente.getCustomer())
                || vigente.getMetadata() == null || !usuario.toString().equals(vigente.getMetadata().get("usuario_id"))) {
            return null;
        }
        var items = vigente.getItems();
        var item = items == null || items.getData() == null || items.getData().isEmpty() ? null : items.getData().getFirst();
        boolean esPremium = item != null && stripe.esPrecioPremium(item);
        EstadoSuscripcion estado = switch (vigente.getStatus()) {
            case "active", "trialing" -> esPremium ? EstadoSuscripcion.ACTIVA : EstadoSuscripcion.EXPIRADA;
            case "past_due" -> esPremium ? EstadoSuscripcion.PERIODO_GRACIA : EstadoSuscripcion.EXPIRADA;
            case "canceled" -> EstadoSuscripcion.CANCELADA;
            case "unpaid" -> EstadoSuscripcion.IMPAGADA;
            case "incomplete_expired", "paused" -> EstadoSuscripcion.EXPIRADA;
            case "incomplete" -> EstadoSuscripcion.INACTIVA;
            default -> throw new IllegalStateException("Estado de suscripción desconocido.");
        };
        boolean cancela = estado.concedePremium() && Boolean.TRUE.equals(vigente.getCancelAtPeriodEnd());
        suscripciones.guardarEstado(usuario, remoto, estado, cancela,
                item == null ? null : fecha(item.getCurrentPeriodStart()),
                item == null ? null : fecha(item.getCurrentPeriodEnd()), fecha(evento.getCreated()));
        Plan plan = estado.concedePremium() ? Plan.PREMIUM : Plan.FREE;
        if (usuarios.buscarPlan(usuario).orElseThrow() != plan) {
            usuarios.cambiarPlan(usuario, plan);
            if (plan == Plan.FREE) metricas.registrar(BAJADA_A_FREE, usuario, plan);
        }
        if (estado != actual.estado()) {
            switch (estado) {
                case ACTIVA -> metricas.registrar(actual.estado() == EstadoSuscripcion.PERIODO_GRACIA
                        ? PERIODO_GRACIA_RECUPERADO : SUSCRIPCION_ACTIVADA, usuario, plan);
                case PERIODO_GRACIA -> metricas.registrar(PERIODO_GRACIA_INICIADO, usuario, plan);
                case CANCELADA -> metricas.registrar(SUSCRIPCION_CANCELADA, usuario, plan);
                default -> { }
            }
        }
        return estado;
    }

    private void actualizarCheckout(UUID usuario, String sesion, EstadoSuscripcion estado) {
        if (estado == null || estado == EstadoSuscripcion.INACTIVA) return;
        suscripciones.cambiarCheckout(usuario, sesion, estado.concedePremium() ? "COMPLETADA" : "FALLIDA");
    }

    private static OffsetDateTime fecha(Long timestamp) {
        return timestamp == null ? null : Instant.ofEpochSecond(timestamp).atOffset(ZoneOffset.UTC);
    }
}
