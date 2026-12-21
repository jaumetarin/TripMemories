package es.upv.pin.backend.controller;

import com.stripe.exception.SignatureVerificationException;
import com.stripe.model.Event;
import com.stripe.net.Webhook;
import es.upv.pin.backend.service.StripeWebhookService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class StripeWebhookController {
    private static final Logger log = LoggerFactory.getLogger(StripeWebhookController.class);
    private final StripeWebhookService servicio;
    private final String secreto;

    public StripeWebhookController(StripeWebhookService servicio, @Value("${stripe.webhook-secret:}") String secreto) {
        this.servicio = servicio;
        this.secreto = secreto;
    }

    @PostMapping("/api/webhooks/stripe")
    public ResponseEntity<Void> recibir(@RequestBody String payload,
            @RequestHeader(value = "Stripe-Signature", required = false) String firma) {
        if (firma == null || firma.isBlank() || secreto.isBlank()) return respuesta(HttpStatus.BAD_REQUEST);
        Event evento;
        try {
            evento = Webhook.constructEvent(payload, firma, secreto);
        } catch (SignatureVerificationException | RuntimeException fallo) {
            return respuesta(HttpStatus.BAD_REQUEST);
        }
        if (evento == null || evento.getId() == null || evento.getType() == null || evento.getCreated() == null
                || !Boolean.FALSE.equals(evento.getLivemode())) {
            return respuesta(HttpStatus.BAD_REQUEST);
        }
        try {
            servicio.procesar(evento);
            return respuesta(HttpStatus.OK);
        } catch (Exception fallo) {
            log.error("No se pudo procesar el webhook de Stripe ({})", fallo.getClass().getSimpleName());
            return respuesta(HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    private static ResponseEntity<Void> respuesta(HttpStatus estado) {
        return ResponseEntity.status(estado).cacheControl(CacheControl.noStore()).build();
    }
}
