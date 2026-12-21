package es.upv.pin.backend.service;

import static org.junit.jupiter.api.Assertions.*;

import es.upv.pin.backend.dto.BloqueItinerarioDto;
import es.upv.pin.backend.dto.CandidatoEvaluadoDto;
import es.upv.pin.backend.dto.DiaItinerarioDto;
import es.upv.pin.backend.dto.LugarDto;
import es.upv.pin.backend.model.CategoriaTuristica;
import es.upv.pin.backend.model.CostConfidence;
import es.upv.pin.backend.model.CostLevel;
import es.upv.pin.backend.model.ScheduleStatus;
import es.upv.pin.backend.model.TipoBloqueItinerario;
import es.upv.pin.backend.service.SecuenciaVisitasService.Visita;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CriteriosMenosDesplazamientosTests {
    private static final double LAT = 39.47, LON = -0.37;
    private static final LocalDate FECHA = LocalDate.of(2027, 3, 1);

    @Test
    void sumaTodosLosTrasladosDelDiaYSoloEllos() {
        var dia = dia(traslado(500.0), bloque(TipoBloqueItinerario.VISITA), traslado(250.5), bloque(TipoBloqueItinerario.COMIDA));
        assertEquals(750.5, CriteriosMenosDesplazamientos.metros(dia), 0.001);
        assertTrue(CriteriosMenosDesplazamientos.tramosCompletos(dia));
        assertFalse(CriteriosMenosDesplazamientos.tramosCompletos(dia(traslado(500.0), traslado(null))));
    }

    @Test
    void soloHayMejoraSiSuperaElMinimoAbsolutoYElRelativo() {
        assertFalse(CriteriosMenosDesplazamientos.mejoraSuficiente(3000, 3000));
        assertFalse(CriteriosMenosDesplazamientos.mejoraSuficiente(3000, 3100));
        assertFalse(CriteriosMenosDesplazamientos.mejoraSuficiente(3000, 2850)); // 150 m: menos de 200 m
        assertFalse(CriteriosMenosDesplazamientos.mejoraSuficiente(10000, 9750)); // 250 m: menos del 5 %
        assertTrue(CriteriosMenosDesplazamientos.mejoraSuficiente(3000, 2700));
    }

    @Test
    void proponeAgruparLasVisitasCercanasAntesDeIrALaLejana() {
        var cerca = visita("cerca", 39.471, -0.370);
        var lejos = visita("lejos", 39.488, -0.370);
        var vecino = visita("vecino", 39.472, -0.370);

        var ordenes = CriteriosMenosDesplazamientos.ordenesCandidatos(LAT, LON, List.of(cerca, lejos, vecino));

        assertFalse(ordenes.isEmpty());
        assertTrue(ordenes.size() <= CriteriosMenosDesplazamientos.MAXIMO_CANDIDATOS_DIA);
        assertEquals(List.of(cerca, vecino, lejos), ordenes.getFirst());
        double actual = CriteriosMenosDesplazamientos.longitud(LAT, LON, List.of(cerca, lejos, vecino));
        ordenes.forEach(o -> assertTrue(CriteriosMenosDesplazamientos.longitud(LAT, LON, o) < actual));
    }

    @Test
    void noProponeNadaSiElOrdenYaEsElMasCercanoOFaltanDatos() {
        var cerca = visita("cerca", 39.471, -0.370);
        var vecino = visita("vecino", 39.472, -0.370);
        var lejos = visita("lejos", 39.488, -0.370);
        assertTrue(CriteriosMenosDesplazamientos.ordenesCandidatos(LAT, LON, List.of(cerca, vecino, lejos)).isEmpty());
        assertTrue(CriteriosMenosDesplazamientos.ordenesCandidatos(LAT, LON, List.of(lejos)).isEmpty());
        assertTrue(CriteriosMenosDesplazamientos.ordenesCandidatos(null, LON, List.of(lejos, cerca)).isEmpty());
        assertTrue(CriteriosMenosDesplazamientos.ordenesCandidatos(LAT, LON, List.of(lejos, visita("sin", null, null))).isEmpty());
    }

    @Test
    void conMuchasVisitasUsaVecinoMasCercanoY2OptSinPerderNiRepetirVisitas() {
        var visitas = new ArrayList<Visita>();
        for (int i = 0; i < 9; i++) visitas.add(visita("v" + i, 39.47 + (i % 2 == 0 ? 0.02 : -0.02) * (i + 1) / 9.0, -0.37 + i * 0.001));

        var ordenes = CriteriosMenosDesplazamientos.ordenesCandidatos(LAT, LON, visitas);

        assertFalse(ordenes.isEmpty());
        for (var orden : ordenes) {
            assertEquals(visitas.size(), orden.size());
            assertTrue(orden.containsAll(visitas));
        }
    }

    @Test
    void explicaLosConflictosConNombresYFechasLegibles() {
        var torre = visita("510f1f8f15ff817c", 39.471, -0.370);
        var horario = new es.upv.pin.backend.dto.IncidenciaEdicionDto(es.upv.pin.backend.dto.IncidenciaEdicionDto.Nivel.CONFLICTO,
                es.upv.pin.backend.dto.IncidenciaEdicionDto.Codigo.HORARIO_INCOMPATIBLE, FECHA, torre.actividadId(), "510f1f8f15ff817c", "x");
        var texto = CriteriosMenosDesplazamientos.motivoConflicto(List.of(horario), List.of(torre));
        assertEquals("con el orden más corto, «Lugar 510f1f8f15ff817c» quedaría fuera de su horario", texto);
        assertEquals("el orden más corto no encaja con los horarios y tiempos del día",
                CriteriosMenosDesplazamientos.motivoConflicto(List.of(), List.of(torre)));
        assertEquals("1 de marzo", CriteriosMenosDesplazamientos.dia(FECHA));
    }

    @Test
    void formateaMetrosYKilometros() {
        assertEquals("850 m", CriteriosMenosDesplazamientos.formatear(849.6));
        assertEquals("2,4 km", CriteriosMenosDesplazamientos.formatear(2400));
    }

    private static Visita visita(String id, Double lat, Double lon) {
        var lugar = new LugarDto(id, "Lugar " + id, "Valencia", lat, lon, List.of(CategoriaTuristica.ARTE_MUSEOS), List.of(), "24/7");
        return new Visita(UUID.nameUUIDFromBytes(id.getBytes()), new CandidatoEvaluadoDto(lugar, 80, 60, "Arte", "Visita",
                CostLevel.FREE, "", List.of(), "24/7", "Prueba", "LOCAL", CostConfidence.CONFIRMED, ScheduleStatus.VERIFIED,
                0.0, 0.0, "EUR", "", "Prueba", 80));
    }

    private static DiaItinerarioDto dia(BloqueItinerarioDto... bloques) {
        return new DiaItinerarioDto(FECHA, FECHA.atTime(10, 0), FECHA.atTime(18, 0), List.of(bloques));
    }

    private static BloqueItinerarioDto traslado(Double metros) {
        return new BloqueItinerarioDto(TipoBloqueItinerario.TRASLADO, FECHA.atTime(10, 0), FECHA.atTime(10, 5), null,
                "a", "b", metros, 300.0, "openrouteservice", false, "Traslado");
    }

    private static BloqueItinerarioDto bloque(TipoBloqueItinerario tipo) {
        return new BloqueItinerarioDto(tipo, FECHA.atTime(10, 5), FECHA.atTime(11, 5), null,
                null, null, null, null, null, false, "Bloque");
    }
}
