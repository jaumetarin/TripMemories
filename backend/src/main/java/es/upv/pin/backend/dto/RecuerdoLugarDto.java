package es.upv.pin.backend.dto;

import java.util.UUID;

public record RecuerdoLugarDto(String lugarId, String nombre, String direccion,
        UUID albumId, String viajeTitulo, FotoDto foto) {}
