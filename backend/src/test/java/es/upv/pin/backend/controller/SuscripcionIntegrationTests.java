package es.upv.pin.backend.controller;

import com.stripe.model.checkout.Session;
import es.upv.pin.backend.PostgresTest;
import es.upv.pin.backend.client.StripePasarelaClient;
import es.upv.pin.backend.model.Usuario;
import es.upv.pin.backend.model.UsuarioAutenticado;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class SuscripcionIntegrationTests extends PostgresTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcClient jdbc;
    @MockitoBean StripePasarelaClient stripe;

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
        for (int intento = 0; intento < 2; intento++) {
            mvc.perform(post("/api/suscripciones/checkout").with(user(usuario)).with(csrf()))
                    .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.checkoutUrl").value(sesion.getUrl()))
                    .andExpect(jsonPath("$.sessionId").value("cs_checkout"));
        }
        verify(stripe).crearCliente(id, usuario.getUsername());
        verify(stripe).crearCheckout(id, "cus_checkout", "inicial");
        assertEquals("PENDIENTE", jdbc.sql("SELECT estado FROM sesion_checkout_stripe WHERE usuario_id = :id")
                .param("id", id).query(String.class).single());
        mvc.perform(get("/api/planes/actual").with(user(usuario)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(5))
                .andExpect(jsonPath("$.plan").value("FREE")).andExpect(jsonPath("$.demoHabilitada").isBoolean());
        mvc.perform(get("/api/planes/oferta")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].length()").value(4)).andExpect(jsonPath("$[1].length()").value(4));
        mvc.perform(post("/api/planes/demo/cambiar").with(user(usuario)).with(csrf())
                .contentType("application/json").content("{\"plan\":\"PREMIUM\"}")).andExpect(status().isForbidden());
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

    private UsuarioAutenticado nuevoUsuario() {
        UUID id = UUID.randomUUID();
        String correo = id + "@example.test";
        jdbc.sql("INSERT INTO usuario(id,nombre,correo,password_hash,correo_verificado) VALUES(:id,'Prueba',:correo,'hash',true)")
                .param("id", id).param("correo", correo).update();
        return new UsuarioAutenticado(new Usuario(id, "Prueba", correo, "hash", true));
    }
}
