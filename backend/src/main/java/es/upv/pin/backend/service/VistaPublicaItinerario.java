package es.upv.pin.backend.service;

import es.upv.pin.backend.dto.*;
import es.upv.pin.backend.dto.ItinerarioCompartidoDto.*;
import es.upv.pin.backend.model.TipoBloqueItinerario;
import java.util.Objects;
import org.springframework.stereotype.Component;

@Component
public class VistaPublicaItinerario {
    public ItinerarioCompartidoDto preparar(VersionItinerarioDto version) {
        var dias = version.itinerario().dias().stream().map(dia -> new Dia(dia.fecha(),
                dia.bloques().stream().map(b -> bloque(b, version.configuracion())).toList())).toList();
        return new ItinerarioCompartidoDto(version.configuracion().destino().nombre(),
                version.resumen().version(), dias);
    }

    private Bloque bloque(BloqueItinerarioDto bloque, ConfiguracionItinerarioDto configuracion) {
        Lugar lugar = null;
        if (bloque.tipo() == TipoBloqueItinerario.VISITA && bloque.candidato() != null) {
            var visita = bloque.candidato().lugar();
            if (!esAlojamiento(visita.id(), visita.nombre(), visita.direccion(), visita.latitud(), visita.longitud(), configuracion)) {
                lugar = new Lugar(visita.nombre(), visita.direccion(), visita.latitud(), visita.longitud());
            }
        } else if (bloque.tipo() == TipoBloqueItinerario.COMIDA && bloque.restaurante() != null) {
            var restaurante = bloque.restaurante();
            if (!esAlojamiento(restaurante.id(), restaurante.nombre(), restaurante.direccion(), restaurante.latitud(), restaurante.longitud(), configuracion)) {
                lugar = new Lugar(restaurante.nombre(), restaurante.direccion(), restaurante.latitud(), restaurante.longitud());
            }
        }
        // No se copian textos libres, origen/destino, candidatos descartados, fuentes ni geometrías:
        // un traslado puede empezar en el alojamiento y revelar su posición aunque se oculte su nombre.
        return new Bloque(bloque.tipo(), bloque.inicio(), bloque.fin(), lugar, bloque.condicionada());
    }

    private boolean esAlojamiento(String id, String nombre, String direccion, Double latitud, Double longitud, ConfiguracionItinerarioDto configuracion) {
        var alojamiento = configuracion.alojamientoLocalizado();
        return mismaDireccion(direccion, configuracion.alojamiento()) || mismoTexto(nombre, configuracion.alojamiento())
                || alojamiento != null && (Objects.equals(id, alojamiento.id())
                || mismoTexto(nombre, alojamiento.nombre()) || mismaDireccion(direccion, alojamiento.direccion())
                || latitud != null && longitud != null && alojamiento.latitud() != null && alojamiento.longitud() != null
                && Math.hypot((latitud - alojamiento.latitud()) * 111320, (longitud - alojamiento.longitud()) * 111320 * Math.cos(Math.toRadians(latitud))) <= 12);
    }

    private boolean mismaDireccion(String a, String b) {
        return a != null && b != null && !normalizarDireccion(a).isBlank() && normalizarDireccion(a).equals(normalizarDireccion(b));
    }

    private String normalizarDireccion(String texto) {
        return java.text.Normalizer.normalize(texto.toLowerCase(java.util.Locale.ROOT), java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "").replaceAll("\\bc\\s*/", "calle ")
                .replaceAll("\\bav(?:da)?\\b\\.?", "avenida ").replaceAll("[^\\p{L}\\p{N}]+", " ").strip();
    }

    private boolean mismoTexto(String a, String b) {
        return a != null && b != null && !a.isBlank() && !b.isBlank()
                && a.strip().replaceAll("\\s+", " ").equalsIgnoreCase(b.strip().replaceAll("\\s+", " "));
    }
}
