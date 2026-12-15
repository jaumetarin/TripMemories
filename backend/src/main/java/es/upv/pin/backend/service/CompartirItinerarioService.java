package es.upv.pin.backend.service;

import es.upv.pin.backend.dto.*;
import es.upv.pin.backend.repository.EnlaceCompartidoRepository;
import es.upv.pin.backend.repository.EnlaceCompartidoRepository.Guardado;
import es.upv.pin.backend.repository.ViajeRepository;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@Service
public class CompartirItinerarioService {
    private final EnlaceCompartidoRepository enlaces;
    private final ViajeRepository viajes;
    private final ConsultaViajeService consultas;
    private final VistaPublicaItinerario vista;
    private final TransactionTemplate transacciones;
    private final ObjectMapper json;
    private final SecureRandom aleatorio = new SecureRandom();
    private final Clock reloj = Clock.systemUTC();

    public CompartirItinerarioService(EnlaceCompartidoRepository enlaces, ViajeRepository viajes,
            ConsultaViajeService consultas, VistaPublicaItinerario vista, TransactionTemplate transacciones, ObjectMapper json) {
        this.enlaces = enlaces; this.viajes = viajes; this.consultas = consultas;
        this.vista = vista; this.transacciones = transacciones; this.json = json;
    }

    public List<EnlaceCompartidoDto> listar(UUID usuarioId, UUID viajeId) {
        comprobarPropiedad(usuarioId, viajeId);
        var ahora = reloj.instant();
        return enlaces.listar(usuarioId, viajeId).stream().map(e -> respuesta(e, ahora)).toList();
    }

    public EnlaceCompartidoDto crear(UUID usuarioId, UUID viajeId, UUID versionId) {
        return transacciones.execute(tx -> {
            // Mismo bloqueo que la edición/activación: comprueba propietario y serializa creaciones.
            viajes.bloquearParaActivarVersion(usuarioId, viajeId).orElseThrow(CompartirItinerarioService::noEncontrado);
            if (!enlaces.cuentaVerificada(usuarioId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Verifica tu correo para compartir el viaje.");
            }
            var version = consultas.recuperarVersionEnTransaccion(usuarioId, viajeId, versionId);
            // PostgreSQL conserva microsegundos: devolver la misma fecha al crear y al releer.
            var ahora = reloj.instant().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
            enlaces.retirarCaducado(versionId, ahora);
            var existente = enlaces.listar(usuarioId, viajeId).stream()
                    .filter(e -> e.versionId().equals(versionId) && e.revocado() == null && e.caduca().isAfter(ahora)).findFirst();
            // Repetir el clic no crea enlaces nuevos ni prolonga la vigencia.
            if (existente.isPresent()) return respuesta(existente.get(), ahora);
            byte[] secreto = new byte[32];
            aleatorio.nextBytes(secreto);
            String token = Base64.getUrlEncoder().withoutPadding().encodeToString(secreto);
            UUID id = UUID.randomUUID();
            Instant caduca = ahora.plus(Duration.ofDays(30));
            enlaces.insertar(id, versionId, token, json.writeValueAsString(vista.preparar(version)), ahora, caduca);
            return respuesta(new Guardado(id, versionId, version.resumen().version(), token, ahora, caduca, null), ahora);
        });
    }

    public void revocar(UUID usuarioId, UUID viajeId, UUID enlaceId) {
        transacciones.executeWithoutResult(tx -> {
            viajes.bloquearParaActivarVersion(usuarioId, viajeId).orElseThrow(CompartirItinerarioService::noEncontrado);
            if (!enlaces.revocar(usuarioId, viajeId, enlaceId, reloj.instant())) throw noEncontrado();
        });
    }

    public ItinerarioCompartidoDto consultar(String token) {
        if (token == null || !token.matches("[A-Za-z0-9_-]{43}")) throw noEncontrado();
        String contenido = enlaces.consultar(token, reloj.instant()).orElseThrow(CompartirItinerarioService::noEncontrado);
        return json.readValue(contenido, ItinerarioCompartidoDto.class);
    }

    private void comprobarPropiedad(UUID usuario, UUID viaje) {
        viajes.buscarPropio(usuario, viaje).orElseThrow(CompartirItinerarioService::noEncontrado);
    }

    private EnlaceCompartidoDto respuesta(Guardado enlace, Instant ahora) {
        boolean activo = enlace.revocado() == null && enlace.caduca().isAfter(ahora);
        return new EnlaceCompartidoDto(enlace.id(), enlace.versionId(), enlace.version(), enlace.creado(),
                enlace.caduca(), enlace.revocado(), activo, activo ? "#compartir=" + enlace.token() : null);
    }

    private static ResponseStatusException noEncontrado() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "El enlace o la versión solicitada no están disponibles.");
    }
}
