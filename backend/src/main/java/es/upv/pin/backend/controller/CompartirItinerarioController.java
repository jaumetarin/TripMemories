package es.upv.pin.backend.controller;

import es.upv.pin.backend.dto.*;
import es.upv.pin.backend.model.UsuarioAutenticado;
import es.upv.pin.backend.service.CompartirItinerarioService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
public class CompartirItinerarioController {
    private final CompartirItinerarioService compartir;
    public CompartirItinerarioController(CompartirItinerarioService compartir) { this.compartir = compartir; }

    @GetMapping("/api/viajes/{viajeId}/enlaces")
    public ResponseEntity<List<EnlaceCompartidoDto>> listar(@PathVariable UUID viajeId,
            @AuthenticationPrincipal UsuarioAutenticado usuario) {
        return privada(compartir.listar(usuario.getId(), viajeId));
    }

    @PostMapping("/api/viajes/{viajeId}/enlaces")
    public ResponseEntity<EnlaceCompartidoDto> crear(@PathVariable UUID viajeId, @Valid @RequestBody CrearEnlaceDto entrada,
            @AuthenticationPrincipal UsuarioAutenticado usuario) {
        return privada(compartir.crear(usuario.getId(), viajeId, entrada.versionId()));
    }

    @DeleteMapping("/api/viajes/{viajeId}/enlaces/{enlaceId}")
    public ResponseEntity<Void> revocar(@PathVariable UUID viajeId, @PathVariable UUID enlaceId,
            @AuthenticationPrincipal UsuarioAutenticado usuario) {
        compartir.revocar(usuario.getId(), viajeId, enlaceId);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @GetMapping("/api/compartidos/{token}")
    public ResponseEntity<ItinerarioCompartidoDto> consultar(@PathVariable String token) {
        return privada(compartir.consultar(token));
    }

    private static <T> ResponseEntity<T> privada(T datos) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header("Referrer-Policy", "no-referrer").header("X-Robots-Tag", "noindex, nofollow, noarchive").body(datos);
    }
}
