package es.upv.pin.backend.exception;

import es.upv.pin.backend.model.Plan;
import org.springframework.http.HttpStatus;

public class ControlGeneracionException extends RuntimeException {
    private final HttpStatus estado;
    private final long esperaSegundos;
    private final Plan plan;

    public ControlGeneracionException(HttpStatus estado, String mensaje, long esperaSegundos) {
        this(estado, mensaje, esperaSegundos, null);
    }

    public ControlGeneracionException(HttpStatus estado, String mensaje, long esperaSegundos, Plan plan) {
        super(mensaje);
        this.estado = estado;
        this.esperaSegundos = esperaSegundos;
        this.plan = plan;
    }

    public HttpStatus getEstado() { return estado; }
    public long getEsperaSegundos() { return esperaSegundos; }
    public Plan getPlan() { return plan; }
}
