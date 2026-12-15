package es.upv.pin.backend.dto;

import es.upv.pin.backend.model.TipoBloqueItinerario;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Lista explícita de campos públicos; no reutilizar los DTO privados del viaje. */
public record ItinerarioCompartidoDto(String destino, int version, List<Dia> dias) {
    public record Dia(LocalDate fecha, List<Bloque> bloques) {}
    public record Bloque(TipoBloqueItinerario tipo, LocalDateTime inicio, LocalDateTime fin,
            Lugar lugar, boolean pendienteConfirmacion) {}
    public record Lugar(String nombre, String direccion, Double latitud, Double longitud) {}
}
