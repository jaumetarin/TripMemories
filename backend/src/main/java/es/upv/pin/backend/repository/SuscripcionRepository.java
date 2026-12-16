package es.upv.pin.backend.repository;

import es.upv.pin.backend.model.EstadoSuscripcion;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class SuscripcionRepository {
    public record Suscripcion(String clienteId, String suscripcionId, EstadoSuscripcion estado,
            boolean cancelaAlFinPeriodo, OffsetDateTime finPeriodoActual, OffsetDateTime graciaHasta) {}

    public record Checkout(String id, String estado) {}

    private final JdbcClient jdbc;

    public SuscripcionRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<Suscripcion> buscar(UUID usuario) {
        return jdbc.sql("SELECT * FROM suscripcion_usuario WHERE usuario_id = :usuario").param("usuario", usuario)
                .query((rs, fila) -> new Suscripcion(rs.getString("stripe_customer_id"), rs.getString("stripe_subscription_id"),
                        EstadoSuscripcion.valueOf(rs.getString("estado")), rs.getBoolean("cancela_al_fin_periodo"),
                        rs.getObject("fin_periodo_actual", OffsetDateTime.class), rs.getObject("gracia_hasta", OffsetDateTime.class))).optional();
    }

    public void guardarCliente(UUID usuario, String cliente) {
        jdbc.sql("""
                INSERT INTO suscripcion_usuario (usuario_id,stripe_customer_id,estado) VALUES (:usuario,:cliente,'INACTIVA')
                ON CONFLICT (usuario_id) DO UPDATE SET stripe_customer_id = EXCLUDED.stripe_customer_id, actualizado_en = now()
                """).param("usuario", usuario).param("cliente", cliente).update();
    }

    public Optional<UUID> usuarioDelCliente(String cliente) {
        return jdbc.sql("SELECT usuario_id FROM suscripcion_usuario WHERE stripe_customer_id = :cliente")
                .param("cliente", cliente).query(UUID.class).optional();
    }

    public void guardarEstado(UUID usuario, String suscripcion, EstadoSuscripcion estado, boolean cancela,
            OffsetDateTime inicio, OffsetDateTime fin, OffsetDateTime evento) {
        jdbc.sql("""
                UPDATE suscripcion_usuario SET stripe_subscription_id = :suscripcion, estado = :estado,
                    cancela_al_fin_periodo = :cancela, inicio_periodo_actual = :inicio, fin_periodo_actual = :fin,
                    gracia_hasta = NULL, ultimo_evento_stripe_en = greatest(ultimo_evento_stripe_en, :evento),
                    actualizado_en = now()
                WHERE usuario_id = :usuario
                """).param("usuario", usuario).param("suscripcion", suscripcion).param("estado", estado.name())
                .param("cancela", cancela).param("inicio", inicio).param("fin", fin).param("evento", evento).update();
    }

    public boolean registrarEvento(String id, String tipo) {
        return jdbc.sql("INSERT INTO evento_webhook_stripe (event_id,tipo) VALUES (:id,:tipo) ON CONFLICT DO NOTHING")
                .param("id", id).param("tipo", tipo).update() == 1;
    }

    public Optional<Checkout> ultimoCheckout(UUID usuario) {
        return jdbc.sql("""
                SELECT stripe_session_id, estado FROM sesion_checkout_stripe WHERE usuario_id = :usuario
                ORDER BY creado_en DESC, stripe_session_id DESC LIMIT 1
                """).param("usuario", usuario).query((rs, fila) -> new Checkout(rs.getString(1), rs.getString(2))).optional();
    }

    public Optional<Checkout> buscarCheckout(UUID usuario, String sesion) {
        return jdbc.sql("""
                SELECT stripe_session_id, estado FROM sesion_checkout_stripe
                WHERE usuario_id = :usuario AND stripe_session_id = :sesion
                """).param("usuario", usuario).param("sesion", sesion)
                .query((rs, fila) -> new Checkout(rs.getString(1), rs.getString(2))).optional();
    }

    public void guardarCheckout(UUID usuario, String sesion) {
        jdbc.sql("""
                INSERT INTO sesion_checkout_stripe (usuario_id,stripe_session_id,estado,creado_en,actualizado_en)
                VALUES (:usuario,:sesion,'PENDIENTE',statement_timestamp(),statement_timestamp())
                """)
                .param("usuario", usuario).param("sesion", sesion).update();
    }

    public void cambiarCheckout(UUID usuario, String sesion, String estado) {
        jdbc.sql("""
                UPDATE sesion_checkout_stripe SET estado = :estado, actualizado_en = statement_timestamp()
                WHERE usuario_id = :usuario AND stripe_session_id = :sesion AND estado = 'PENDIENTE'
                """).param("usuario", usuario).param("sesion", sesion).param("estado", estado).update();
    }
}
