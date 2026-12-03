package es.upv.pin.backend;

import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Solo se ejecuta mediante test-run: datos y credenciales desechables, sin proveedores externos. */
public class BrowserTestServer {
    public static void main(String[] args) throws Exception {
        try (var postgres = new PostgreSQLContainer("postgres:17")) {
            postgres.start();
            try (var contexto = new SpringApplicationBuilder(BackendApplication.class).run(
                    "--server.port=18084", "--server.address=127.0.0.1",
                    "--auth.frontend-url=http://127.0.0.1:4175",
                    "--spring.datasource.url=" + postgres.getJdbcUrl(),
                    "--spring.datasource.username=" + postgres.getUsername(),
                    "--spring.datasource.password=" + postgres.getPassword(),
                    "--brevo.api-key=", "--geoapify.api-key=", "--gemini.api-key=",
                    "--tavily.api-key=", "--ors.api-key=")) {
                var hash = contexto.getBean(PasswordEncoder.class).encode("BrowserTest123!");
                contexto.getBean(JdbcClient.class).sql("INSERT INTO usuario (nombre, correo, password_hash, correo_verificado) VALUES ('Cuenta temporal', 'browser@example.test', :hash, true)")
                        .param("hash", hash).update();
                new java.util.concurrent.CountDownLatch(1).await();
            }
        }
    }
}
