package es.upv.pin.backend.dto;

import jakarta.validation.constraints.Size;

public record LugarFotoDto(String nombre, String direccion, @Size(max=2048) String id) {
    @com.fasterxml.jackson.annotation.JsonIgnore
    @jakarta.validation.constraints.AssertTrue(message="Selecciona un lugar existente o indica un nombre de hasta 200 caracteres y una dirección de hasta 500.")
    public boolean isDatosValidos() {
        return id != null && !id.isBlank()
                || nombre != null && !nombre.isBlank() && nombre.length() <= 200
                && direccion != null && !direccion.isBlank() && direccion.length() <= 500;
    }
    public LugarFotoDto(String nombre, String direccion) { this(nombre,direccion,null); }
}
