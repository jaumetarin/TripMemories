package es.upv.pin.backend.repository;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class EnlaceCompartidoRepository {
    private final JdbcClient jdbc;
    public EnlaceCompartidoRepository(JdbcClient jdbc) { this.jdbc = jdbc; }

    public boolean cuentaVerificada(UUID usuarioId) {
        return jdbc.sql("SELECT EXISTS(SELECT 1 FROM usuario WHERE id = :id AND correo_verificado)")
                .param("id", usuarioId).query(Boolean.class).single();
    }

    public List<Guardado> listar(UUID usuarioId, UUID viajeId) {
        return jdbc.sql("""
                SELECT e.id, e.itinerario_id, e.token, e.creado_en, e.caduca_en, e.revocado_en, i.version FROM enlace_compartido e
                JOIN itinerario i ON i.id = e.itinerario_id JOIN viaje v ON v.id = i.viaje_id
                WHERE v.id = :viaje AND v.usuario_id = :usuario AND v.eliminado_en IS NULL
                    AND NOT v.eliminando_recuerdos
                ORDER BY e.creado_en DESC, e.id
                """).param("viaje", viajeId).param("usuario", usuarioId).query(Guardado::leer).list();
    }

    public Optional<Guardado> vigente(UUID versionId, Instant ahora) {
        return jdbc.sql("""
                SELECT e.id, e.itinerario_id, e.token, e.creado_en, e.caduca_en, e.revocado_en, i.version
                FROM enlace_compartido e JOIN itinerario i ON i.id = e.itinerario_id
                WHERE e.itinerario_id = :version AND e.revocado_en IS NULL AND e.caduca_en > :ahora
                """).param("version", versionId).param("ahora", OffsetDateTime.ofInstant(ahora, java.time.ZoneOffset.UTC))
                .query(Guardado::leer).optional();
    }

    public boolean perteneceVersion(UUID usuario, UUID viaje, UUID version) {
        return jdbc.sql("SELECT EXISTS(SELECT 1 FROM itinerario i JOIN viaje v ON v.id=i.viaje_id WHERE i.id=:version AND v.id=:viaje AND v.usuario_id=:usuario AND v.eliminado_en IS NULL AND NOT v.eliminando_recuerdos)")
                .param("usuario", usuario).param("viaje", viaje).param("version", version).query(Boolean.class).single();
    }

    public void retirarCaducado(UUID versionId, Instant ahora) {
        jdbc.sql("UPDATE enlace_compartido SET revocado_en = :ahora WHERE itinerario_id = :version AND revocado_en IS NULL AND caduca_en <= :ahora")
                .param("version", versionId).param("ahora", OffsetDateTime.ofInstant(ahora, java.time.ZoneOffset.UTC)).update();
    }

    public void insertar(UUID id, UUID versionId, String token, String contenido, Instant ahora, Instant caduca) {
        jdbc.sql("""
                INSERT INTO enlace_compartido(id, itinerario_id, token, contenido, creado_en, caduca_en)
                VALUES (:id, :version, :token, CAST(:contenido AS jsonb), :ahora, :caduca)
                """).param("id", id).param("version", versionId).param("token", token).param("contenido", contenido)
                .param("ahora", OffsetDateTime.ofInstant(ahora, java.time.ZoneOffset.UTC))
                .param("caduca", OffsetDateTime.ofInstant(caduca, java.time.ZoneOffset.UTC)).update();
    }

    public boolean revocar(UUID usuarioId, UUID viajeId, UUID enlaceId, Instant ahora) {
        return jdbc.sql("""
                UPDATE enlace_compartido e SET revocado_en = COALESCE(e.revocado_en, :ahora)
                FROM itinerario i JOIN viaje v ON v.id = i.viaje_id
                WHERE e.itinerario_id = i.id AND e.id = :enlace AND v.id = :viaje
                    AND v.usuario_id = :usuario AND v.eliminado_en IS NULL AND NOT v.eliminando_recuerdos
                """).param("usuario", usuarioId).param("viaje", viajeId).param("enlace", enlaceId)
                .param("ahora", OffsetDateTime.ofInstant(ahora, java.time.ZoneOffset.UTC)).update() == 1;
    }

    public Optional<String> consultar(String token, Instant ahora) {
        return jdbc.sql("""
                SELECT e.contenido::text FROM enlace_compartido e
                JOIN itinerario i ON i.id = e.itinerario_id JOIN viaje v ON v.id = i.viaje_id
                WHERE e.token = :token AND e.revocado_en IS NULL AND e.caduca_en > :ahora
                    AND v.eliminado_en IS NULL AND NOT v.eliminando_recuerdos
                """).param("token", token).param("ahora", OffsetDateTime.ofInstant(ahora, java.time.ZoneOffset.UTC))
                .query(String.class).optional();
    }

    public record Guardado(UUID id, UUID versionId, int version, String token, Instant creado,
            Instant caduca, Instant revocado) {
        private static Guardado leer(java.sql.ResultSet rs, int fila) throws java.sql.SQLException {
            var revocado = rs.getObject("revocado_en", OffsetDateTime.class);
            return new Guardado(rs.getObject("id", UUID.class), rs.getObject("itinerario_id", UUID.class),
                    rs.getInt("version"), rs.getString("token"), rs.getObject("creado_en", OffsetDateTime.class).toInstant(),
                    rs.getObject("caduca_en", OffsetDateTime.class).toInstant(), revocado == null ? null : revocado.toInstant());
        }
    }
}
