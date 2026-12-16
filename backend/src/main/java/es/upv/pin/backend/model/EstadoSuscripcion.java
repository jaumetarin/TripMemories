package es.upv.pin.backend.model;

public enum EstadoSuscripcion {
    INACTIVA, ACTIVA, PERIODO_GRACIA, CANCELADA, IMPAGADA, EXPIRADA;

    public boolean concedePremium() {
        return this == ACTIVA || this == PERIODO_GRACIA;
    }
}
