package es.upv.pin.backend.dto;

import java.util.UUID;

public record VersionItinerarioDto(
        UUID viajeId,
        ResumenVersionItinerarioDto resumen,
        ConfiguracionItinerarioDto configuracion,
        ItinerarioGeneradoDto itinerario
) {}
