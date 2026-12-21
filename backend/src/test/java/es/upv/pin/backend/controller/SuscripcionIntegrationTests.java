package es.upv.pin.backend.controller;

import com.stripe.model.Subscription;
import com.stripe.model.SubscriptionItem;
import com.stripe.model.SubscriptionItemCollection;
import com.stripe.model.checkout.Session;
import es.upv.pin.backend.PostgresTest;
import es.upv.pin.backend.client.StripePasarelaClient;
import es.upv.pin.backend.model.Plan;
import es.upv.pin.backend.model.Usuario;
import es.upv.pin.backend.model.UsuarioAutenticado;
import es.upv.pin.backend.service.MetricaUsoService;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static es.upv.pin.backend.service.MetricaUsoService.Tipo.*;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.never;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "stripe.webhook-secret=whsec_prueba_integracion")
@AutoConfigureMockMvc
class SuscripcionIntegrationTests extends PostgresTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcClient jdbc;
    @MockitoBean StripePasarelaClient stripe;
    @MockitoBean MetricaUsoService metricas;

    @Test
    void checkoutProtegidoReutilizaLaSesionYNoConcedePremium() throws Exception {
        var usuario = nuevoUsuario();
        UUID id = usuario.getId();
        var sesion = new Session();
        sesion.setId("cs_checkout");
        sesion.setUrl("https://checkout.stripe.com/c/pay/cs_checkout");
        sesion.setStatus("open");
        when(stripe.habilitada()).thenReturn(true);
        when(stripe.crearCliente(id, usuario.getUsername())).thenReturn("cus_checkout");
        when(stripe.crearCheckout(id, "cus_checkout", "inicial")).thenReturn(sesion);
        when(stripe.consultarCheckout("cs_checkout")).thenReturn(sesion);

        mvc.perform(post("/api/suscripciones/checkout").with(csrf())).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/suscripciones/checkout").with(user(usuario))).andExpect(status().isForbidden());
        try (var peticiones = Executors.newFixedThreadPool(2)) {
            var simultaneas = peticiones.invokeAll(List.of(() -> pedirCheckout(usuario), () -> pedirCheckout(usuario)),
                    10, TimeUnit.SECONDS);
            for (var respuesta : simultaneas) respuesta.get();
        }
        verify(stripe).crearCliente(id, usuario.getUsername());
        verify(stripe).crearCheckout(id, "cus_checkout", "inicial");
        verify(metricas).registrar(CHECKOUT_INICIADO, id, Plan.PREMIUM);
        assertEquals("PENDIENTE", jdbc.sql("SELECT estado FROM sesion_checkout_stripe WHERE usuario_id = :id")
                .param("id", id).query(String.class).single());
        mvc.perform(get("/api/planes/actual").with(user(usuario)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(5))
                .andExpect(jsonPath("$.plan").value("FREE")).andExpect(jsonPath("$.demoHabilitada").value(false));
        mvc.perform(get("/api/planes/oferta")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].length()").value(4)).andExpect(jsonPath("$[1].length()").value(4));
        mvc.perform(post("/api/planes/demo/cambiar").with(user(usuario)).with(csrf())
                .contentType("application/json").content("{\"plan\":\"PREMIUM\"}")).andExpect(status().isForbidden());
    }

    private ResultActions pedirCheckout(UsuarioAutenticado usuario) throws Exception {
        return mvc.perform(post("/api/suscripciones/checkout").with(user(usuario)).with(csrf()))
                    .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.checkoutUrl").value("https://checkout.stripe.com/c/pay/cs_checkout"))
                    .andExpect(jsonPath("$.sessionId").value("cs_checkout"));
    }

    @Test
    void rechazaCheckoutSinConfiguracionOConSuscripcionVigente() throws Exception {
        var usuario = nuevoUsuario();
        mvc.perform(post("/api/suscripciones/checkout").with(user(usuario)).with(csrf()))
                .andExpect(status().isServiceUnavailable());
        when(stripe.habilitada()).thenReturn(true);
        jdbc.sql("INSERT INTO suscripcion_usuario (usuario_id, estado) VALUES (:id, 'PERIODO_GRACIA')")
                .param("id", usuario.getId()).update();
        mvc.perform(post("/api/suscripciones/checkout").with(user(usuario)).with(csrf()))
                .andExpect(status().isConflict());
    }

    @Test
    void portalSoloUsaElClienteDeLaCuentaAutenticada() throws Exception {
        var usuario = nuevoUsuario();
        mvc.perform(post("/api/suscripciones/portal").with(user(usuario)).with(csrf()))
                .andExpect(status().isServiceUnavailable());
        when(stripe.habilitada()).thenReturn(true);
        mvc.perform(post("/api/suscripciones/portal").with(user(usuario)).with(csrf()))
                .andExpect(status().isConflict());
        prepararCheckout(usuario, "cs_portal", "cus_portal");
        when(stripe.crearPortal("cus_portal")).thenReturn("https://billing.stripe.com/p/session/prueba");
        mvc.perform(post("/api/suscripciones/portal").with(user(usuario))).andExpect(status().isForbidden());
        mvc.perform(post("/api/suscripciones/portal").with(user(usuario)).with(csrf()))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.portalUrl").value("https://billing.stripe.com/p/session/prueba"));
        verify(stripe).crearPortal("cus_portal");
    }

    @Test
    void resultadoSoloEsVisibleParaSuTitularYLeeElPlanConfirmado() throws Exception {
        var usuario = nuevoUsuario();
        prepararCheckout(usuario, "cs_resultado", "cus_resultado");
        String ruta = "/api/suscripciones/checkout/cs_resultado";
        mvc.perform(get(ruta)).andExpect(status().isUnauthorized());
        mvc.perform(get(ruta).with(user(nuevoUsuario()))).andExpect(status().isNotFound());
        mvc.perform(get(ruta).with(user(usuario)))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.estado").value("PENDIENTE")).andExpect(jsonPath("$.planEfectivo").value("FREE"));
        assertEquals("FREE", plan(usuario));

        var vigente = remota(usuario, "sub_resultado", "cus_resultado", "active");
        when(stripe.consultarSuscripcion("sub_resultado")).thenReturn(vigente);
        enviarEvento(evento("evt_resultado", "checkout.session.completed",
                checkoutStripe(usuario, "cs_resultado", "cus_resultado", "sub_resultado"), 2000)).andExpect(status().isOk());
        mvc.perform(get(ruta).with(user(usuario)))
                .andExpect(jsonPath("$.estado").value("ACTIVO")).andExpect(jsonPath("$.planEfectivo").value("PREMIUM"));
    }

    @Test
    void soloWebhookFirmadoOtorgaPremiumYDuplicadosNoReprocesan() throws Exception {
        var usuario = nuevoUsuario();
        prepararCheckout(usuario, "cs_firmado", "cus_firmado");
        var suscripcion = remota(usuario, "sub_firmada", "cus_firmado", "active");
        when(stripe.consultarSuscripcion("sub_firmada")).thenReturn(suscripcion);
        String datos = checkoutStripe(usuario, "cs_firmado", "cus_firmado", "sub_firmada");
        String payload = evento("evt_firmado", "checkout.session.completed", datos, 1000);
        mvc.perform(post("/api/webhooks/stripe").contentType("application/json").content(payload))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/webhooks/stripe").contentType("application/json").content(payload)
                .header("Stripe-Signature", "t")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/webhooks/stripe").contentType("application/json").content(payload + " ")
                .header("Stripe-Signature", firma(payload))).andExpect(status().isBadRequest());
        assertEquals(0, eventos("evt_firmado"));
        assertEquals("FREE", plan(usuario));

        enviarEvento(payload).andExpect(status().isOk());
        enviarEvento(payload).andExpect(status().isOk());
        verify(stripe).consultarSuscripcion("sub_firmada");
        verify(metricas).registrar(SUSCRIPCION_ACTIVADA, usuario.getId(), Plan.PREMIUM);
        assertEquals(1, eventos("evt_firmado"));
        assertEquals("PREMIUM", plan(usuario));
        assertEquals("COMPLETADA", estadoCheckout("cs_firmado"));
    }

    @Test
    void unaConfiguracionParcialNoPermiteSincronizarSuscripciones() {
        var incompleta = new StripePasarelaClient("rk_test_", "whsec_prueba_integracion", "", "http://localhost:5173");
        assertFalse(incompleta.habilitada());
        assertThrows(IllegalStateException.class, () -> incompleta.consultarSuscripcion("sub_no_consultar"));
    }

    @Test
    void checkoutCompletadoConPagoPendienteNoOtorgaPremium() throws Exception {
        var usuario = nuevoUsuario();
        prepararCheckout(usuario, "cs_impagado", "cus_impagado");
        String datos = checkoutStripe(usuario, "cs_impagado", "cus_impagado", "sub_impagada").replace("\"paid\"", "\"unpaid\"");
        enviarEvento(evento("evt_checkout_impagado", "checkout.session.completed", datos, 1000)).andExpect(status().isOk());
        assertEquals("FREE", plan(usuario));
        assertEquals("PENDIENTE", estadoCheckout("cs_impagado"));
        verify(stripe, never()).consultarSuscripcion("sub_impagada");

        enviarEvento(evento("evt_checkout_fallido", "checkout.session.async_payment_failed", datos, 1050))
                .andExpect(status().isOk());
        assertEquals("FALLIDA", estadoCheckout("cs_impagado"));
        mvc.perform(get("/api/suscripciones/checkout/cs_impagado").with(user(usuario)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("FALLIDO"));
    }

    @Test
    void pagoAsincronoConfirmadoActivaPremiumYCheckoutImpagadoExpiradoPermiteReintentar() throws Exception {
        var usuario = nuevoUsuario();
        prepararCheckout(usuario, "cs_async", "cus_async");
        var activa = remota(usuario, "sub_async", "cus_async", "active");
        when(stripe.consultarSuscripcion("sub_async")).thenReturn(activa);
        enviarEvento(evento("evt_async_ok", "checkout.session.async_payment_succeeded",
                checkoutStripe(usuario, "cs_async", "cus_async", "sub_async"), 1000)).andExpect(status().isOk());
        assertEquals("PREMIUM", plan(usuario));
        assertEquals("COMPLETADA", estadoCheckout("cs_async"));

        var otro = nuevoUsuario();
        prepararCheckout(otro, "cs_roto", "cus_roto");
        var anterior = new Session();
        anterior.setId("cs_roto");
        anterior.setStatus("complete");
        anterior.setPaymentStatus("unpaid");
        anterior.setSubscription("sub_rota");
        var fallida = remota(otro, "sub_rota", "cus_roto", "incomplete_expired");
        var nueva = new Session();
        nueva.setId("cs_nueva");
        nueva.setUrl("https://checkout.stripe.com/c/pay/cs_nueva");
        nueva.setStatus("open");
        when(stripe.habilitada()).thenReturn(true);
        when(stripe.consultarCheckout("cs_roto")).thenReturn(anterior);
        when(stripe.consultarSuscripcion("sub_rota")).thenReturn(fallida);
        when(stripe.crearCheckout(otro.getId(), "cus_roto", "cs_roto")).thenReturn(nueva);

        mvc.perform(post("/api/suscripciones/checkout").with(user(otro)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sessionId").value("cs_nueva"));
        assertEquals("FALLIDA", estadoCheckout("cs_roto"));
        assertEquals("PENDIENTE", estadoCheckout("cs_nueva"));
    }

    @Test
    void falloDuranteWebhookDeshaceRegistroYStripePuedeReintentar() throws Exception {
        var usuario = nuevoUsuario();
        prepararCheckout(usuario, "cs_retry", "cus_retry");
        String payload = evento("evt_retry", "checkout.session.completed",
                checkoutStripe(usuario, "cs_retry", "cus_retry", "sub_retry"), 1000);
        var vigente = remota(usuario, "sub_retry", "cus_retry", "trialing");
        when(stripe.consultarSuscripcion("sub_retry")).thenThrow(new IllegalStateException("fallo simulado")).thenReturn(vigente);
        enviarEvento(payload).andExpect(status().isInternalServerError());
        assertEquals(0, eventos("evt_retry"));
        assertEquals("PENDIENTE", estadoCheckout("cs_retry"));
        assertEquals("FREE", plan(usuario));
        enviarEvento(payload).andExpect(status().isOk());
        assertEquals(1, eventos("evt_retry"));
        assertEquals("PREMIUM", plan(usuario));
    }

    @Test
    void sigueEstadoVigenteAunqueLleguenFacturasFueraDeOrden() throws Exception {
        var usuario = nuevoUsuario();
        prepararCheckout(usuario, "cs_ciclo", "cus_ciclo");
        when(stripe.habilitada()).thenReturn(true);
        var vigente = remota(usuario, "sub_ciclo", "cus_ciclo", "active");
        when(stripe.consultarSuscripcion("sub_ciclo")).thenReturn(vigente);
        enviarEvento(evento("evt_ciclo_alta", "checkout.session.completed",
                checkoutStripe(usuario, "cs_ciclo", "cus_ciclo", "sub_ciclo"), 1000)).andExpect(status().isOk());

        vigente.setCancelAtPeriodEnd(true);
        String actualizacion = """
                {"id":"sub_ciclo","object":"subscription","customer":"cus_ciclo","status":"active"}
                """;
        enviarEvento(evento("evt_ciclo_fin", "customer.subscription.updated", actualizacion, 1100)).andExpect(status().isOk());
        mvc.perform(get("/api/suscripciones/estado").with(user(usuario)))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.cancelaAlFinPeriodo").value(true)).andExpect(jsonPath("$.finPeriodoActual").isNotEmpty())
                .andExpect(jsonPath("$.planEfectivo").value("PREMIUM"));

        String factura = """
                {"id":"in_ciclo","object":"invoice","customer":"cus_ciclo",
                 "parent":{"type":"subscription_details","subscription_details":{"subscription":"sub_ciclo"}}}
                """;
        vigente.setStatus("past_due");
        enviarEvento(evento("evt_ciclo_impago", "invoice.payment_failed", factura, 1300)).andExpect(status().isOk());
        mvc.perform(get("/api/suscripciones/estado").with(user(usuario)))
                .andExpect(jsonPath("$.enPeriodoGracia").value(true)).andExpect(jsonPath("$.graciaHasta").isEmpty())
                .andExpect(jsonPath("$.planEfectivo").value("PREMIUM"));

        vigente.setStatus("active");
        enviarEvento(evento("evt_ciclo_pagado", "invoice.paid", factura, 1400)).andExpect(status().isOk());
        enviarEvento(evento("evt_ciclo_impago_tardio", "invoice.payment_failed", factura, 1301)).andExpect(status().isOk());
        mvc.perform(get("/api/suscripciones/estado").with(user(usuario)))
                .andExpect(jsonPath("$.enPeriodoGracia").value(false)).andExpect(jsonPath("$.planEfectivo").value("PREMIUM"));

        vigente.setStatus("canceled");
        vigente.setItems(null);
        enviarEvento(evento("evt_ciclo_cancelado", "customer.subscription.deleted", actualizacion, 1500)).andExpect(status().isOk());
        enviarEvento(evento("evt_ciclo_pagado_tardio", "invoice.paid", factura, 1401)).andExpect(status().isOk());
        mvc.perform(get("/api/suscripciones/estado").with(user(usuario)))
                .andExpect(jsonPath("$.estado").value("CANCELADA")).andExpect(jsonPath("$.planEfectivo").value("FREE"));
        verify(metricas).registrar(PERIODO_GRACIA_INICIADO, usuario.getId(), Plan.PREMIUM);
        verify(metricas).registrar(PERIODO_GRACIA_RECUPERADO, usuario.getId(), Plan.PREMIUM);
        verify(metricas).registrar(SUSCRIPCION_CANCELADA, usuario.getId(), Plan.FREE);
        verify(metricas).registrar(BAJADA_A_FREE, usuario.getId(), Plan.FREE);
    }

    private ResultActions enviarEvento(String payload) throws Exception {
        return mvc.perform(post("/api/webhooks/stripe").contentType("application/json").content(payload)
                .header("Stripe-Signature", firma(payload)));
    }

    private static String firma(String payload) throws Exception {
        long ahora = Instant.now().getEpochSecond();
        var mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec("whsec_prueba_integracion".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return "t=" + ahora + ",v1=" + HexFormat.of().formatHex(mac.doFinal((ahora + "." + payload).getBytes(StandardCharsets.UTF_8)));
    }

    private static String evento(String id, String tipo, String objeto, long creado) {
        // La versión distinta comprueba el fallback del SDK con los datos firmados.
        return """
                {"id":"%s","object":"event","type":"%s","livemode":false,"created":%d,
                 "api_version":"2025-03-31.basil","data":{"object":%s}}
                """.formatted(id, tipo, creado, objeto);
    }

    private static String checkoutStripe(UsuarioAutenticado usuario, String sesion, String cliente, String suscripcion) {
        return """
                {"id":"%s","object":"checkout.session","mode":"subscription","payment_status":"paid","customer":"%s","subscription":"%s",
                 "client_reference_id":"%s","metadata":{"descripcion":"Contratación"}}
                """.formatted(sesion, cliente, suscripcion, usuario.getId());
    }

    private Subscription remota(UsuarioAutenticado usuario, String id, String cliente, String estado) {
        var suscripcion = new Subscription();
        suscripcion.setId(id);
        suscripcion.setCustomer(cliente);
        suscripcion.setStatus(estado);
        suscripcion.setMetadata(Map.of("usuario_id", usuario.getId().toString()));
        var item = new SubscriptionItem();
        item.setCurrentPeriodStart(1700000000L);
        item.setCurrentPeriodEnd(1702592000L);
        var items = new SubscriptionItemCollection();
        items.setData(List.of(item));
        suscripcion.setItems(items);
        when(stripe.esPrecioPremium(item)).thenReturn(true);
        return suscripcion;
    }

    private void prepararCheckout(UsuarioAutenticado usuario, String sesion, String cliente) {
        jdbc.sql("INSERT INTO suscripcion_usuario (usuario_id, stripe_customer_id, estado) VALUES (:id, :cliente, 'INACTIVA')")
                .param("id", usuario.getId()).param("cliente", cliente).update();
        jdbc.sql("INSERT INTO sesion_checkout_stripe (stripe_session_id, usuario_id, estado) VALUES (:sesion, :id, 'PENDIENTE')")
                .param("id", usuario.getId()).param("sesion", sesion).update();
    }

    private String estadoCheckout(String sesion) {
        return jdbc.sql("SELECT estado FROM sesion_checkout_stripe WHERE stripe_session_id = :sesion")
                .param("sesion", sesion).query(String.class).single();
    }

    private String plan(UsuarioAutenticado usuario) {
        return jdbc.sql("SELECT plan FROM usuario WHERE id = :id").param("id", usuario.getId()).query(String.class).single();
    }

    private long eventos(String evento) {
        return jdbc.sql("SELECT count(*) FROM evento_webhook_stripe WHERE event_id = :evento")
                .param("evento", evento).query(Long.class).single();
    }

    private UsuarioAutenticado nuevoUsuario() {
        UUID id = UUID.randomUUID();
        String correo = id + "@example.test";
        jdbc.sql("INSERT INTO usuario(id,nombre,correo,password_hash,correo_verificado) VALUES(:id,'Prueba',:correo,'hash',true)")
                .param("id", id).param("correo", correo).update();
        return new UsuarioAutenticado(new Usuario(id, "Prueba", correo, "hash", true));
    }
}
