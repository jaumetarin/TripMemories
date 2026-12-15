package es.upv.pin.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LugarFotoDto(
        @NotBlank @Size(max = 200) String nombre,
        @Size(max = 500) String direccion, @Size(max=2048) String id) {
    @com.fasterxml.jackson.annotation.JsonIgnore
    @jakarta.validation.constraints.AssertTrue(message="Indica una dirección o selecciona un lugar existente.")
    public boolean isDireccionValida() { return id != null && !id.isBlank() || direccion != null && !direccion.isBlank(); }
    public LugarFotoDto(String nombre, String direccion) { this(nombre,direccion,null); }
}
