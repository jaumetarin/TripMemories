package es.upv.pin.backend.repository;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class MetricaUsoRepository {
    private final JdbcClient jdbc;

    public MetricaUsoRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void insertar(String tipo, String sujetoHash, String plan) {
        jdbc.sql("""
                INSERT INTO metrica_uso (tipo_evento, sujeto_hash, plan)
                VALUES (:tipo, :sujeto, :plan)
                """).param("tipo", tipo).param("sujeto", sujetoHash).param("plan", plan).update();
    }
}
