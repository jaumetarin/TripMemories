package es.upv.pin.backend.repository;

import es.upv.pin.backend.dto.*;
import es.upv.pin.backend.model.FotoPreparada;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class AlbumRepository {
    private final JdbcClient jdbc;
    private final tools.jackson.databind.ObjectMapper json;
    public AlbumRepository(JdbcClient jdbc, tools.jackson.databind.ObjectMapper json) { this.jdbc = jdbc; this.json = json; }
    private static final String ALBUMES = """
            SELECT a.id,a.viaje_id,a.titulo,v.titulo AS viaje_titulo,v.destino,v.fecha_inicio,v.fecha_fin,
                v.eliminado_en IS NOT NULL AS viaje_eliminado, a.eliminando,
                (SELECT count(*) FROM archivo_multimedia f WHERE f.album_id=a.id AND f.estado='DISPONIBLE' AND NOT a.eliminando) AS fotos,
                (SELECT f.id FROM archivo_multimedia f WHERE f.album_id=a.id AND f.estado='DISPONIBLE' AND NOT a.eliminando
                    ORDER BY f.subido_en DESC,f.id DESC LIMIT 1) AS portada
            FROM album a JOIN viaje v ON v.id=a.viaje_id WHERE v.usuario_id=:usuario AND NOT v.eliminando_recuerdos
            """;
    public UUID crearViajeExterno(UUID usuario, ViajeExternoDto entrada) {
        UUID viaje = jdbc.sql("""
                INSERT INTO viaje(usuario_id,titulo,destino,tipo,fecha_inicio,fecha_fin)
                VALUES(:usuario,:titulo,:destino,'externo',:inicio,:fin) RETURNING id
                """).param("usuario",usuario).param("titulo",entrada.titulo().strip())
                .param("destino",entrada.destino().strip()).param("inicio",entrada.fechaInicio())
                .param("fin",entrada.fechaFin()).query(UUID.class).single();
        jdbc.sql("INSERT INTO album(viaje_id,titulo) VALUES(:viaje,:titulo)")
                .param("viaje",viaje).param("titulo","Recuerdos de " + entrada.destino().strip().substring(0,Math.min(147,entrada.destino().strip().length()))).update();
        return viaje;
    }

    public List<AlbumDto> listar(UUID usuario) {
        return jdbc.sql(ALBUMES + " ORDER BY v.fecha_inicio DESC NULLS LAST,a.id")
                .param("usuario",usuario).query((r,n) -> album(r)).list();
    }
    public Optional<AlbumDto> propio(UUID usuario, UUID id) {
        return jdbc.sql(ALBUMES + " AND a.id=:id").param("usuario",usuario).param("id",id)
                .query((r,n) -> album(r)).optional();
    }
    public List<FotoDto> fotos(UUID usuario, UUID album) {
        return jdbc.sql("""
                SELECT f.*, COALESCE(f.lugar_nombre_libre,act.lugar_nombre) AS nombre_asociado,
                    COALESCE(f.lugar_id_libre,act.lugar_id) AS id_asociado
                FROM archivo_multimedia f LEFT JOIN actividad act ON act.id=f.actividad_id JOIN album a ON a.id=f.album_id JOIN viaje v ON v.id=a.viaje_id
                WHERE v.usuario_id=:usuario AND NOT v.eliminando_recuerdos AND NOT a.eliminando AND a.id=:album AND f.tipo='foto' AND f.estado<>'LEGADO'
                ORDER BY f.subido_en DESC,f.id DESC
                """).param("usuario",usuario).param("album",album).query((r,n) -> foto(r)).list();
    }
    public Optional<FotoPrivada> fotoPropia(UUID usuario, UUID id) {
        return jdbc.sql("""
                SELECT f.*, COALESCE(f.lugar_nombre_libre,act.lugar_nombre) AS nombre_asociado,
                    COALESCE(f.lugar_id_libre,act.lugar_id) AS id_asociado
                FROM archivo_multimedia f LEFT JOIN actividad act ON act.id=f.actividad_id JOIN album a ON a.id=f.album_id JOIN viaje v ON v.id=a.viaje_id
                WHERE v.usuario_id=:usuario AND NOT v.eliminando_recuerdos AND NOT a.eliminando AND f.id=:id AND f.tipo='foto' AND f.estado<>'LEGADO'
                """).param("usuario",usuario).param("id",id)
                .query((r,n) -> new FotoPrivada(foto(r),r.getObject("album_id",UUID.class),r.getString("ruta_privada"),r.getString("ruta_miniatura"))).optional();
    }
    public List<RecuerdoLugarDto> recuerdosPorLugar(UUID usuario) {
        return recuerdosPorLugar(usuario,"",null);
    }
    public List<RecuerdoLugarDto> recuerdosPorLugar(UUID usuario, String texto, UUID despues) {
        return jdbc.sql("""
                SELECT f.*, a.id AS origen_album, v.titulo AS origen_viaje,
                    COALESCE(f.lugar_id_libre, act.lugar_id) AS lugar_clave,
                    COALESCE(f.lugar_nombre_libre, act.lugar_nombre) AS lugar_nombre,
                    COALESCE(f.lugar_nombre_libre, act.lugar_nombre) AS nombre_asociado,
                    COALESCE(f.lugar_id_libre, act.lugar_id) AS id_asociado
                FROM archivo_multimedia f JOIN album a ON a.id=f.album_id JOIN viaje v ON v.id=a.viaje_id
                LEFT JOIN actividad act ON act.id=f.actividad_id
                WHERE v.usuario_id=:usuario AND NOT v.eliminando_recuerdos AND NOT a.eliminando
                    AND f.tipo='foto' AND f.estado='DISPONIBLE'
                    AND COALESCE(f.lugar_id_libre,act.lugar_id) IS NOT NULL
                    AND COALESCE(f.lugar_nombre_libre,act.lugar_nombre) IS NOT NULL
                AND (strpos(translate(lower(COALESCE(f.lugar_nombre_libre,act.lugar_nombre)),'áéíóúüñ','aeiouun'),translate(lower(:texto),'áéíóúüñ','aeiouun')) > 0
                        OR strpos(translate(lower(COALESCE(f.lugar_direccion,'')),'áéíóúüñ','aeiouun'),translate(lower(:texto),'áéíóúüñ','aeiouun')) > 0)
                AND (CAST(:despues AS uuid) IS NULL OR f.id > CAST(:despues AS uuid))
                ORDER BY f.id LIMIT 40
                """).param("usuario",usuario).param("texto",texto).param("despues",despues).query((r,n) -> new RecuerdoLugarDto(
                        r.getString("lugar_clave"),r.getString("lugar_nombre"),r.getString("lugar_direccion"),
                        r.getObject("origen_album",UUID.class),r.getString("origen_viaje"),foto(r))).list();
    }

    public boolean cambiarLugar(UUID usuario, UUID id, LugarFotoDto lugar) {
        String clave = lugar == null ? null : lugar.id() != null ? lugar.id() : jdbc.sql("SELECT clave_lugar_foto(:nombre,:direccion)")
                .param("nombre",lugar.nombre()).param("direccion",lugar.direccion()).query(String.class).single();
        return jdbc.sql("""
                UPDATE archivo_multimedia f SET actividad_id=NULL, lugar_id_libre=:clave,
                    lugar_nombre_libre=:nombre, lugar_direccion=:direccion, revision_lugar=revision_lugar+1
                FROM album a, viaje v
                WHERE f.album_id=a.id AND a.viaje_id=v.id AND v.usuario_id=:usuario AND f.id=:id
                    AND f.estado='DISPONIBLE' AND NOT a.eliminando AND NOT v.eliminando_recuerdos
                """).param("usuario",usuario).param("id",id).param("clave",clave)
                .param("nombre",lugar == null ? null : lugar.nombre().strip())
                .param("direccion",lugar == null ? null : lugar.direccion() == null ? null : lugar.direccion().strip()).update() == 1;
    }

    public Optional<AlbumDto> albumDelViaje(UUID usuario, UUID viaje) {
        return jdbc.sql(ALBUMES + " AND v.id=:viaje").param("usuario",usuario).param("viaje",viaje)
                .query((r,n) -> album(r)).optional();
    }
    public Optional<UUID> creacionAnterior(UUID usuario, UUID solicitud, ViajeExternoDto entrada) {
        var fila = jdbc.sql("SELECT viaje_id, entrada=CAST(:entrada AS jsonb) AS igual FROM creacion_viaje_externo WHERE usuario_id=:usuario AND solicitud_id=:solicitud")
                .param("usuario",usuario).param("solicitud",solicitud)
                .param("entrada",json.writeValueAsString(entrada))
                .query((r,n) -> Map.entry(r.getObject("viaje_id",UUID.class),r.getBoolean("igual"))).optional();
        if (fila.isPresent() && !fila.get().getValue())
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.CONFLICT,"La solicitud ya se utilizó con otros datos.");
        return fila.map(Map.Entry::getKey);
    }
    public void registrarCreacion(UUID usuario, UUID solicitud, UUID viaje, ViajeExternoDto entrada) {
        jdbc.sql("INSERT INTO creacion_viaje_externo VALUES(:usuario,:solicitud,:viaje,CAST(:entrada AS jsonb))")
                .param("usuario",usuario).param("solicitud",solicitud).param("viaje",viaje)
                .param("entrada",json.writeValueAsString(entrada)).update();
    }
    private static final String LUGARES_PROPIOS = """
                SELECT DISTINCT ON (COALESCE(f.lugar_id_libre,act.lugar_id)) COALESCE(f.lugar_id_libre,act.lugar_id) AS id,
                    COALESCE(f.lugar_nombre_libre,act.lugar_nombre) AS nombre, f.lugar_direccion
                FROM archivo_multimedia f JOIN album a ON a.id=f.album_id JOIN viaje v ON v.id=a.viaje_id
                LEFT JOIN actividad act ON act.id=f.actividad_id
                WHERE v.usuario_id=:usuario AND NOT v.eliminando_recuerdos AND NOT a.eliminando
                    AND f.estado='DISPONIBLE' AND COALESCE(f.lugar_id_libre,act.lugar_id) IS NOT NULL
                    AND COALESCE(f.lugar_nombre_libre,act.lugar_nombre) IS NOT NULL
                """;
    private static final String ORDEN_LUGARES = " ORDER BY COALESCE(f.lugar_id_libre,act.lugar_id), f.subido_en DESC, f.id ";
    public List<LugarFotoDto> lugaresPropios(UUID usuario, String texto, String despues) {
        return jdbc.sql(LUGARES_PROPIOS + """
                AND (CAST(:despues AS text) IS NULL OR COALESCE(f.lugar_id_libre,act.lugar_id)>:despues)
                AND strpos(translate(lower(COALESCE(f.lugar_nombre_libre,act.lugar_nombre)||' '||COALESCE(f.lugar_direccion,'')),
                        'áéíóúüñ','aeiouun'),translate(lower(:texto),'áéíóúüñ','aeiouun'))>0
                """ + ORDEN_LUGARES + " LIMIT 30")
                .param("usuario",usuario).param("texto",texto).param("despues",despues)
                .query((r,n) -> new LugarFotoDto(r.getString("nombre"),r.getString("lugar_direccion"),r.getString("id"))).list();
    }
    public Optional<LugarFotoDto> lugarPropio(UUID usuario, String id) {
        return jdbc.sql(LUGARES_PROPIOS + " AND COALESCE(f.lugar_id_libre,act.lugar_id)=:id" + ORDEN_LUGARES + " LIMIT 1")
                .param("usuario",usuario).param("id",id)
                .query((r,n) -> new LugarFotoDto(r.getString("nombre"),r.getString("lugar_direccion"),r.getString("id"))).optional();
    }

    public void bloquearCuenta(UUID usuario) {
        jdbc.sql("SELECT id FROM usuario WHERE id=:id FOR UPDATE").param("id",usuario).query(UUID.class).single();
    }
    public long bytesUsados(UUID usuario) {
        return jdbc.sql("""
                SELECT COALESCE(sum(f.bytes_original+f.bytes_miniatura),0) FROM archivo_multimedia f
                JOIN album a ON a.id=f.album_id JOIN viaje v ON v.id=a.viaje_id
                WHERE v.usuario_id=:id AND f.estado<>'LEGADO'
                """).param("id",usuario).query(Long.class).single();
    }
    public long numeroFotos(UUID album) {
        return jdbc.sql("SELECT count(*) FROM archivo_multimedia WHERE album_id=:id AND estado<>'LEGADO'")
                .param("id",album).query(Long.class).single();
    }
    public void reservar(UUID id, UUID album, FotoPreparada foto) {
        jdbc.sql("""
                INSERT INTO archivo_multimedia(id,album_id,tipo,ruta_privada,ruta_miniatura,nombre_original,
                    mime_type,bytes_original,bytes_miniatura,ancho,alto,estado)
                VALUES(:id,:album,'foto',:original,:miniatura,:nombre,:mime,:bytes,:bytesMini,:ancho,:alto,'PENDIENTE')
                """).param("id",id).param("album",album).param("original",id+"/original").param("miniatura",id+"/miniatura")
                .param("nombre",foto.nombre()).param("mime",foto.mime()).param("bytes",foto.original().length)
                .param("bytesMini",foto.miniatura().length).param("ancho",foto.ancho()).param("alto",foto.alto()).update();
    }
    public boolean estado(UUID usuario, UUID id, String nuevo, String anterior) {
        return jdbc.sql("""
                UPDATE archivo_multimedia f SET estado=:nuevo FROM album a,viaje v
                WHERE f.album_id=a.id AND a.viaje_id=v.id AND v.usuario_id=:usuario
                    AND f.id=:id AND f.estado=:anterior
                    AND (:nuevo <> 'DISPONIBLE' OR (NOT a.eliminando AND NOT v.eliminando_recuerdos))
                """).param("usuario",usuario).param("id",id).param("nuevo",nuevo).param("anterior",anterior).update()==1;
    }
    public boolean eliminar(UUID usuario, UUID id, String estado) {
        return jdbc.sql("""
                DELETE FROM archivo_multimedia f USING album a,viaje v
                WHERE f.album_id=a.id AND a.viaje_id=v.id AND v.usuario_id=:usuario AND f.id=:id AND f.estado=:estado
                """).param("usuario",usuario).param("id",id).param("estado",estado).update()==1;
    }
    private static AlbumDto album(ResultSet r) throws SQLException {
        return new AlbumDto(r.getObject("id",UUID.class),r.getObject("viaje_id",UUID.class),r.getString("titulo"),
                r.getString("viaje_titulo"),r.getString("destino"),r.getObject("fecha_inicio",LocalDate.class),
                r.getObject("fecha_fin",LocalDate.class),r.getLong("fotos"),r.getObject("portada",UUID.class),r.getBoolean("viaje_eliminado"),r.getBoolean("eliminando"));
    }
    private static FotoDto foto(ResultSet r) throws SQLException {
        return new FotoDto(r.getObject("id",UUID.class),r.getString("nombre_original"),r.getString("mime_type"),
                r.getLong("bytes_original"),r.getLong("bytes_miniatura"),r.getObject("ancho",Integer.class),
                r.getObject("alto",Integer.class),r.getString("estado"),r.getObject("subido_en",OffsetDateTime.class).toInstant(),
                r.getString("nombre_asociado") == null ? null : new LugarFotoDto(r.getString("nombre_asociado"), r.getString("lugar_direccion"),r.getString("id_asociado")), r.getLong("revision_lugar"));
    }
    public boolean existeAlbumDelViaje(UUID usuario, UUID viaje) {
        return jdbc.sql("""
                SELECT EXISTS (
                    SELECT 1
                    FROM album a
                    JOIN viaje v ON v.id = a.viaje_id
                    WHERE v.usuario_id = :usuario AND v.id = :viaje
                )
                """)
                .param("usuario", usuario)
                .param("viaje", viaje)
                .query(Boolean.class)
                .single();
    }

    public List<ArchivoDelViaje> archivosDelViaje(UUID usuario, UUID viaje) {
        return jdbc.sql("""
                SELECT f.id,f.ruta_privada,f.ruta_miniatura FROM archivo_multimedia f
                JOIN album a ON a.id=f.album_id JOIN viaje v ON v.id=a.viaje_id
                WHERE v.usuario_id=:usuario AND v.id=:viaje
                """).param("usuario",usuario).param("viaje",viaje)
                .query((r,n) -> new ArchivoDelViaje(r.getObject("id",UUID.class),r.getString("ruta_privada"),r.getString("ruta_miniatura"))).list();
    }

    public boolean haySubidasEnCurso(UUID usuario, UUID viaje) {
        return jdbc.sql("""
                SELECT EXISTS(SELECT 1 FROM archivo_multimedia f JOIN album a ON a.id=f.album_id
                JOIN viaje v ON v.id=a.viaje_id WHERE v.usuario_id=:usuario AND v.id=:viaje
                    AND f.estado='PENDIENTE' AND f.subido_en>now()-interval '10 minutes')
                """).param("usuario",usuario).param("viaje",viaje).query(Boolean.class).single();
    }

    public void retirarAlbumVacio(UUID usuario, UUID viaje) {
        jdbc.sql("""
                DELETE FROM album a USING viaje v WHERE a.viaje_id=v.id AND v.id=:viaje AND v.usuario_id=:usuario
                    AND NOT EXISTS(SELECT 1 FROM archivo_multimedia f WHERE f.album_id=a.id)
                """).param("usuario",usuario).param("viaje",viaje).update();
    }

    public void retirarReferenciasDelViaje(UUID usuario, UUID viaje) {
        jdbc.sql("""
                DELETE FROM archivo_multimedia f USING album a,viaje v
                WHERE f.album_id=a.id AND a.viaje_id=v.id AND v.id=:viaje AND v.usuario_id=:usuario
                """).param("usuario",usuario).param("viaje",viaje).update();
        retirarAlbumVacio(usuario,viaje);
    }

    public void marcarAlbumEliminando(UUID usuario, UUID album) {
        jdbc.sql("""
                UPDATE album a SET eliminando=true FROM viaje v
                WHERE a.viaje_id=v.id AND a.id=:album AND v.usuario_id=:usuario
                """).param("usuario",usuario).param("album",album).update();
    }

    public void retirarReferenciasDelAlbum(UUID usuario, UUID album) {
        jdbc.sql("""
                DELETE FROM archivo_multimedia f USING album a,viaje v
                WHERE f.album_id=a.id AND a.viaje_id=v.id AND a.id=:album AND v.usuario_id=:usuario
                """).param("usuario",usuario).param("album",album).update();
        jdbc.sql("DELETE FROM album a USING viaje v WHERE a.viaje_id=v.id AND a.id=:album AND v.usuario_id=:usuario")
                .param("usuario",usuario).param("album",album).update();
    }

    public record ArchivoDelViaje(UUID id, String original, String miniatura) {}
    public record FotoPrivada(FotoDto datos, UUID albumId, String original, String miniatura) {}
}
