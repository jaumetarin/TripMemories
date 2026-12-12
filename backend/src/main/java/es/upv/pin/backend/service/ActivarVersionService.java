package es.upv.pin.backend.service;

import es.upv.pin.backend.dto.ActivarVersionDto;
import es.upv.pin.backend.dto.ViajeActualizadoDto;
import es.upv.pin.backend.exception.RevisionViajeException;
import es.upv.pin.backend.repository.ViajeRepository;
import java.util.Objects;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ActivarVersionService {

    private final ViajeRepository viajes;
    private final ConsultaViajeService consultas;
    private final TransactionTemplate transacciones;

    public ActivarVersionService(
            ViajeRepository viajes,
            ConsultaViajeService consultas,
            TransactionTemplate transacciones
    ) {
        this.viajes = viajes;
        this.consultas = consultas;
        this.transacciones = transacciones;
    }

    public ViajeActualizadoDto activar(
            UUID usuarioId,
            UUID viajeId,
            UUID versionId,
            ActivarVersionDto entrada
    ) {
        Objects.requireNonNull(usuarioId, "Falta el usuario autenticado.");
        Objects.requireNonNull(viajeId, "Falta el identificador del viaje.");
        Objects.requireNonNull(versionId, "Falta el identificador de la versión.");

        if (entrada == null
                || entrada.revision() == null
                || entrada.revision() < 1) {
            throw new IllegalArgumentException(
                    "Indica una revisión positiva del viaje."
            );
        }

        return transacciones.execute(estado -> {
            var viaje = viajes.bloquearParaActivarVersion(
                    usuarioId,
                    viajeId
            ).orElseThrow(() -> new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "No se ha encontrado el viaje."
            ));

            if (viaje.revision() != entrada.revision()) {
                throw new RevisionViajeException();
            }

            var version = consultas.recuperarVersionEnTransaccion(
                    usuarioId,
                    viajeId,
                    versionId
            );

            if (version.resumen().actual()) {
                return new ViajeActualizadoDto(viajeId, viaje.revision());
            }

            var configuracion = version.configuracion();

            boolean actualizado = viajes.actualizarViaje(
                    usuarioId,
                    viajeId,
                    entrada.revision(),
                    viaje.titulo(),
                    configuracion.destino().nombre(),
                    configuracion.disponibilidad().llegada().toLocalDate(),
                    configuracion.disponibilidad().salida().toLocalDate()
            );

            if (!actualizado) {
                throw new RevisionViajeException();
            }

            viajes.marcarItinerariosAnteriores(usuarioId, viajeId);

            if (!viajes.marcarVersionActual(usuarioId, viajeId, versionId)) {
                throw new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "No se ha encontrado la versión del viaje."
                );
            }

            return new ViajeActualizadoDto(
                    viajeId,
                    viaje.revision() + 1
            );
        });
    }
}
