package es.upv.pin.backend.client;

import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.model.Invoice;
import com.stripe.model.Subscription;
import com.stripe.model.SubscriptionItem;
import com.stripe.model.checkout.Session;
import com.stripe.net.RequestOptions;
import com.stripe.param.CustomerCreateParams;
import com.stripe.param.checkout.SessionCreateParams;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class StripePasarelaClient {
    private final StripeClient cliente;
    private final String precioPremium;
    private final String frontend;
    private final boolean habilitada;

    public StripePasarelaClient(@Value("${stripe.secret-key:}") String clave,
            @Value("${stripe.webhook-secret:}") String firma,
            @Value("${stripe.precio-premium-id:}") String precioPremium,
            @Value("${auth.frontend-url}") String frontend) {
        boolean sandbox = clave.startsWith("sk_test_") || clave.startsWith("rk_test_");
        this.habilitada = sandbox && !firma.isBlank() && !precioPremium.isBlank();
        this.cliente = habilitada ? StripeClient.builder().setApiKey(clave)
                .setConnectTimeout(3000).setReadTimeout(5000).build() : null;
        this.precioPremium = precioPremium;
        this.frontend = frontend.replaceFirst("/+$", "");
    }

    public boolean habilitada() {
        return habilitada;
    }

    public String crearCliente(UUID id, String correo) throws StripeException {
        var datos = CustomerCreateParams.builder().setEmail(correo).putMetadata("usuario_id", id.toString()).build();
        return cliente().v1().customers().create(datos, opciones("cliente:" + id)).getId();
    }

    public Session crearCheckout(UUID id, String clienteId, String anterior) throws StripeException {
        var datos = SessionCreateParams.builder()
                .setMode(SessionCreateParams.Mode.SUBSCRIPTION)
                .addAllowedPaymentMethodType(SessionCreateParams.AllowedPaymentMethodType.CARD)
                .setCustomer(clienteId)
                .setClientReferenceId(id.toString())
                .putMetadata("usuario_id", id.toString())
                .putMetadata("plan", "PREMIUM")
                .setSubscriptionData(SessionCreateParams.SubscriptionData.builder().putMetadata("usuario_id", id.toString()).build())
                .addLineItem(SessionCreateParams.LineItem.builder().setPrice(precioPremium).setQuantity(1L).build())
                .setSuccessUrl(frontend + "/?pago=resultado&session_id={CHECKOUT_SESSION_ID}")
                .setCancelUrl(frontend + "/?pago=cancelado")
                .build();
        return cliente().v1().checkout().sessions().create(datos, opciones("checkout:" + clienteId + ":" + anterior));
    }

    public Session consultarCheckout(String sesionId) throws StripeException {
        return cliente().v1().checkout().sessions().retrieve(sesionId);
    }

    public Subscription consultarSuscripcion(String id) throws StripeException {
        return cliente().v1().subscriptions().retrieve(id);
    }

    public Invoice consultarFactura(String id) throws StripeException {
        return cliente().v1().invoices().retrieve(id);
    }

    public boolean esPrecioPremium(SubscriptionItem item) {
        return item.getPrice() != null && precioPremium.equals(item.getPrice().getId());
    }

    public String crearPortal(String clienteId) throws StripeException {
        var datos = com.stripe.param.billingportal.SessionCreateParams.builder()
                .setCustomer(clienteId).setReturnUrl(frontend + "/?pago=portal").build();
        return cliente().v1().billingPortal().sessions().create(datos).getUrl();
    }

    private StripeClient cliente() {
        if (cliente == null) throw new IllegalStateException("Configuración de Stripe Sandbox incompleta.");
        return cliente;
    }

    private static RequestOptions opciones(String idempotencia) {
        return RequestOptions.builder().setIdempotencyKey(idempotencia).build();
    }
}
