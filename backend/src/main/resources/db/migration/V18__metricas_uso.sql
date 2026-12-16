CREATE TABLE metrica_uso (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tipo_evento varchar(64) NOT NULL,
    sujeto_hash char(64) NOT NULL,
    plan varchar(16),
    origen varchar(40),
    metadatos jsonb NOT NULL DEFAULT '{}'::jsonb,
    ocurrido_en timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX metrica_uso_tipo_ocurrido_idx ON metrica_uso (tipo_evento, ocurrido_en);
