package es.upv.pin.backend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Map;
import org.junit.jupiter.api.Test;

/** Los avisos del editor y de las variantes no muestran identificadores internos de lugares. */
class MensajesLegiblesTests {
    private static final String ID = "510f1fd8f15ff817c05958d274a26eb14240f00103f901277259e30000000092030a476972616c64696c6c6f";

    @Test
    void sustituyeElIdentificadorPorElNombreDelSitio() {
        assertEquals("Falta traslado hasta la visita: «Giralda»",
                EdicionItinerarioService.legible("Falta traslado hasta la visita: " + ID, Map.of(ID, "Giralda")::get));
    }

    @Test
    void sinNombreConocidoQuitaElIdentificador() {
        assertEquals("Visita duplicada en uno de los lugares",
                EdicionItinerarioService.legible("Visita duplicada: " + ID, id -> null));
    }

    @Test
    void dejaIgualLosMensajesSinIdentificador() {
        assertEquals("Bloques desordenados o solapados en 2027-04-06",
                EdicionItinerarioService.legible("Bloques desordenados o solapados en 2027-04-06", id -> null));
        assertEquals("Ventana diaria inválida", EdicionItinerarioService.legible("Ventana diaria inválida", id -> null));
    }
}
