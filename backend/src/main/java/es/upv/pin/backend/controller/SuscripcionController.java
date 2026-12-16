package es.upv.pin.backend.controller;

import com.stripe.exception.StripeException;
import es.upv.pin.backend.model.UsuarioAutenticado;
import es.upv.pin.backend.service.SuscripcionService;
import es.upv.pin.backend.service.SuscripcionService.CheckoutDto;
import es.upv.pin.backend.service.SuscripcionService.EstadoSuscripcionDto;
import es.upv.pin.backend.service.SuscripcionService.PortalDto;
import es.upv.pin.backend.service.SuscripcionService.ResultadoCheckoutDto;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/suscripciones")
public class SuscripcionController {
    private final SuscripcionService servicio;

    public SuscripcionController(SuscripcionService servicio) {
        this.servicio = servicio;
    }

    @PostMapping("/checkout")
    public ResponseEntity<CheckoutDto> checkout(@AuthenticationPrincipal UsuarioAutenticado usuario) throws StripeException {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(servicio.checkout(usuario.getId()));
    }

    @GetMapping("/estado")
    public ResponseEntity<EstadoSuscripcionDto> estado(@AuthenticationPrincipal UsuarioAutenticado usuario) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(servicio.estado(usuario.getId()));
    }

    @PostMapping("/portal")
    public ResponseEntity<PortalDto> portal(@AuthenticationPrincipal UsuarioAutenticado usuario) throws StripeException {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(servicio.portal(usuario.getId()));
    }

    @GetMapping("/checkout/{sessionId}")
    public ResponseEntity<ResultadoCheckoutDto> resultado(@AuthenticationPrincipal UsuarioAutenticado usuario,
            @PathVariable String sessionId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(servicio.resultadoCheckout(usuario.getId(), sessionId));
    }
}
