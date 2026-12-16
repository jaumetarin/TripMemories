package es.upv.pin.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record ViajeExternoDto(@NotBlank @Size(max=160) String titulo,
        @NotBlank @Size(max=160) String destino, LocalDate fechaInicio, LocalDate fechaFin) {}
