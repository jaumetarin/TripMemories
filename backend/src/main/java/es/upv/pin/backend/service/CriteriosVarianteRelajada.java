package es.upv.pin.backend.service;

import es.upv.pin.backend.dto.ConfiguracionItinerarioDto;
import es.upv.pin.backend.dto.DiaItinerarioDto;
import es.upv.pin.backend.dto.RitmoDiarioDto;
import es.upv.pin.backend.model.EstadoLugar;
import es.upv.pin.backend.model.TipoBloqueItinerario;
import es.upv.pin.backend.service.SecuenciaVisitasService.Visita;
import java.time.Duration;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/** Reglas de negocio de la UT37 para generar una variante más relajada. */
public final class CriteriosVarianteRelajada {
    public static final String ETIQUETA = "Variante relajada";
    public static final int INCREMENTO_MARGEN = 10;
    public static final int INCREMENTO_DESCANSO = 10;
    public static final int MAXIMO_MINUTOS = 120;
    private static final Set<TipoBloqueItinerario> DESCANSOS = Set.of(
            TipoBloqueItinerario.DESCANSO, TipoBloqueItinerario.MARGEN, TipoBloqueItinerario.TIEMPO_LIBRE);

    private CriteriosVarianteRelajada() {}

    /** Amplía margen y duración del descanso respetando el máximo admitido por la configuración. */
    public static RitmoDiarioDto relajar(RitmoDiarioDto ritmo) {
        return new RitmoDiarioDto(ritmo.comidaInicio(), ritmo.comidaFin(), ritmo.descansoCadaMinutos(),
                Math.min(MAXIMO_MINUTOS, ritmo.descansoDuracionMinutos() + INCREMENTO_DESCANSO),
                Math.min(MAXIMO_MINUTOS, ritmo.margenMinutos() + INCREMENTO_MARGEN));
    }

    /**
     * Elige como máximo una visita del día. Nunca obligatorias ni la única visita del día.
     * Primero las visitas sin prioridad; las preferidas solo si no queda otra opción.
     * Entre las elegibles, la que más tiempo libera (duración + trayecto de llegada).
     */
    public static Optional<Visita> elegirRetirada(List<Visita> visitas, DiaItinerarioDto dia,
            ConfiguracionItinerarioDto config) {
        if (visitas.size() < 2) return Optional.empty();
        var sinPrioridad = visitas.stream().filter(v -> prioridad(v, config) != EstadoLugar.OBLIGATORIO
                && prioridad(v, config) != EstadoLugar.PREFERIDO).toList();
        var elegibles = !sinPrioridad.isEmpty() ? sinPrioridad
                : visitas.stream().filter(v -> prioridad(v, config) == EstadoLugar.PREFERIDO).toList();
        // A igualdad de tiempo liberado se retira la más tardía para alterar menos el inicio del día.
        Comparator<Visita> criterio = Comparator.comparingInt(v -> minutosLiberados(v, dia));
        criterio = criterio.thenComparingInt(visitas::indexOf);
        return elegibles.stream().max(criterio);
    }

    public static EstadoLugar prioridad(Visita visita, ConfiguracionItinerarioDto config) {
        return ReglasSeleccionLugares.estado(visita.candidato().lugar(), config);
    }

    public static int minutosLiberados(Visita visita, DiaItinerarioDto dia) {
        String id = visita.candidato().lugar().id();
        long trayecto = dia == null ? 0 : dia.bloques().stream()
                .filter(b -> b.tipo() == TipoBloqueItinerario.TRASLADO && id.equals(b.destinoId()))
                .mapToLong(b -> Duration.between(b.inicio(), b.fin()).toMinutes()).sum();
        return (int) (visita.candidato().duracionMinutos() + trayecto);
    }

    public static int minutosDescanso(DiaItinerarioDto dia) {
        return (int) dia.bloques().stream().filter(b -> DESCANSOS.contains(b.tipo()))
                .mapToLong(b -> Duration.between(b.inicio(), b.fin()).toMinutes()).sum();
    }

    public static int visitas(DiaItinerarioDto dia) {
        return (int) dia.bloques().stream().filter(b -> b.tipo() == TipoBloqueItinerario.VISITA).count();
    }
}
