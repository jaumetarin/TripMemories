package es.upv.pin.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LugarFotoDto(
        @NotBlank @Size(max = 200) String nombre,
        @NotBlank @Size(max = 500) String direccion) {}
