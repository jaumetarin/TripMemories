
ALTER TABLE archivo_multimedia ALTER COLUMN lugar_nombre_libre TYPE text;
ALTER FUNCTION clave_lugar_foto(text,text) RENAME TO clave_lugar_foto_v1;
CREATE FUNCTION clave_lugar_foto(nombre text, direccion text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
 SELECT md5(jsonb_build_array(
  regexp_replace(translate(lower(btrim(nombre)), 'áéíóúüñ', 'aeiouun'), '\s+', ' ', 'g'),
  regexp_replace(replace(replace(translate(lower(btrim(direccion)), 'áéíóúüñ', 'aeiouun'), 'c/', 'calle '), 'avda.', 'avenida '), '\s+', ' ', 'g')
 )::text)
$$;
UPDATE archivo_multimedia SET lugar_id_libre=clave_lugar_foto(lugar_nombre_libre,lugar_direccion)
 WHERE lugar_nombre_libre IS NOT NULL AND lugar_direccion IS NOT NULL
 AND lugar_id_libre=clave_lugar_foto_v1(lugar_nombre_libre,lugar_direccion);
DROP FUNCTION clave_lugar_foto_v1(text,text);
