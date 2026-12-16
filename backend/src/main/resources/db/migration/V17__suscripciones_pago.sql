CREATE TABLE suscripcion_usuario (
    usuario_id uuid PRIMARY KEY REFERENCES usuario(id) ON DELETE CASCADE,
    stripe_customer_id varchar(120) UNIQUE,
    stripe_subscription_id varchar(120) UNIQUE,
    estado varchar(32) NOT NULL CHECK (estado IN ('INACTIVA', 'ACTIVA', 'PERIODO_GRACIA', 'CANCELADA', 'IMPAGADA', 'EXPIRADA')),
    cancela_al_fin_periodo boolean NOT NULL DEFAULT false,
    inicio_periodo_actual timestamptz,
    fin_periodo_actual timestamptz,
    gracia_hasta timestamptz,
    ultimo_evento_stripe_en timestamptz,
    actualizado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sesion_checkout_stripe (
    stripe_session_id varchar(120) PRIMARY KEY,
    usuario_id uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
    estado varchar(20) NOT NULL CHECK (estado IN ('PENDIENTE', 'COMPLETADA', 'FALLIDA', 'CANCELADA', 'EXPIRADA')),
    creado_en timestamptz NOT NULL DEFAULT now(),
    actualizado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sesion_checkout_usuario_idx ON sesion_checkout_stripe (usuario_id, creado_en DESC);

CREATE TABLE evento_webhook_stripe (
    event_id varchar(120) PRIMARY KEY,
    tipo varchar(80) NOT NULL,
    procesado_en timestamptz NOT NULL DEFAULT now()
);
