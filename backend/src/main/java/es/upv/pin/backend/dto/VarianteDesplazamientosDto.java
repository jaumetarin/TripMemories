package es.upv.pin.backend.dto;

import java.time.LocalDate;
import java.util.List;

/**
 * Resultado de solicitar una variante con menos desplazamientos (UT38). Si no es viable,
 * no hay propuesta ni cifras de la variante: el itinerario guardado se mantiene y nunca
 * se anuncia como reducido un recorrido igual o mayor.
 */
public record VarianteDesplazamientosDto(
        boolean viable,
        String explicacion,
        List<String> motivos,
        double metrosOriginal,
        Double metrosVariante,
        Double ahorroMetros,
        Integer ahorroPorcentaje,
        List<ComparacionDiaDto> dias,
        List<String> obligatoriosConservados,
        EstadoEdicionDto propuesta
) {
    public VarianteDesplazamientosDto {
        motivos = List.copyOf(motivos);
        dias = List.copyOf(dias);
        obligatoriosConservados = List.copyOf(obligatoriosConservados);
    }

    /** Comparación de un día con la misma magnitud: metros de todos sus traslados. */
    public record ComparacionDiaDto(LocalDate fecha, double metrosOriginal, double metrosVariante,
            boolean ordenCambiado, List<String> ordenOriginal, List<String> ordenVariante) {
        public ComparacionDiaDto {
            ordenOriginal = List.copyOf(ordenOriginal);
            ordenVariante = List.copyOf(ordenVariante);
        }
    }
}
