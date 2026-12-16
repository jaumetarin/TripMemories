package es.upv.pin.backend.exception;

import com.stripe.exception.StripeException;
import es.upv.pin.backend.controller.SuscripcionController;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice(assignableTypes = SuscripcionController.class)
public class SuscripcionExceptionHandler {
    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<Map<String, String>> solicitud(ResponseStatusException error) {
        String codigo = switch (error.getStatusCode().value()) {
            case 401 -> "SESION_REQUERIDA";
            case 404 -> "SESION_NO_ENCONTRADA";
            case 409 -> "CONFLICTO_SUSCRIPCION";
            case 502 -> "STRIPE_NO_DISPONIBLE";
            default -> "SUSCRIPCION_NO_DISPONIBLE";
        };
        String mensaje = error.getReason() != null ? error.getReason() : "No se ha podido completar la operación de suscripción.";
        return ResponseEntity.status(error.getStatusCode()).cacheControl(CacheControl.noStore())
                .body(Map.of("codigo", codigo, "mensaje", mensaje));
    }

    @ExceptionHandler(StripeException.class)
    ResponseEntity<Map<String, String>> proveedor() {
        return ResponseEntity.status(HttpStatus.BAD_GATEWAY).cacheControl(CacheControl.noStore())
                .body(Map.of("codigo", "STRIPE_NO_DISPONIBLE", "mensaje", "No hemos podido contactar con Stripe. Vuelve a intentarlo."));
    }
}
