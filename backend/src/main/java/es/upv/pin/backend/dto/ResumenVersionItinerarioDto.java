package es.upv.pin.backend.dto;

import java.util.UUID;

public record ResumenVersionItinerarioDto(
        UUID id,
        int version,
        boolean actual,
        String etiqueta
) {
    public ResumenVersionItinerarioDto(UUID id, int version, boolean actual) {
        this(id, version, actual, null);
    }
}
