package es.upv.pin.backend.dto;

import es.upv.pin.backend.model.EstadoLugar;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Resultado de solicitar una variante más relajada. Si no es viable, no hay propuesta
 * y el itinerario guardado se mantiene sin cambios.
 */
public record VarianteRelajadaDto(
        boolean viable,
        String explicacion,
        List<String> motivos,
        List<VisitaRetiradaDto> retiradas,
        List<String> obligatoriosConservados,
        RitmoDiarioDto ritmoOriginal,
        RitmoDiarioDto ritmoVariante,
        List<ComparacionDiaDto> dias,
        EstadoEdicionDto propuesta
) {
    public VarianteRelajadaDto {
        motivos = List.copyOf(motivos);
        retiradas = List.copyOf(retiradas);
        obligatoriosConservados = List.copyOf(obligatoriosConservados);
        dias = List.copyOf(dias);
    }

    public record VisitaRetiradaDto(LocalDate dia, UUID actividadId, String lugarId, String nombre,
            EstadoLugar prioridad, int minutosLiberados, String motivo) {}

    public record ComparacionDiaDto(LocalDate fecha, int visitasOriginal, int visitasVariante,
            int minutosDescansoOriginal, int minutosDescansoVariante) {}
}
