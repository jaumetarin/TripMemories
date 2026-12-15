package es.upv.pin.backend.dto;

import java.time.Instant;
import java.util.UUID;

/** Solo se entrega al propietario. La ruta incluye una credencial de consulta. */
public record EnlaceCompartidoDto(UUID id, UUID versionId, int version, Instant creadoEn,
        Instant caducaEn, Instant revocadoEn, boolean activo, String ruta) {}
