package es.upv.pin.backend.service;

import es.upv.pin.backend.dto.DiaItinerarioDto;
import es.upv.pin.backend.model.TipoBloqueItinerario;
import es.upv.pin.backend.service.SecuenciaVisitasService.Visita;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;

/**
 * Reglas de negocio de la UT38 para generar una variante con menos desplazamientos.
 * La distancia en línea recta solo sirve para elegir órdenes candidatos: la comparación
 * con el original se hace siempre con los metros de los traslados del plan.
 */
public final class CriteriosMenosDesplazamientos {
    public static final String ETIQUETA = "Menos desplazamientos";
    /** Mejora mínima para anunciar una reducción: ambas condiciones a la vez. */
    public static final double MEJORA_MINIMA_METROS = 200;
    public static final double MEJORA_MINIMA_PROPORCION = 0.05;
    /** Órdenes que se comprueban con rutas reales por día, para acotar las consultas al servicio de rutas. */
    public static final int MAXIMO_CANDIDATOS_DIA = 2;
    /** Hasta este número de visitas se prueban todas las permutaciones; por encima, vecino más cercano y 2-opt. */
    static final int MAXIMO_PERMUTACION = 7;
    /** Diferencias menores en la estimación se consideran empate y no justifican cambiar el orden. */
    private static final double EMPATE_METROS = 1;

    private CriteriosMenosDesplazamientos() {}

    /** Suma de metros de todos los traslados del día: alojamiento, entre visitas y restaurante. */
    public static double metros(DiaItinerarioDto dia) {
        return dia.bloques().stream().filter(b -> b.tipo() == TipoBloqueItinerario.TRASLADO && b.distanciaMetros() != null)
                .mapToDouble(b -> b.distanciaMetros()).sum();
    }

    /** Solo se compara un día si todos sus traslados tienen distancia conocida. */
    public static boolean tramosCompletos(DiaItinerarioDto dia) {
        return dia.bloques().stream().filter(b -> b.tipo() == TipoBloqueItinerario.TRASLADO)
                .allMatch(b -> b.distanciaMetros() != null && Double.isFinite(b.distanciaMetros()) && b.distanciaMetros() >= 0);
    }

    public static boolean mejoraSuficiente(double original, double variante) {
        double ahorro = original - variante;
        return ahorro > 0 && ahorro >= MEJORA_MINIMA_METROS && ahorro >= original * MEJORA_MINIMA_PROPORCION;
    }

    /**
     * Órdenes del día más cortos que el actual según la distancia en línea recta desde el punto de inicio,
     * del más corto al más largo y como máximo {@link #MAXIMO_CANDIDATOS_DIA}. Vacío si el actual ya es el mejor
     * o si falta alguna coordenada.
     */
    public static List<List<Visita>> ordenesCandidatos(Double latitud, Double longitud, List<Visita> visitas) {
        if (visitas.size() < 2 || latitud == null || longitud == null) return List.of();
        if (visitas.stream().anyMatch(v -> v.candidato().lugar() == null
                || !IdentidadLugares.coordenadasValidas(v.candidato().lugar()))) return List.of();
        double actual = longitud(latitud, longitud, visitas);
        var candidatos = new ArrayList<List<Visita>>();
        if (visitas.size() <= MAXIMO_PERMUTACION) {
            permutar(new ArrayList<>(visitas), 0, candidatos);
        } else {
            candidatos.add(dosOpt(latitud, longitud, vecinoMasCercano(latitud, longitud, visitas)));
            candidatos.add(dosOpt(latitud, longitud, visitas));
        }
        var unicos = new LinkedHashSet<List<Visita>>(candidatos);
        return unicos.stream().filter(orden -> !orden.equals(visitas))
                .filter(orden -> longitud(latitud, longitud, orden) < actual - EMPATE_METROS)
                .sorted(Comparator.comparingDouble((List<Visita> orden) -> longitud(latitud, longitud, orden))
                        .thenComparing(orden -> orden.stream().map(v -> v.actividadId().toString()).toList().toString()))
                .limit(MAXIMO_CANDIDATOS_DIA).toList();
    }

