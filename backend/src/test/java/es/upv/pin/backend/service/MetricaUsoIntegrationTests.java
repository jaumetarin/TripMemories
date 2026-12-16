package es.upv.pin.backend.service;

import es.upv.pin.backend.PostgresTest;
import es.upv.pin.backend.model.Plan;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;

import static es.upv.pin.backend.service.MetricaUsoService.Tipo.*;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties = "metricas.hash-secret=secreto-fijo-pruebas")
class MetricaUsoIntegrationTests extends PostgresTest {
    @Autowired JdbcClient jdbc;
    @Autowired TransactionTemplate transacciones;
    @Autowired MetricaUsoService metricas;

    @Test
    void pseudonimizaLaCuentaYRegistraSoloOperacionesConfirmadas() {
        UUID usuario = UUID.fromString("47f4721a-58d5-461a-bf88-de8efcf55534");
        String hash = "743ae32ac7e1dfc29a4e49c1d3f643341618dab5a3e4a27841dae480a889377d";
        String correo = "metricas-privado@example.test";
        String nombre = "Persona privada de métricas";
        String cliente = "cus_prueba_metricas";
        jdbc.sql("""
                INSERT INTO usuario(id,nombre,correo,password_hash) VALUES (:id,:nombre,:correo,'hash-de-prueba')
                """).param("id", usuario).param("nombre", nombre).param("correo", correo).update();
        jdbc.sql("""
                INSERT INTO suscripcion_usuario(usuario_id,stripe_customer_id,estado) VALUES (:id,:cliente,'ACTIVA')
                """).param("id", usuario).param("cliente", cliente).update();

        transacciones.executeWithoutResult(tx -> {
            metricas.registrar(PERIODO_GRACIA_INICIADO, usuario, Plan.PREMIUM);
            tx.setRollbackOnly();
        });
        transacciones.executeWithoutResult(tx -> metricas.registrar(SUSCRIPCION_ACTIVADA, usuario, Plan.PREMIUM));
        metricas.registrar(PORTAL_ABIERTO, usuario, null);

        assertTimeoutPreemptively(Duration.ofSeconds(5), () -> {
            while (jdbc.sql("SELECT count(*) FROM metrica_uso WHERE tipo_evento='PORTAL_ABIERTO' AND sujeto_hash=:hash")
                    .param("hash", hash).query(Long.class).single() == 0) Thread.sleep(25);
        });
        var filas = jdbc.sql("SELECT to_jsonb(m)::text FROM metrica_uso m WHERE sujeto_hash = :hash")
                .param("hash", hash).query(String.class).list();
        assertEquals(2, filas.size());
        assertTrue(filas.stream().anyMatch(fila -> fila.contains("SUSCRIPCION_ACTIVADA") && fila.contains("PREMIUM")));
        assertTrue(filas.stream().anyMatch(fila -> fila.contains("PORTAL_ABIERTO")));
        var almacenadas = jdbc.sql("SELECT to_jsonb(m)::text FROM metrica_uso m").query(String.class).list();
        for (String fila : almacenadas) {
            assertFalse(fila.contains(usuario.toString()) || fila.contains(correo) || fila.contains(nombre) || fila.contains(cliente));
        }
    }
}
