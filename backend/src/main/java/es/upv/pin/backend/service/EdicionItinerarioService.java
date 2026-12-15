package es.upv.pin.backend.service;

import es.upv.pin.backend.dto.*;
import es.upv.pin.backend.dto.EstadoEdicionDto.*;
import es.upv.pin.backend.dto.IncidenciaEdicionDto.*;
import es.upv.pin.backend.dto.VarianteRelajadaDto.*;
import es.upv.pin.backend.model.*;
import es.upv.pin.backend.service.SecuenciaVisitasService.Visita;
import jakarta.servlet.http.HttpSession;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class EdicionItinerarioService {
    private static final String ATRIBUTO = EdicionItinerarioService.class.getName();
    private final ContextoEdicionService contexto;
    private final SecuenciaVisitasService secuencias;
    private final NecesidadesRutasEdicionService necesidades;
    private final ResolucionRutasEdicionService rutas;
    private final ReconstruccionDiaService reconstruccion;
    private final ValidadorPlanService validador;
    private final ViajeService escritura;

    public EdicionItinerarioService(ContextoEdicionService contexto, SecuenciaVisitasService secuencias,
            NecesidadesRutasEdicionService necesidades, ResolucionRutasEdicionService rutas,
            ReconstruccionDiaService reconstruccion, ValidadorPlanService validador, ViajeService escritura) {
        this.contexto = contexto;
        this.secuencias = secuencias;
        this.necesidades = necesidades;
        this.rutas = rutas;
        this.reconstruccion = reconstruccion;
        this.validador = validador;
        this.escritura = escritura;
    }

    public EstadoEdicionDto iniciar(UUID usuario, UUID viajeId, long revision, HttpSession sesion) {
        var base = contexto.recuperar(usuario, viajeId, revision);
        var estado = estado(sesion);
        synchronized (estado) {
            var borrador = inicial(usuario, base, null);
            estado.borradores.put(viajeId, borrador);
            while (estado.borradores.size() > 3) estado.borradores.pollFirstEntry();
            return respuesta(borrador);
        }
    }

    private static Borrador inicial(UUID usuario, ViajeGuardadoDto base, String etiqueta) {
        var visitas = new LinkedHashMap<LocalDate, List<Visita>>();
        var dias = new LinkedHashMap<LocalDate, DiaItinerarioDto>();
        for (var dia : base.itinerario().dias()) {
            var delDia = new ArrayList<Visita>();
            for (int i = 0; i < dia.bloques().size(); i++) {
                var bloque = dia.bloques().get(i);
                if (bloque.tipo() != TipoBloqueItinerario.VISITA) continue;
                int orden = i + 1;
                var referencia = base.actividades().stream()
                        .filter(a -> a.dia().equals(dia.fecha()) && a.orden() == orden).findFirst()
                        .orElseThrow(() -> conflicto("Falta la referencia de una visita guardada."));
                if (bloque.candidato() == null) throw conflicto("Una visita no contiene datos editables.");
                delDia.add(new Visita(referencia.id(), bloque.candidato()));
            }
            visitas.put(dia.fecha(), List.copyOf(delDia));
            dias.put(dia.fecha(), dia);
        }
        return new Borrador(usuario, base, visitas, dias, new LinkedHashMap<>(), false, etiqueta);
    }

    /**
     * UT37: propone una variante con menos visitas opcionales y más margen y descanso.
     * El viaje guardado no cambia hasta que el usuario confirma la propuesta; al guardarla
     * se crea una versión nueva y la original permanece en el historial.
     */
    public VarianteRelajadaDto relajar(UUID usuario, UUID viajeId, long revision, HttpSession sesion) {
        var base = contexto.recuperar(usuario, viajeId, revision);
        var estado = estado(sesion);
        synchronized (estado) {
            var original = inicial(usuario, base, null);
            var config = base.configuracion();
            var ritmoOriginal = config.ritmo();
            var obligatorios = original.visitas.values().stream().flatMap(List::stream)
                    .filter(v -> CriteriosVarianteRelajada.prioridad(v, config) == EstadoLugar.OBLIGATORIO)
                    .map(v -> v.candidato().lugar().nombre()).distinct().toList();
            var retiradas = new LinkedHashMap<LocalDate, Visita>();
            var motivos = new ArrayList<String>();
            original.visitas.forEach((fecha, lista) -> {
                var elegida = CriteriosVarianteRelajada.elegirRetirada(lista, original.dias.get(fecha), config);
                if (elegida.isPresent()) { retiradas.put(fecha, elegida.get()); return; }
                if (lista.isEmpty()) return;
                if (lista.size() == 1) {
                    motivos.add("El " + fecha + " solo tiene una visita («" + lista.get(0).candidato().lugar().nombre()
                            + "»); no se deja el día vacío.");
                } else {
                    motivos.add("El " + fecha + " solo tiene visitas obligatorias ("
                            + String.join(", ", lista.stream().map(v -> "«" + v.candidato().lugar().nombre() + "»").toList())
                            + "), que no se retiran.");
                }
            });
            if (retiradas.isEmpty()) {
                return noViable("No se consigue una variante más relajada viable: no hay visitas opcionales que se puedan retirar "
                        + "sin quitar obligatorios. No se ha eliminado ninguna visita y tu itinerario se mantiene sin cambios.",
                        motivos, obligatorios, ritmoOriginal);
            }

            var ritmos = new ArrayList<RitmoDiarioDto>();
            ritmos.add(CriteriosVarianteRelajada.relajar(ritmoOriginal));
            if (!ritmos.get(0).equals(ritmoOriginal)) ritmos.add(ritmoOriginal);
            List<String> conflictos = List.of();
            for (var ritmo : ritmos) {
                var configVariante = new ConfiguracionItinerarioDto(config.destino(), config.disponibilidad(),
                        config.alojamiento(), config.preferencias(), ritmo, config.alojamientoLocalizado(), config.selecciones());
                var baseVariante = new ViajeGuardadoDto(base.resumen(), configVariante, base.itinerario(), base.actividades());
                var borrador = inicial(usuario, baseVariante, CriteriosVarianteRelajada.ETIQUETA);
                var eliminadas = new LinkedHashMap<UUID, Eliminada>();
                for (var fecha : original.visitas.keySet()) {
                    var lista = original.visitas.get(fecha);
                    var retirada = retiradas.get(fecha);
                    if (retirada != null) {
                        lista = secuencias.eliminar(lista, retirada.actividadId());
                        eliminadas.put(retirada.actividadId(), new Eliminada(fecha, retirada));
                    }
                    borrador = proponer(borrador, fecha, lista, sesion);
                }
                borrador.eliminadas.putAll(eliminadas);
                var propuesta = respuesta(borrador);
                conflictos = propuesta.propuesta().incidencias().stream()
                        .filter(i -> i.nivel() == Nivel.CONFLICTO).map(IncidenciaEdicionDto::mensaje).distinct().toList();
                if (!conflictos.isEmpty()) continue;
                var comparacion = comparar(original, borrador);
                int descansoAntes = comparacion.stream().mapToInt(ComparacionDiaDto::minutosDescansoOriginal).sum();
                int descansoDespues = comparacion.stream().mapToInt(ComparacionDiaDto::minutosDescansoVariante).sum();
                int visitasAntes = comparacion.stream().mapToInt(ComparacionDiaDto::visitasOriginal).sum();
                int visitasDespues = comparacion.stream().mapToInt(ComparacionDiaDto::visitasVariante).sum();
                if (visitasDespues >= visitasAntes || descansoDespues <= descansoAntes) {
                    conflictos = List.of("La variante no reduce la densidad ni aumenta el tiempo de descanso.");
                    continue;
                }
                estado.borradores.put(viajeId, borrador);
                while (estado.borradores.size() > 3) estado.borradores.pollFirstEntry();
                var detalle = retiradas.entrySet().stream().map(e -> retirada(e.getKey(), e.getValue(), original, config)).toList();
                return new VarianteRelajadaDto(true, explicacion(detalle, obligatorios, ritmoOriginal, ritmo,
                        visitasAntes, visitasDespues, descansoAntes, descansoDespues), motivos, detalle, obligatorios,
                        ritmoOriginal, ritmo, comparacion, propuesta);
            }
            var todos = new ArrayList<>(motivos);
            conflictos.forEach(c -> todos.add("Conflicto al reorganizar: " + c));
            return noViable("No se consigue una variante más relajada viable: al retirar visitas opcionales el plan "
                    + "resultante tendría conflictos. No se ha eliminado ninguna visita y tu itinerario se mantiene sin cambios.",
                    todos, obligatorios, ritmoOriginal);
        }
    }

    private static VarianteRelajadaDto noViable(String explicacion, List<String> motivos, List<String> obligatorios,
            RitmoDiarioDto ritmo) {
        return new VarianteRelajadaDto(false, explicacion, motivos, List.of(), obligatorios, ritmo, ritmo, List.of(), null);
    }

    private static List<ComparacionDiaDto> comparar(Borrador original, Borrador variante) {
        return original.dias.keySet().stream().map(fecha -> {
            var antes = original.dias.get(fecha);
            var despues = variante.dias.get(fecha);
            return new ComparacionDiaDto(fecha, CriteriosVarianteRelajada.visitas(antes),
                    CriteriosVarianteRelajada.visitas(despues), CriteriosVarianteRelajada.minutosDescanso(antes),
                    CriteriosVarianteRelajada.minutosDescanso(despues));
        }).toList();
    }

    private static VisitaRetiradaDto retirada(LocalDate fecha, Visita visita, Borrador original,
            ConfiguracionItinerarioDto config) {
        var prioridad = CriteriosVarianteRelajada.prioridad(visita, config);
        var lugar = visita.candidato().lugar();
        return new VisitaRetiradaDto(fecha, visita.actividadId(), lugar.id(), lugar.nombre(), prioridad,
                CriteriosVarianteRelajada.minutosLiberados(visita, original.dias.get(fecha)),
                prioridad == EstadoLugar.PREFERIDO
                        ? "Es una visita preferida: se retira porque ese día no había visitas sin prioridad. Puedes restaurarla en el editor."
                        : "Visita sin prioridad marcada; es la que más tiempo libera ese día.");
    }

    private static String explicacion(List<VisitaRetiradaDto> retiradas, List<String> obligatorios,
            RitmoDiarioDto antes, RitmoDiarioDto despues, int visitasAntes, int visitasDespues,
            int descansoAntes, int descansoDespues) {
        var texto = new StringBuilder("Variante más relajada: de ").append(visitasAntes).append(" a ")
                .append(visitasDespues).append(" visitas y de ").append(descansoAntes).append(" a ")
                .append(descansoDespues).append(" minutos de descansos, márgenes y tiempo libre. ");
        long preferidas = retiradas.stream().filter(r -> r.prioridad() == EstadoLugar.PREFERIDO).count();
        if (preferidas > 0) texto.append("Atención: se retiran ").append(preferidas)
                .append(preferidas == 1 ? " visita preferida" : " visitas preferidas").append(" porque no había otras opcionales. ");
        if (despues.equals(antes)) {
            texto.append("No se pudieron ampliar márgenes ni descansos sin provocar conflictos, así que se mantienen. ");
        } else {
            texto.append("Margen entre actividades: ").append(antes.margenMinutos()).append(" → ")
                    .append(despues.margenMinutos()).append(" min; descanso: ").append(antes.descansoDuracionMinutos())
                    .append(" → ").append(despues.descansoDuracionMinutos()).append(" min. ");
        }
        texto.append(obligatorios.isEmpty() ? "No hay visitas obligatorias. "
                : "Se conservan todos los obligatorios. ");
        return texto.append("El itinerario original se conserva en el historial de versiones.").toString();
    }

    /**
     * UT38: propone una variante con las mismas visitas, cada una en su día, ordenadas por cercanía.
     * Solo se ofrece si los metros de los traslados bajan de verdad sin conflictos de horarios,
     * disponibilidad ni obligatorios. El viaje guardado no cambia hasta que el usuario confirma.
     */
    public VarianteDesplazamientosDto reducirDesplazamientos(UUID usuario, UUID viajeId, long revision, HttpSession sesion) {
        var base = contexto.recuperar(usuario, viajeId, revision);
        var estado = estado(sesion);
        synchronized (estado) {
            var original = inicial(usuario, base, null);
            var config = base.configuracion();
            var obligatorios = original.visitas.values().stream().flatMap(List::stream)
                    .filter(v -> ReglasSeleccionLugares.estado(v.candidato().lugar(), config) == EstadoLugar.OBLIGATORIO)
                    .map(v -> v.candidato().lugar().nombre()).distinct().toList();
            double metrosOriginal = original.dias.values().stream().mapToDouble(CriteriosMenosDesplazamientos::metros).sum();
            var alojamiento = config.alojamientoLocalizado();
            Double latitud = alojamiento != null ? alojamiento.latitud() : config.destino().latitud();
            Double longitud = alojamiento != null ? alojamiento.longitud() : config.destino().longitud();

            var motivos = new ArrayList<String>();
            var borrador = inicial(usuario, base, CriteriosMenosDesplazamientos.ETIQUETA);
            boolean reordenable = false;
            int diasSinRutas = 0;
            for (var fecha : original.visitas.keySet()) {
                var lista = original.visitas.get(fecha);
                var diaOriginal = original.dias.get(fecha);
                if (lista.size() < 2) continue;
                reordenable = true;
                if (!CriteriosMenosDesplazamientos.tramosCompletos(diaOriginal)) {
                    motivos.add("El " + CriteriosMenosDesplazamientos.dia(fecha) + " tiene trayectos sin distancia conocida, así que no se puede comparar con la misma medida.");
                    continue;
                }
                var ordenes = CriteriosMenosDesplazamientos.ordenesCandidatos(latitud, longitud, lista);
                if (ordenes.isEmpty()) {
                    motivos.add("El " + CriteriosMenosDesplazamientos.dia(fecha) + " ya sigue el orden más cercano entre sus visitas.");
                    continue;
                }
                // Una sola consulta con todas las rutas del día, en lugar de una por punto de salida y orden.
                var puntos = new ArrayList<PuntoRutaDto>();
                puntos.add(new PuntoRutaDto("referencia:inicio", latitud, longitud));
                lista.forEach(v -> puntos.add(new PuntoRutaDto(v.candidato().lugar().id(),
                        v.candidato().lugar().latitud(), v.candidato().lugar().longitud())));
                diaOriginal.bloques().stream().filter(b -> b.tipo() == TipoBloqueItinerario.COMIDA && b.restaurante() != null)
                        .findFirst().ifPresent(b -> puntos.add(new PuntoRutaDto(b.restaurante().id(),
                                b.restaurante().latitud(), b.restaurante().longitud())));
                rutas.precargar(puntos, sesion);
                double metrosDia = CriteriosMenosDesplazamientos.metros(diaOriginal);
                Borrador mejor = null;
                double mejorMetros = metrosDia;
                String motivoDia = null;
                for (var orden : ordenes) {
                    if (!TiempoEdicion.actual().permiteConsulta()) {
                        motivoDia = "El " + CriteriosMenosDesplazamientos.dia(fecha) + " no se pudo comprobar a tiempo y conserva su orden.";
                        break;
                    }
                    var prueba = proponer(borrador, fecha, orden, sesion);
                    var dia = prueba.dias.get(fecha);
                    var incidencias = prueba.incidencias.getOrDefault(fecha, List.of());
                    if (incidencias.stream().anyMatch(i -> i.codigo() == Codigo.CONSULTA_RUTAS_FALLIDA)) {
                        // Un fallo puntual no descarta las mejoras de otros días: este día conserva su orden.
                        if (mejor == null) {
                            diasSinRutas++;
                            motivoDia = "El " + CriteriosMenosDesplazamientos.dia(fecha) + " no se pudo comprobar porque el servicio de rutas no respondió, así que conserva su orden.";
                        }
                        break;
                    }
                    var conflictos = incidencias.stream().filter(i -> i.nivel() == Nivel.CONFLICTO).toList();
                    if (!conflictos.isEmpty() || !validador.validar(List.of(dia), config.preferencias()).incidencias().isEmpty()) {
                        // Mensaje en lenguaje claro: nunca identificadores internos de lugares.
                        if (motivoDia == null) motivoDia = "El " + CriteriosMenosDesplazamientos.dia(fecha) + " conserva su orden: "
                                + CriteriosMenosDesplazamientos.motivoConflicto(conflictos, lista) + ".";
                        continue;
                    }
                    double metros = CriteriosMenosDesplazamientos.metros(dia);
                    if (CriteriosMenosDesplazamientos.tramosCompletos(dia) && metros < mejorMetros) {
                        mejor = prueba;
                        mejorMetros = metros;
                    } else if (motivoDia == null) {
                        motivoDia = "El " + CriteriosMenosDesplazamientos.dia(fecha) + " tiene un orden más cercano en línea recta, pero por las calles no acorta el recorrido ("
                                + CriteriosMenosDesplazamientos.formatear(metros) + " frente a "
                                + CriteriosMenosDesplazamientos.formatear(metrosDia) + ").";
                    }
                }
                if (mejor != null) borrador = mejor;
                else if (motivoDia != null) motivos.add(motivoDia);
            }
            if (!reordenable) motivos.add("Ningún día tiene dos o más visitas que se puedan reordenar.");

            double metrosVariante = borrador.dias.values().stream().mapToDouble(CriteriosMenosDesplazamientos::metros).sum();
            if (!borrador.modificada && diasSinRutas > 0) {
                return sinMejora("No se ha podido comparar el recorrido porque el servicio de rutas no respondió. "
                        + "No se ha cambiado nada y tu itinerario se mantiene; puedes volver a intentarlo en un minuto.",
                        motivos, metrosOriginal, obligatorios);
            }
            if (!borrador.modificada) {
                return sinMejora("No hay una variante con menos desplazamientos que respete horarios y obligatorios. "
                        + "Tu itinerario se mantiene sin cambios.", motivos, metrosOriginal, obligatorios);
            }
            if (!CriteriosMenosDesplazamientos.mejoraSuficiente(metrosOriginal, metrosVariante)) {
                motivos.add("Reordenando solo se ahorrarían " + CriteriosMenosDesplazamientos.formatear(Math.max(0, metrosOriginal - metrosVariante))
                        + ", por debajo del mínimo de " + CriteriosMenosDesplazamientos.formatear(CriteriosMenosDesplazamientos.MEJORA_MINIMA_METROS)
                        + " y " + Math.round(CriteriosMenosDesplazamientos.MEJORA_MINIMA_PROPORCION * 100) + " % para considerarlo una reducción.");
                return sinMejora("No hay una variante que reduzca los desplazamientos de forma apreciable. "
                        + "Tu itinerario se mantiene sin cambios.", motivos, metrosOriginal, obligatorios);
            }
            var propuesta = respuesta(borrador);
            var conflictos = propuesta.propuesta().incidencias().stream().filter(i -> i.nivel() == Nivel.CONFLICTO)
                    .map(IncidenciaEdicionDto::mensaje).distinct().toList();
            if (!conflictos.isEmpty()) {
                motivos.add("Al combinar los días reordenados el plan tendría conflictos de horarios o tiempos.");
                return sinMejora("No hay una variante con menos desplazamientos que respete horarios y obligatorios. "
                        + "Tu itinerario se mantiene sin cambios.", motivos, metrosOriginal, obligatorios);
            }
            estado.borradores.put(viajeId, borrador);
            while (estado.borradores.size() > 3) estado.borradores.pollFirstEntry();
            var variante = borrador;
            var dias = original.dias.keySet().stream().map(fecha -> {
                var antes = original.visitas.get(fecha).stream().map(v -> v.candidato().lugar().nombre()).toList();
                var despues = variante.visitas.get(fecha).stream().map(v -> v.candidato().lugar().nombre()).toList();
                return new VarianteDesplazamientosDto.ComparacionDiaDto(fecha,
                        CriteriosMenosDesplazamientos.metros(original.dias.get(fecha)),
                        CriteriosMenosDesplazamientos.metros(variante.dias.get(fecha)), !antes.equals(despues), antes, despues);
            }).toList();
            double ahorro = metrosOriginal - metrosVariante;
            int porcentaje = (int) Math.floor(ahorro * 100 / metrosOriginal);
            long cambiados = dias.stream().filter(VarianteDesplazamientosDto.ComparacionDiaDto::ordenCambiado).count();
            var explicacion = "Variante con menos desplazamientos: de " + CriteriosMenosDesplazamientos.formatear(metrosOriginal)
                    + " a " + CriteriosMenosDesplazamientos.formatear(metrosVariante) + " a pie ("
                    + CriteriosMenosDesplazamientos.formatear(ahorro) + " menos, un " + porcentaje + " %). "
                    + "Se reordenan las visitas de " + cambiados + (cambiados == 1 ? " día" : " días")
                    + " sin cambiarlas de día ni cambiar el restaurante. Se respetan los horarios"
                    + (obligatorios.isEmpty() ? "" : " y se conservan todos los obligatorios")
                    + ". El itinerario original se conserva en el historial de versiones.";
            return new VarianteDesplazamientosDto(true, explicacion, motivos, metrosOriginal, metrosVariante, ahorro,
                    porcentaje, dias, obligatorios, propuesta);
        }
    }

    private static VarianteDesplazamientosDto sinMejora(String explicacion, List<String> motivos, double metrosOriginal,
            List<String> obligatorios) {
        return new VarianteDesplazamientosDto(false, explicacion, motivos, metrosOriginal, null, null, null,
                List.of(), obligatorios, null);
    }

    public EstadoEdicionDto recuperar(UUID usuario, UUID viaje, long revision, HttpSession sesion) {
        contexto.recuperar(usuario, viaje, revision);
        var estado = estado(sesion);
        synchronized (estado) {
            var borrador = estado.borradores.get(viaje);
            if (borrador == null) throw conflicto("No hay un borrador disponible. Vuelve a abrir el editor.");
            return respuesta(obtener(estado, usuario, viaje, borrador.id, revision));
        }
    }

    public EstadoEdicionDto eliminar(UUID usuario, UUID viaje, UUID propuesta, UUID actividad,
            long revision, HttpSession sesion) {
        contexto.recuperar(usuario, viaje, revision);
        var estado = estado(sesion);
        synchronized (estado) {
            var borrador = obtener(estado, usuario, viaje, propuesta, revision);
            var dia = diaDe(borrador, actividad);
            var anteriores = borrador.visitas.get(dia);
            var eliminada = new Eliminada(dia, visita(borrador, dia, actividad));
            var nueva = secuencias.eliminar(anteriores, actividad);
            var resultado = proponer(borrador, dia, nueva, sesion);
            resultado.eliminadas.put(actividad, eliminada);
            estado.borradores.put(viaje, resultado);
            return respuesta(resultado);
        }
    }

    public EstadoEdicionDto restaurar(UUID usuario, UUID viaje, UUID propuesta, UUID actividad,
            long revision, HttpSession sesion) {
        contexto.recuperar(usuario, viaje, revision);
        var estado = estado(sesion);
        synchronized (estado) {
            var borrador = obtener(estado, usuario, viaje, propuesta, revision);
            var retirada = borrador.eliminadas.get(actividad);
            if (retirada == null) throw new IllegalArgumentException("Esta visita no se puede restaurar en la propuesta actual.");
            if (borrador.visitas.values().stream().flatMap(List::stream).anyMatch(v ->
                    IdentidadLugares.mismoLugar(v.candidato().lugar(), retirada.visita().candidato().lugar()))) {
                throw new IllegalArgumentException("El lugar ya está incluido en el viaje. No se puede duplicar al deshacer.");
            }
            var nueva = new ArrayList<>(borrador.visitas.get(retirada.dia()));
            int posicion = secuencias.posicionRestauracion(borrador.ordenRestauracion.get(retirada.dia()),
                    nueva.stream().map(Visita::actividadId).toList(), actividad);
            nueva.add(posicion, retirada.visita());
            var resultado = proponer(borrador, retirada.dia(), nueva, sesion);
            resultado.eliminadas.remove(actividad);
            estado.borradores.put(viaje, resultado);
            return respuesta(resultado);
        }
    }

    public EstadoEdicionDto reordenar(UUID usuario, UUID viaje, UUID propuesta,
            ReordenarActividadesDto entrada, HttpSession sesion) {
        contexto.recuperar(usuario, viaje, entrada.revision());
        var estado = estado(sesion);
        synchronized (estado) {
            var borrador = obtener(estado, usuario, viaje, propuesta, entrada.revision());
            var originales = borrador.visitas.get(entrada.dia());
            if (originales == null) throw new IllegalArgumentException("El día no pertenece al viaje.");
            var nueva = secuencias.reordenar(originales, entrada.actividades());
            var resultado = proponer(borrador, entrada.dia(), nueva, sesion);
            resultado.ordenRestauracion.put(entrada.dia(), secuencias.ordenConEliminadas(
                    borrador.ordenRestauracion.get(entrada.dia()), nueva.stream().map(Visita::actividadId).toList()));
            estado.borradores.put(viaje, resultado);
            return respuesta(resultado);
        }
    }

    public AlternativasEdicionDto alternativas(UUID usuario, UUID viaje, UUID propuesta, UUID actividad,
            long revision, HttpSession sesion) {
        contexto.recuperar(usuario, viaje, revision);
        var estado = estado(sesion);
        synchronized (estado) {
            var borrador = obtener(estado, usuario, viaje, propuesta, revision);
            var dia = diaDe(borrador, actividad);
            var original = visita(borrador, dia, actividad);
            comprobarNoObligatoria(borrador, original);
            var candidatos = borrador.base.itinerario().candidatos().stream()
                    .filter(c -> compatible(borrador, original, c))
                    .sorted(Comparator.comparingInt(c -> Math.abs(c.duracionMinutos() - original.candidato().duracionMinutos())))
                    .limit(6).toList();
            var opciones = new ArrayList<CandidatoEvaluadoDto>();
            var tiempo = TiempoEdicion.actual();
            for (var candidato : candidatos) {
                if (!tiempo.permiteConsulta()) {
                    borrador.ofrecidas.put(actividad, opciones.stream().map(c -> c.lugar().id()).toList());
                    return new AlternativasEdicionDto(List.copyOf(opciones),
                            "Se agotó el tiempo de comparación. Puedes elegir una opción ya comprobada o reintentar; la visita actual se conserva.");
                }
                var nueva = secuencias.sustituir(borrador.visitas.get(dia), actividad, candidato);
                var prueba = proponer(borrador, dia, nueva, sesion);
                var incidencias = new ArrayList<>(prueba.incidencias.getOrDefault(dia, List.of()));
                validador.validar(List.of(prueba.dias.get(dia)), prueba.base.configuracion().preferencias())
                        .incidencias().forEach(m -> incidencias.add(new IncidenciaEdicionDto(
                                Nivel.CONFLICTO, Codigo.PLAN_INCONSISTENTE, dia, null, null, m)));
                if (incidencias.stream().anyMatch(i -> i.codigo() == Codigo.CONSULTA_RUTAS_FALLIDA)) {
                    borrador.ofrecidas.put(actividad, opciones.stream().map(c -> c.lugar().id()).toList());
                    return new AlternativasEdicionDto(List.copyOf(opciones),
                            "No se pudieron comprobar todas las opciones porque falló el servicio de rutas. Puedes reintentar.");
                }
                if (incidencias.stream().noneMatch(i -> i.nivel() == Nivel.CONFLICTO)) opciones.add(candidato);
                if (opciones.size() == 3) break;
            }
            borrador.ofrecidas.put(actividad, opciones.stream().map(c -> c.lugar().id()).toList());
            return new AlternativasEdicionDto(List.copyOf(opciones), opciones.isEmpty()
                    ? "No encontramos alternativas adecuadas entre los candidatos guardados comparados. La visita original se conserva."
                    : "Opciones comprobadas con tu zona, preferencias, gasto y disponibilidad. Elige una y confirma para aplicarla a la propuesta.");
        }
    }

    public EstadoEdicionDto sustituir(UUID usuario, UUID viaje, UUID propuesta, UUID actividad,
            SustituirActividadDto entrada, HttpSession sesion) {
        contexto.recuperar(usuario, viaje, entrada.revision());
        var estado = estado(sesion);
        synchronized (estado) {
            var borrador = obtener(estado, usuario, viaje, propuesta, entrada.revision());
            var dia = diaDe(borrador, actividad);
            var original = visita(borrador, dia, actividad);
            comprobarNoObligatoria(borrador, original);
            if (!borrador.ofrecidas.getOrDefault(actividad, List.of()).contains(entrada.candidatoId())) {
                throw new IllegalArgumentException("Solicita las alternativas y selecciona una opción comprobada.");
            }
            var candidato = borrador.base.itinerario().candidatos().stream()
                    .filter(c -> c.lugar().id().equals(entrada.candidatoId()) && compatible(borrador, original, c))
                    .findFirst().orElseThrow(() -> new IllegalArgumentException("La alternativa ya no es compatible."));
            var resultado = proponer(borrador, dia,
                    secuencias.sustituir(borrador.visitas.get(dia), actividad, candidato), sesion);
            estado.borradores.put(viaje, resultado);
            return respuesta(resultado);
        }
    }

    public EstadoEdicionDto recalcular(UUID usuario, UUID viaje, UUID propuesta,
            long revision, HttpSession sesion) {
        contexto.recuperar(usuario, viaje, revision);
        var estado = estado(sesion);
        synchronized (estado) {
            var borrador = obtener(estado, usuario, viaje, propuesta, revision);
            if (!borrador.modificada) throw new IllegalArgumentException("No hay cambios que recalcular.");
            var actualizado = borrador;
            for (var dia : borrador.incidencias.keySet()) {
                actualizado = proponer(actualizado, dia, actualizado.visitas.get(dia), sesion);
            }
            estado.borradores.put(viaje, actualizado);
            return respuesta(actualizado);
        }
    }

    public ViajeActualizadoDto guardar(UUID usuario, UUID viaje, UUID propuesta,
            ConfirmarEdicionDto entrada, HttpSession sesion) {
        contexto.recuperar(usuario, viaje, entrada.revision());
        var estado = estado(sesion);
        synchronized (estado) {
            var borrador = obtener(estado, usuario, viaje, propuesta, entrada.revision());
            var resultado = respuesta(borrador).propuesta();
            if (!borrador.modificada) throw new IllegalArgumentException("No hay cambios que guardar.");
            if (!resultado.puedeGuardar()) throw conflicto("Corrige los conflictos antes de guardar. Tus cambios pendientes se conservan.");
            if (!entrada.aceptarAvisos() && !resultado.incidencias().isEmpty()) {
                throw new IllegalArgumentException("Lee y acepta los avisos antes de guardar.");
            }
            var confirmado = escritura.actualizar(usuario, viaje,
                    new ActualizarViajeDto(borrador.base.resumen().titulo(), entrada.revision()),
                    borrador.base.configuracion(), resultado.itinerario(), borrador.etiqueta);
            estado.borradores.remove(viaje);
            return confirmado;
        }
    }

    private Borrador proponer(Borrador anterior, LocalDate fecha, List<Visita> visitas, HttpSession sesion) {
        TiempoEdicion.actual().comprobar();
        var original = anterior.base.itinerario().dias().stream().filter(d -> d.fecha().equals(fecha)).findFirst().orElseThrow();
        var solicitudes = necesidades.obtener(anterior.base.configuracion(), original, visitas);
        var calculadas = rutas.resolver(anterior.base, solicitudes, sesion);
        var reconstruido = reconstruccion.reconstruir(original, visitas, anterior.base.configuracion().ritmo(), calculadas.rutas());
        TiempoEdicion.actual().comprobar();
        var nuevasVisitas = new LinkedHashMap<>(anterior.visitas);
        nuevasVisitas.put(fecha, List.copyOf(visitas));
        var dias = new LinkedHashMap<>(anterior.dias);
        dias.put(fecha, reconstruido.dia());
        var porDia = new LinkedHashMap<>(anterior.incidencias);
        var avisos = new ArrayList<>(reconstruido.incidencias());
        if (calculadas.consultaFallida() && avisos.stream().anyMatch(i ->
                i.codigo() == Codigo.RUTA_NO_DISPONIBLE || i.codigo() == Codigo.DISPONIBILIDAD_EXCEDIDA)) avisos.add(new IncidenciaEdicionDto(Nivel.CONFLICTO,
                Codigo.CONSULTA_RUTAS_FALLIDA, fecha, null, null,
                "El servicio de rutas no respondió correctamente. No se puede confirmar la viabilidad; reintenta la edición."));
        double limiteKm = Math.min(10.0, anterior.base.configuracion().preferencias().distanciaKm());
        for (var bloque : reconstruido.dia().bloques()) {
            if (bloque.tipo() == TipoBloqueItinerario.TRASLADO && bloque.distanciaMetros() > limiteKm * 1000) {
                avisos.add(new IncidenciaEdicionDto(Nivel.CONFLICTO, Codigo.DISTANCIA_EXCEDIDA,
                        fecha, null, bloque.destinoId(), "Un trayecto supera la distancia máxima de " + limiteKm + " km. Cambia el orden o la visita."));
            }
        }
        porDia.put(fecha, List.copyOf(avisos));
        var resultado = new Borrador(anterior.usuario, anterior.base, nuevasVisitas, dias, porDia, true, anterior.etiqueta);
        resultado.trazados.putAll(anterior.trazados);
        resultado.eliminadas.putAll(anterior.eliminadas);
        resultado.ordenRestauracion.putAll(anterior.ordenRestauracion);
        return resultado;
    }

    private EstadoEdicionDto respuesta(Borrador borrador) {
        var incidencias = incidencias(borrador);
        var base = borrador.base.itinerario();
        var advertencias = new LinkedHashSet<String>();
        // Los textos antiguos sin metadatos se conservan para no perder avisos.
        var anteriores = base.incidenciasEdicion().stream().map(i -> "Edici\u00f3n: " + i.mensaje()).toList();
        base.advertencias().stream().filter(a -> !anteriores.contains(a)).forEach(advertencias::add);
        incidencias.forEach(i -> advertencias.add("Edición: " + i.mensaje()));
        var plan = new ItinerarioGeneradoDto(List.copyOf(borrador.dias.values()), List.copyOf(advertencias),
                base.parcial() || !incidencias.isEmpty(), base.candidatosEvaluados(), base.candidatosEnMatriz(),
                base.candidatos(), base.evaluacionFallback(), incidencias);
        var geometrias = new LinkedHashMap<>(base.trazados());
        geometrias.putAll(borrador.trazados);
        plan = plan.conTrazados(TramosPlan.vigentes(borrador.base.configuracion(), plan, geometrias));
        var dias = borrador.visitas.entrySet().stream().map(e -> new DiaEditableDto(e.getKey(),
                e.getValue().stream().map(v -> new VisitaEditableDto(v.actividadId(), v.candidato(),
                        ReglasSeleccionLugares.estado(v.candidato().lugar(), borrador.base.configuracion()) == EstadoLugar.OBLIGATORIO)).toList())).toList();
        return new EstadoEdicionDto(new PropuestaEdicionDto(borrador.id,
                borrador.base.resumen().revision(), plan, incidencias), dias, borrador.modificada,
                borrador.eliminadas.values().stream().map(e -> new VisitaEliminadaDto(e.dia(),
                        new VisitaEditableDto(e.visita().actividadId(), e.visita().candidato(),
                                ReglasSeleccionLugares.estado(e.visita().candidato().lugar(), borrador.base.configuracion()) == EstadoLugar.OBLIGATORIO))).toList());
    }

    private List<IncidenciaEdicionDto> incidencias(Borrador borrador) {
        var resultado = new ArrayList<IncidenciaEdicionDto>();
        borrador.base.itinerario().incidenciasEdicion().stream()
                .filter(i -> i.dia() != null && !borrador.incidencias.containsKey(i.dia()))
                .forEach(resultado::add);
        borrador.incidencias.values().forEach(resultado::addAll);
        var validacion = validador.validar(List.copyOf(borrador.dias.values()), borrador.base.configuracion().preferencias());
        for (String mensaje : validacion.incidencias()) {
            String prefijoHorario = "Visita incompatible con el horario de la fuente: ";
            if (mensaje.startsWith(prefijoHorario) && resultado.stream().anyMatch(i ->
                    i.codigo() == Codigo.HORARIO_INCOMPATIBLE
                            && mensaje.substring(prefijoHorario.length()).equals(i.lugarId()))) continue;
            String lugar = lugarDelMensaje(mensaje, borrador);
            resultado.add(new IncidenciaEdicionDto(
                    Nivel.CONFLICTO, Codigo.PLAN_INCONSISTENTE, null, null, lugar, legible(mensaje, borrador)));
        }
        for (var seleccion : borrador.base.configuracion().selecciones()) {
            if (seleccion.estado() != EstadoLugar.OBLIGATORIO) continue;
            boolean presente = borrador.dias.values().stream().flatMap(d -> d.bloques().stream())
                    .anyMatch(b -> b.tipo() == TipoBloqueItinerario.VISITA && b.candidato() != null
                            && IdentidadLugares.mismoLugar(b.candidato().lugar(), seleccion.lugar()));
            if (!presente) resultado.add(new IncidenciaEdicionDto(Nivel.AVISO, Codigo.OBLIGATORIO_INCUMPLIDO,
                    null, null, seleccion.lugar().id(), "El obligatorio «" + seleccion.lugar().nombre()
                    + "» ya no está incluido. Su prioridad se conserva; confirma este incumplimiento si deseas guardar."));
        }
        return List.copyOf(resultado);
    }

    /**
     * Los mensajes del validador terminan en el identificador interno del lugar («…: 510f1f…»).
     * Para el usuario se sustituye por el nombre del sitio; si no se conoce, se deja el texto sin el identificador.
     */
    private static String legible(String mensaje, Borrador borrador) {
        return legible(mensaje, id -> nombreLugar(id, borrador));
    }

    static String legible(String mensaje, java.util.function.Function<String, String> nombres) {
        var id = idFinal(mensaje);
        if (id == null) return mensaje;
        var nombre = nombres.apply(id);
        String prefijo = mensaje.substring(0, mensaje.length() - id.length() - 2);
        return nombre != null ? prefijo + ": «" + nombre + "»" : prefijo + " en uno de los lugares";
    }

    private static String lugarDelMensaje(String mensaje, Borrador borrador) {
        var id = idFinal(mensaje);
        return id != null && nombreLugar(id, borrador) != null ? id : null;
    }

    private static String idFinal(String mensaje) {
        int separador = mensaje.lastIndexOf(": ");
        if (separador < 0) return null;
        String id = mensaje.substring(separador + 2);
        return id.isBlank() || id.contains(" ") ? null : id;
    }

    private static String nombreLugar(String id, Borrador borrador) {
        var lugar = java.util.stream.Stream.concat(
                        java.util.stream.Stream.concat(borrador.visitas.values().stream().flatMap(List::stream),
                                borrador.eliminadas.values().stream().map(Eliminada::visita)).map(v -> v.candidato().lugar()),
                        borrador.base.itinerario().candidatos().stream().map(CandidatoEvaluadoDto::lugar))
                .filter(l -> l != null && id.equals(l.id())).map(LugarDto::nombre).filter(Objects::nonNull).findFirst();
        // El validador también señala restaurantes, que no están entre las visitas ni los candidatos.
        return lugar.or(() -> borrador.dias.values().stream().flatMap(d -> d.bloques().stream())
                .map(BloqueItinerarioDto::restaurante).filter(r -> r != null && id.equals(r.id()))
                .map(OpcionComidaDto::nombre).filter(Objects::nonNull).findFirst()).orElse(null);
    }

    public ViajeGuardadoDto paraTrazados(UUID usuario, UUID viaje, UUID propuesta, long revision, HttpSession sesion) {
        contexto.recuperar(usuario, viaje, revision);
        var estado = estado(sesion);
        synchronized (estado) {
            var borrador = obtener(estado, usuario, viaje, propuesta, revision);
            return new ViajeGuardadoDto(borrador.base.resumen(), borrador.base.configuracion(),
                    respuesta(borrador).propuesta().itinerario(), borrador.base.actividades());
        }
    }
    public void conservarTrazados(UUID usuario, UUID viaje, UUID propuesta, long revision,
            Map<String, GeometriaTramoDto> trazados, HttpSession sesion) {
        contexto.recuperar(usuario, viaje, revision);
        var estado = estado(sesion);
        synchronized (estado) { obtener(estado, usuario, viaje, propuesta, revision).trazados.putAll(trazados); }
    }

    private boolean compatible(Borrador borrador, Visita original, CandidatoEvaluadoDto candidato) {
        var lugar = candidato.lugar();
        var config = borrador.base.configuracion();
        if (lugar == null || candidato.duracionMinutos() <= 0 || !IdentidadLugares.coordenadasValidas(lugar)
                || !ReglasSeleccionLugares.compatible(lugar, config.preferencias())
                || ReglasSeleccionLugares.estado(lugar, config) == EstadoLugar.EVITADO
                || !IdentidadLugares.coordenadasValidas(original.candidato().lugar())) return false;
        if (borrador.visitas.values().stream().flatMap(List::stream)
                .anyMatch(v -> IdentidadLugares.mismoLugar(v.candidato().lugar(), lugar))) return false;
        if (borrador.dias.values().stream().flatMap(d -> d.bloques().stream())
                .anyMatch(b -> b.restaurante() != null && b.restaurante().id().equals(lugar.id()))) return false;
        var referencia = original.candidato().lugar();
        if (IdentidadLugares.distanciaMetros(referencia.latitud(), referencia.longitud(), lugar.latitud(), lugar.longitud()) > 10000) return false;
        var gasto = config.preferencias().nivelGasto();
        if (gasto == NivelGasto.ECONOMICO && candidato.coste() != CostLevel.FREE && candidato.coste() != CostLevel.LOW) return false;
        return gasto != NivelGasto.MODERADO || candidato.coste() != CostLevel.HIGH;
    }

    private static void comprobarNoObligatoria(Borrador borrador, Visita visita) {
        if (ReglasSeleccionLugares.estado(visita.candidato().lugar(), borrador.base.configuracion()) == EstadoLugar.OBLIGATORIO) {
            throw new IllegalArgumentException("Esta visita es obligatoria y debe conservarse. Puedes reordenarla; no se cambia su prioridad automáticamente.");
        }
    }

    private static LocalDate diaDe(Borrador borrador, UUID actividad) {
        return borrador.visitas.entrySet().stream().filter(e -> e.getValue().stream()
                .anyMatch(v -> v.actividadId().equals(actividad))).map(Map.Entry::getKey).findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "La visita no pertenece a esta propuesta."));
    }

    private static Visita visita(Borrador borrador, LocalDate dia, UUID actividad) {
        return borrador.visitas.get(dia).stream().filter(v -> v.actividadId().equals(actividad)).findFirst().orElseThrow();
    }

    private static Borrador obtener(Estado estado, UUID usuario, UUID viaje, UUID propuesta, long revision) {
        var borrador = estado.borradores.get(viaje);
        if (borrador == null || !borrador.usuario.equals(usuario) || !borrador.id.equals(propuesta)
                || borrador.base.resumen().revision() != revision || !Instant.now().isBefore(borrador.caduca)) {
            throw conflicto("La propuesta ha cambiado o caducado. Vuelve a abrir el editor; el viaje guardado permanece intacto.");
        }
        return borrador;
    }

    private synchronized Estado estado(HttpSession sesion) {
        var estado = (Estado) sesion.getAttribute(ATRIBUTO);
        if (estado == null) { estado = new Estado(); sesion.setAttribute(ATRIBUTO, estado); }
        return estado;
    }

    private static ResponseStatusException conflicto(String mensaje) { return new ResponseStatusException(HttpStatus.CONFLICT, mensaje); }
    private static class Estado { private final LinkedHashMap<UUID, Borrador> borradores = new LinkedHashMap<>(); }
    private record Eliminada(LocalDate dia, Visita visita) {}
    private static class Borrador {
        private final UUID id = UUID.randomUUID();
        private final Instant caduca = Instant.now().plusSeconds(1800);
        private final UUID usuario;
        private final ViajeGuardadoDto base;
        private final Map<LocalDate, List<Visita>> visitas;
        private final Map<LocalDate, DiaItinerarioDto> dias;
        private final Map<LocalDate, List<IncidenciaEdicionDto>> incidencias;
        private final boolean modificada;
        private final String etiqueta;
        private final Map<UUID, List<String>> ofrecidas = new HashMap<>();
        private final Map<String, GeometriaTramoDto> trazados = new LinkedHashMap<>();
        private final Map<UUID, Eliminada> eliminadas = new LinkedHashMap<>();
        private final Map<LocalDate, List<UUID>> ordenRestauracion = new LinkedHashMap<>();
        private Borrador(UUID usuario, ViajeGuardadoDto base, Map<LocalDate, List<Visita>> visitas,
                Map<LocalDate, DiaItinerarioDto> dias, Map<LocalDate, List<IncidenciaEdicionDto>> incidencias, boolean modificada,
                String etiqueta) {
            this.usuario = usuario; this.base = base; this.visitas = visitas; this.dias = dias;
            this.incidencias = incidencias; this.modificada = modificada; this.etiqueta = etiqueta;
            visitas.forEach((dia, lista) -> ordenRestauracion.put(dia, lista.stream().map(Visita::actividadId).toList()));
        }
    }
}
