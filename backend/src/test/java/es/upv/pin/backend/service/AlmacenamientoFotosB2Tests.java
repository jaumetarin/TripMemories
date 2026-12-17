package es.upv.pin.backend.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class AlmacenamientoFotosB2Tests {
    private static final String AUTH_URL = "https://api.backblazeb2.com/b2api/v3/b2_authorize_account";
    private static final String AUTH_JSON = """
            {"authorizationToken":"tok-1","apiInfo":{"storageApi":{"apiUrl":"https://api002.backblazeb2.com","downloadUrl":"https://f002.backblazeb2.com"}}}
            """;

    private record Escenario(AlmacenamientoFotosB2 almacenamiento, MockRestServiceServer servidor) {}

    private static Escenario escenario() {
        var builder = RestClient.builder();
        var servidor = MockRestServiceServer.bindTo(builder).build();
        var almacenamiento = new AlmacenamientoFotosB2("key-id", "app-key", "bucket-id", "rute-privado", AUTH_URL, builder.build());
        return new Escenario(almacenamiento, servidor);
    }

    @Test
    void rechazaConfiguracionIncompletaYClavesInvalidas() {
        assertThrows(IllegalStateException.class, () -> new AlmacenamientoFotosB2("", "app", "id", "nombre", AUTH_URL, RestClient.builder().build()));
        var e = escenario();
        assertThrows(IllegalArgumentException.class, () -> e.almacenamiento().guardar("../secreto", new byte[] {1}));
        assertThrows(IllegalArgumentException.class, () -> e.almacenamiento().leer("no-uuid/original"));
        assertThrows(IllegalArgumentException.class, () -> e.almacenamiento().borrar(null));
    }

    @Test
    void guardaLeeYBorraReutilizandoSesion() throws Exception {
        var e = escenario();
        String clave = UUID.randomUUID() + "/original";
        byte[] contenido = "hola-rute".getBytes(StandardCharsets.UTF_8);

        e.servidor().expect(requestTo(AUTH_URL)).andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess(AUTH_JSON, MediaType.APPLICATION_JSON));
        e.servidor().expect(requestTo("https://api002.backblazeb2.com/b2api/v3/b2_get_upload_url"))
                .andExpect(method(HttpMethod.POST)).andExpect(header("Authorization", "tok-1"))
                .andRespond(withSuccess("{\"uploadUrl\":\"https://pod.b2.test/upload\",\"authorizationToken\":\"up-tok\"}", MediaType.APPLICATION_JSON));
        e.servidor().expect(requestTo("https://pod.b2.test/upload"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "up-tok"))
                .andExpect(header("X-Bz-File-Name", clave))
                .andExpect(header("X-Bz-Content-Sha1", "90f650f4a4837edaa27ddd01911a7c719ce496e5"))
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));

        e.servidor().expect(requestTo("https://f002.backblazeb2.com/file/rute-privado/" + clave))
                .andExpect(method(HttpMethod.GET)).andExpect(header("Authorization", "tok-1"))
                .andRespond(withSuccess(contenido, MediaType.APPLICATION_OCTET_STREAM));

        e.servidor().expect(requestTo("https://api002.backblazeb2.com/b2api/v3/b2_list_file_versions"))
                .andExpect(method(HttpMethod.POST)).andExpect(header("Authorization", "tok-1"))
                .andRespond(withSuccess("{\"files\":[{\"fileId\":\"f-1\",\"fileName\":\"" + clave + "\"}]}", MediaType.APPLICATION_JSON));
        e.servidor().expect(requestTo("https://api002.backblazeb2.com/b2api/v3/b2_delete_file_version"))
                .andExpect(method(HttpMethod.POST)).andExpect(header("Authorization", "tok-1"))
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));

        e.almacenamiento().guardar(clave, contenido);
        var recurso = e.almacenamiento().leer(clave);
        assertEquals(contenido.length, recurso.contentLength());
        assertArrayEquals(contenido, recurso.getContentAsByteArray());
        e.almacenamiento().borrar(clave);
        e.servidor().verify();
    }

    @Test
    void renuevaSesionAnte401YNoFallaAlBorrarInexistente() throws Exception {
        var e = escenario();
        String clave = UUID.randomUUID() + "/miniatura";

        e.servidor().expect(requestTo(AUTH_URL)).andRespond(withSuccess(AUTH_JSON, MediaType.APPLICATION_JSON));
        e.servidor().expect(requestTo("https://f002.backblazeb2.com/file/rute-privado/" + clave))
                .andExpect(header("Authorization", "tok-1")).andRespond(withUnauthorizedRequest());
        e.servidor().expect(requestTo(AUTH_URL))
                .andRespond(withSuccess(AUTH_JSON.replace("tok-1", "tok-2"), MediaType.APPLICATION_JSON));
        e.servidor().expect(requestTo("https://f002.backblazeb2.com/file/rute-privado/" + clave))
                .andExpect(header("Authorization", "tok-2")).andRespond(withSuccess(new byte[] {1, 2, 3}, MediaType.APPLICATION_OCTET_STREAM));
        e.servidor().expect(requestTo("https://api002.backblazeb2.com/b2api/v3/b2_list_file_versions"))
                .andExpect(header("Authorization", "tok-2"))
                .andRespond(withSuccess("{\"files\":[]}", MediaType.APPLICATION_JSON));

        assertEquals(3, e.almacenamiento().leer(clave).contentLength());
        assertDoesNotThrow(() -> e.almacenamiento().borrar(clave));
        e.servidor().verify();
    }
}
