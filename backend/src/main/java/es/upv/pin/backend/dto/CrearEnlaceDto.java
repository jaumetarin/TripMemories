package es.upv.pin.backend.dto;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record CrearEnlaceDto(@NotNull(message = "Selecciona una versión del viaje.") UUID versionId) {}