    /** Longitud estimada del recorrido abierto que empieza en el punto de inicio. */
    static double longitud(double latitud, double longitud, List<Visita> orden) {
        double total = 0, lat = latitud, lon = longitud;
        for (var visita : orden) {
            var lugar = visita.candidato().lugar();
            total += IdentidadLugares.distanciaMetros(lat, lon, lugar.latitud(), lugar.longitud());
            lat = lugar.latitud();
            lon = lugar.longitud();
        }
        return total;
    }

    static List<Visita> vecinoMasCercano(double latitud, double longitud, List<Visita> visitas) {
        var pendientes = new ArrayList<>(visitas);
        var resultado = new ArrayList<Visita>();
        double lat = latitud, lon = longitud;
        while (!pendientes.isEmpty()) {
            final double desdeLat = lat, desdeLon = lon;
            var siguiente = pendientes.stream().min(Comparator.comparingDouble((Visita v) -> IdentidadLugares.distanciaMetros(
                    desdeLat, desdeLon, v.candidato().lugar().latitud(), v.candidato().lugar().longitud()))).orElseThrow();
            pendientes.remove(siguiente);
            resultado.add(siguiente);
            lat = siguiente.candidato().lugar().latitud();
            lon = siguiente.candidato().lugar().longitud();
        }
        return List.copyOf(resultado);
    }

    /** Invierte tramos mientras acorte el recorrido; el punto de inicio no se mueve. */
    static List<Visita> dosOpt(double latitud, double longitud, List<Visita> orden) {
        var actual = new ArrayList<>(orden);
        boolean mejora = true;
        while (mejora) {
            mejora = false;
            double mejor = longitud(latitud, longitud, actual);
            for (int i = 0; i < actual.size() - 1 && !mejora; i++) {
                for (int j = i + 1; j < actual.size() && !mejora; j++) {
                    var prueba = new ArrayList<>(actual);
                    java.util.Collections.reverse(prueba.subList(i, j + 1));
                    if (longitud(latitud, longitud, prueba) < mejor - EMPATE_METROS) {
                        actual = prueba;
                        mejora = true;
                    }
                }
            }
        }
        return List.copyOf(actual);
    }

    private static void permutar(List<Visita> visitas, int desde, List<List<Visita>> resultado) {
        if (desde == visitas.size()) { resultado.add(List.copyOf(visitas)); return; }
        for (int i = desde; i < visitas.size(); i++) {
            java.util.Collections.swap(visitas, desde, i);
            permutar(visitas, desde + 1, resultado);
            java.util.Collections.swap(visitas, desde, i);
        }
    }

    private static final java.time.format.DateTimeFormatter DIA =
            java.time.format.DateTimeFormatter.ofPattern("d 'de' MMMM", Locale.forLanguageTag("es-ES"));

    /** Fecha legible para los motivos, por ejemplo «6 de abril». */
    public static String dia(java.time.LocalDate fecha) {
        return fecha.format(DIA);
    }

    /** Explica por qué un orden más corto no vale, con el nombre del lugar y sin identificadores internos. */
    public static String motivoConflicto(List<es.upv.pin.backend.dto.IncidenciaEdicionDto> conflictos, List<Visita> visitas) {
        for (var conflicto : conflictos) {
            var nombre = visitas.stream().filter(v -> v.candidato().lugar().id().equals(conflicto.lugarId()))
                    .map(v -> v.candidato().lugar().nombre()).findFirst().orElse(null);
            if (nombre == null) continue;
            switch (conflicto.codigo()) {
                case HORARIO_INCOMPATIBLE -> { return "con el orden más corto, «" + nombre + "» quedaría fuera de su horario"; }
                case DISPONIBILIDAD_EXCEDIDA -> { return "con el orden más corto, «" + nombre + "» no cabría en el día"; }
                default -> { }
            }
        }
        if (conflictos.stream().anyMatch(c -> c.codigo() == es.upv.pin.backend.dto.IncidenciaEdicionDto.Codigo.DISTANCIA_EXCEDIDA)) {
            return "con el orden más corto, algún trayecto superaría la distancia máxima";
        }
        return "el orden más corto no encaja con los horarios y tiempos del día";
    }

    public static String formatear(double metros) {
        if (metros < 1000) return Math.round(metros) + " m";
        return String.format(Locale.forLanguageTag("es-ES"), "%.1f km", metros / 1000);
    }
}
