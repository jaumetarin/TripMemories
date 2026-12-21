package es.upv.pin.backend.service;

import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/** Almacenamiento privado en Backblaze B2 mediante su API nativa v3, sin URLs públicas. */
@Component
@ConditionalOnProperty(name = "fotos.proveedor", havingValue = "b2")
public class AlmacenamientoFotosB2 implements AlmacenamientoFotos {
    private static final String REGEX_CLAVE = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(original|miniatura)";
    private static final Duration VIGENCIA_SESION = Duration.ofHours(20);
    private static final String AUTH_URL_DEFECTO = "https://api.backblazeb2.com/b2api/v3/b2_authorize_account";

    private final String keyId;
    private final String applicationKey;
    private final String bucketId;
    private final String bucketName;
    private final String authUrl;
    private final RestClient cliente;
    private volatile SesionB2 sesion;

    @Autowired
    public AlmacenamientoFotosB2(
            @Value("${fotos.b2.key-id:}") String keyId,
            @Value("${fotos.b2.application-key:}") String applicationKey,
            @Value("${fotos.b2.bucket-id:}") String bucketId,
            @Value("${fotos.b2.bucket-name:}") String bucketName) {
        this(keyId, applicationKey, bucketId, bucketName, AUTH_URL_DEFECTO, nuevoCliente());
    }

    public AlmacenamientoFotosB2(String keyId, String applicationKey, String bucketId, String bucketName,
            String authUrl, RestClient cliente) {
        if (vacio(keyId) || vacio(applicationKey) || vacio(bucketId) || vacio(bucketName)) {
            throw new IllegalStateException("Faltan variables de configuración de Backblaze B2 para el almacenamiento de fotos.");
        }
        this.keyId = keyId.trim();
        this.applicationKey = applicationKey.trim();
        this.bucketId = bucketId.trim();
        this.bucketName = bucketName.trim();
        this.authUrl = authUrl;
        this.cliente = cliente;
    }

    @Override
    public void guardar(String clave, byte[] contenido) {
        validarClave(clave);
        String sha1 = sha1Hex(contenido);
        try {
            ejecutarConSesion(s -> {
                var destino = cliente.post().uri(s.apiUrl() + "/b2api/v3/b2_get_upload_url")
                        .header("Authorization", s.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(Map.of("bucketId", bucketId))
                        .retrieve().body(UploadUrlResponse.class);
                if (destino == null || vacio(destino.uploadUrl()) || vacio(destino.authorizationToken())) {
                    throw new IllegalStateException("Respuesta incompleta al preparar subida.");
                }
                cliente.post().uri(destino.uploadUrl())
                        .header("Authorization", destino.authorizationToken())
                        .header("X-Bz-File-Name", clave)
                        .header("X-Bz-Content-Sha1", sha1)
                        .contentType(MediaType.APPLICATION_OCTET_STREAM)
                        .body(contenido)
                        .retrieve().toBodilessEntity();
                return null;
            });
        } catch (RestClientException | IllegalStateException e) {
            throw new IllegalStateException("No se ha podido almacenar la foto.");
        }
    }

    @Override
    public Resource leer(String clave) {
        validarClave(clave);
        try {
            byte[] datos = ejecutarConSesion(s -> cliente.get()
                    .uri(s.downloadUrl() + "/file/" + bucketName + "/" + clave)
                    .header("Authorization", s.token())
                    .retrieve().body(byte[].class));
            if (datos == null) throw new IllegalStateException();
            return new ByteArrayResource(datos);
        } catch (RestClientException | IllegalStateException e) {
            throw new IllegalStateException("El archivo no está disponible en el almacenamiento.");
        }
    }

    @Override
    public void borrar(String clave) {
        validarClave(clave);
        try {
            ejecutarConSesion(s -> {
                var listado = cliente.post().uri(s.apiUrl() + "/b2api/v3/b2_list_file_versions")
                        .header("Authorization", s.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(Map.of("bucketId", bucketId, "startFileName", clave, "prefix", clave, "maxFileCount", 100))
                        .retrieve().body(ListVersionsResponse.class);
                if (listado == null || listado.files() == null) return null;
                for (var archivo : listado.files()) {
                    if (clave.equals(archivo.fileName()) && !vacio(archivo.fileId())) {
                        cliente.post().uri(s.apiUrl() + "/b2api/v3/b2_delete_file_version")
                                .header("Authorization", s.token())
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(Map.of("fileId", archivo.fileId(), "fileName", archivo.fileName()))
                                .retrieve().toBodilessEntity();
                    }
                }
                return null;
            });
        } catch (RestClientException | IllegalStateException e) {
            throw new IllegalStateException("No se ha podido eliminar el archivo del almacenamiento.");
        }
    }

    private <T> T ejecutarConSesion(Function<SesionB2, T> operacion) {
        try {
            return operacion.apply(sesionActual(false));
        } catch (HttpClientErrorException.Unauthorized expirada) {
            return operacion.apply(sesionActual(true));
        }
    }

    private SesionB2 sesionActual(boolean forzar) {
        SesionB2 actual = sesion;
        if (!forzar && actual != null && actual.caducaEn().isAfter(Instant.now())) return actual;
        synchronized (this) {
            actual = sesion;
            if (!forzar && actual != null && actual.caducaEn().isAfter(Instant.now())) return actual;
            String credenciales = Base64.getEncoder().encodeToString((keyId + ":" + applicationKey).getBytes(StandardCharsets.UTF_8));
            var respuesta = cliente.get().uri(authUrl)
                    .header("Authorization", "Basic " + credenciales)
                    .retrieve().body(AuthResponse.class);
            if (respuesta == null || vacio(respuesta.authorizationToken())
                    || respuesta.apiInfo() == null || respuesta.apiInfo().storageApi() == null
                    || vacio(respuesta.apiInfo().storageApi().apiUrl())
                    || vacio(respuesta.apiInfo().storageApi().downloadUrl())) {
                throw new IllegalStateException("No se ha podido autorizar el almacenamiento privado.");
            }
            var storage = respuesta.apiInfo().storageApi();
            sesion = new SesionB2(respuesta.authorizationToken(), sinBarraFinal(storage.apiUrl()),
                    sinBarraFinal(storage.downloadUrl()), Instant.now().plus(VIGENCIA_SESION));
            return sesion;
        }
    }

    private static void validarClave(String clave) {
        if (clave == null || !clave.matches(REGEX_CLAVE)) throw new IllegalArgumentException("Clave de archivo no válida.");
    }

    private static String sha1Hex(byte[] datos) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-1").digest(datos));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-1 no disponible.");
        }
    }

    private static boolean vacio(String texto) { return texto == null || texto.isBlank(); }
    private static String sinBarraFinal(String url) { return url.endsWith("/") ? url.substring(0, url.length() - 1) : url; }

    private static RestClient nuevoCliente() {
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
        factory.setReadTimeout(Duration.ofSeconds(20));
        return RestClient.builder().requestFactory(factory).build();
    }

    private record SesionB2(String token, String apiUrl, String downloadUrl, Instant caducaEn) {}
    private record AuthResponse(String authorizationToken, ApiInfo apiInfo) {}
    private record ApiInfo(StorageApi storageApi) {}
    private record StorageApi(String apiUrl, String downloadUrl) {}
    private record UploadUrlResponse(String uploadUrl, String authorizationToken) {}
    private record ListVersionsResponse(List<FileVersion> files) {}
    private record FileVersion(String fileId, String fileName) {}
}
