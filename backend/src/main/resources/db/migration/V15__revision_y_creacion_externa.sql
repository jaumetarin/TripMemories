
ALTER TABLE archivo_multimedia ADD COLUMN revision_lugar bigint NOT NULL DEFAULT 0;
CREATE TABLE creacion_viaje_externo (
 usuario_id uuid NOT NULL REFERENCES usuario(id),
 solicitud_id uuid NOT NULL,
 viaje_id uuid NOT NULL REFERENCES viaje(id),
 entrada jsonb NOT NULL,
 PRIMARY KEY(usuario_id,solicitud_id)
);
CREATE INDEX ix_foto_lugar_disponible ON archivo_multimedia(lugar_id_libre, subido_en DESC,id)
 WHERE estado='DISPONIBLE';

CREATE FUNCTION clave_lugar_foto(nombre text, direccion text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
 SELECT md5(
  regexp_replace(translate(lower(btrim(nombre)), 'áéíóúüñ', 'aeiouun'), '\s+', ' ', 'g')
  || '|' ||
  regexp_replace(replace(replace(translate(lower(btrim(direccion)), 'áéíóúüñ', 'aeiouun'), 'c/', 'calle '), 'avda.', 'avenida '), '\s+', ' ', 'g')
 )
$$;
UPDATE archivo_multimedia SET lugar_id_libre=clave_lugar_foto(lugar_nombre_libre,lugar_direccion)
 WHERE lugar_nombre_libre IS NOT NULL AND lugar_direccion IS NOT NULL;
