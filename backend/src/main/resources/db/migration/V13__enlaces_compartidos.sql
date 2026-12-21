-- Una copia pública inmutable por enlace. Nunca contiene la configuración privada.
CREATE TABLE enlace_compartido (
    id uuid PRIMARY KEY,
    itinerario_id uuid NOT NULL REFERENCES itinerario(id) ON DELETE CASCADE,
    token varchar(43) NOT NULL UNIQUE CHECK (token ~ '^[A-Za-z0-9_-]{43}$'),
    contenido jsonb NOT NULL CHECK (jsonb_typeof(contenido) = 'object'),
    creado_en timestamptz NOT NULL,
    caduca_en timestamptz NOT NULL,
    revocado_en timestamptz,
    CHECK (caduca_en > creado_en)
);

-- Al renovar un enlace caducado se retira primero el anterior en la misma transacción.
CREATE UNIQUE INDEX uq_enlace_vigente_por_version
    ON enlace_compartido(itinerario_id) WHERE revocado_en IS NULL;
