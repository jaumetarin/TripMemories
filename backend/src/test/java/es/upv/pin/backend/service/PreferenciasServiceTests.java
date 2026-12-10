package es.upv.pin.backend.service;

import java.util.Arrays;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import es.upv.pin.backend.dto.CategoriaDto;
import es.upv.pin.backend.dto.PreferenciasDto;
import es.upv.pin.backend.model.CategoriaTuristica;
import es.upv.pin.backend.model.SubcategoriaTuristica;

import static es.upv.pin.backend.model.CategoriaTuristica.*;
import static es.upv.pin.backend.model.SubcategoriaTuristica.*;
import static org.junit.jupiter.api.Assertions.*;

class PreferenciasServiceTests {
    private PreferenciasDto preferencias(List<CategoriaTuristica> intereses,
            List<CategoriaTuristica> categorias, List<SubcategoriaTuristica> subcategorias) {
        return new PreferenciasDto(intereses, categorias, subcategorias,
                es.upv.pin.backend.model.NivelGasto.SIN_PREFERENCIA, 3.0);
    }

    private final PreferenciasService servicio = new PreferenciasService();

    @Test
    void aceptaUnaConfiguracionSinPreferencias() {
        PreferenciasDto vacias = preferencias(List.of(), List.of(), List.of());
        assertEquals(vacias, servicio.validar(vacias));
    }

    @ParameterizedTest
    @EnumSource(SubcategoriaTuristica.class)
    void aceptaExcluirUnaParteDelInteres(SubcategoriaTuristica exclusion) {
        PreferenciasDto entrada = preferencias(List.of(exclusion.getCategoria()), List.of(), List.of(exclusion));
        assertEquals(entrada, servicio.validar(entrada));
    }

    @ParameterizedTest
    @EnumSource(CategoriaTuristica.class)
    void bloqueaExcluirTodaUnaCategoriaSeleccionadaComoInteres(CategoriaTuristica categoria) {
        PreferenciasDto entrada = preferencias(List.of(categoria), List.of(categoria), List.of());
        String mensaje = assertThrows(IllegalArgumentException.class, () -> servicio.validar(entrada)).getMessage();
        assertTrue(mensaje.contains(categoria.getNombre()));
        assertTrue(mensaje.contains("Desmarca una de las dos opciones"));
        // La corrección corresponde al usuario; el servicio no modifica las listas recibidas.
        assertEquals(List.of(categoria), entrada.intereses());
        assertEquals(List.of(categoria), entrada.categoriasExcluidas());
    }

    @Test
    void bloqueaLaContradiccionAunqueElPrimerInteresSeaCompatible() {
        PreferenciasDto entrada = preferencias(
                List.of(ARTE_MUSEOS, NATURALEZA_PARQUES),
                List.of(NATURALEZA_PARQUES), List.of());

        String mensaje = assertThrows(IllegalArgumentException.class,
                () -> servicio.validar(entrada)).getMessage();

        assertTrue(mensaje.contains("Naturaleza y parques"));
        assertTrue(mensaje.contains("Desmarca una de las dos opciones"));
    }

    @Test
    void eliminaDuplicadosDeLasTresListasYConservaElOrden() {
        PreferenciasDto entrada = preferencias(
                List.of(NATURALEZA_PARQUES, GASTRONOMIA, NATURALEZA_PARQUES),
                List.of(ARTE_MUSEOS, HISTORIA_ARQUITECTURA, ARTE_MUSEOS),
                List.of(SENDERISMO, COMIDA_RAPIDA, SENDERISMO));
        PreferenciasDto esperadas = preferencias(
                List.of(NATURALEZA_PARQUES, GASTRONOMIA), List.of(ARTE_MUSEOS, HISTORIA_ARQUITECTURA),
                List.of(SENDERISMO, COMIDA_RAPIDA));
        assertEquals(esperadas, servicio.validar(entrada));
        assertEquals(esperadas, servicio.validar(servicio.validar(entrada)));
    }

    @Test
    void permiteConservarExclusionesAunqueSeRetireElInteresPrincipal() {
        PreferenciasDto entrada = preferencias(List.of(GASTRONOMIA), List.of(OCIO_ENTRETENIMIENTO),
                List.of(SENDERISMO, COMIDA_RAPIDA));
        assertEquals(entrada, servicio.validar(entrada));
    }

    @Test
    void permiteExcluirTodaUnaCategoriaYTambienUnaParteDeElla() {
        PreferenciasDto entrada = preferencias(List.of(), List.of(GASTRONOMIA), List.of(COMIDA_RAPIDA));
        assertEquals(entrada, servicio.validar(entrada));
    }

    @Test
    void permiteCorregirUnaContradiccionSinPerderLosDemasValores() {
        assertThrows(IllegalArgumentException.class, () -> servicio.validar(preferencias(
                List.of(GASTRONOMIA, NATURALEZA_PARQUES), List.of(GASTRONOMIA, ARTE_MUSEOS), List.of(SENDERISMO))));
        PreferenciasDto corregidas = preferencias(List.of(GASTRONOMIA, NATURALEZA_PARQUES),
                List.of(ARTE_MUSEOS), List.of(SENDERISMO));
        assertEquals(corregidas, servicio.validar(corregidas));
    }

    @Test
    void noDeduceUnaExclusionCompletaPorMarcarLasTresSubcategorias() {
        PreferenciasDto entrada = preferencias(List.of(GASTRONOMIA), List.of(),
                List.of(COMIDA_RAPIDA, CAFETERIAS, MERCADOS_GASTRONOMICOS));
        assertEquals(entrada, servicio.validar(entrada));
    }

    @Test
    void rechazaSolicitudesYListasNulas() {
        assertThrows(IllegalArgumentException.class, () -> servicio.validar(null));
        assertThrows(IllegalArgumentException.class, () -> servicio.validar(preferencias(null, List.of(), List.of())));
        assertThrows(IllegalArgumentException.class, () -> servicio.validar(preferencias(List.of(), null, List.of())));
        assertThrows(IllegalArgumentException.class, () -> servicio.validar(preferencias(List.of(), List.of(), null)));
    }

    @Test
    void rechazaElementosNulosEnCualquieraDeLasListas() {
        assertThrows(IllegalArgumentException.class, () -> servicio.validar(
                preferencias(Arrays.asList((CategoriaTuristica) null), List.of(), List.of())));
        assertThrows(IllegalArgumentException.class, () -> servicio.validar(
                preferencias(List.of(), Arrays.asList((CategoriaTuristica) null), List.of())));
        assertThrows(IllegalArgumentException.class, () -> servicio.validar(
                preferencias(List.of(), List.of(), Arrays.asList((SubcategoriaTuristica) null))));
    }

    @Test
    void elCatalogoIncluyeLasOpcionesVigentesDeLasSeisCategorias() {
        List<CategoriaDto> catalogo = servicio.obtenerCatalogo();
        assertEquals(6, catalogo.size());
        assertEquals(19, catalogo.stream().flatMap(categoria -> categoria.subcategorias().stream())
                .map(subcategoria -> subcategoria.codigo()).distinct().count());
        for (CategoriaDto categoria : catalogo) {
            assertEquals(categoria.codigo().getNombre(), categoria.nombre());
            assertEquals(categoria.codigo() == OCIO_ENTRETENIMIENTO ? 4 : 3, categoria.subcategorias().size());
            for (var subcategoria : categoria.subcategorias()) {
                assertEquals(categoria.codigo(), subcategoria.codigo().getCategoria());
                assertFalse(subcategoria.nombre().isBlank());
            }
        }
    }
}
