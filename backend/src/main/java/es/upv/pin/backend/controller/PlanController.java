package es.upv.pin.backend.controller;

import es.upv.pin.backend.model.Plan;
import es.upv.pin.backend.model.UsuarioAutenticado;
import es.upv.pin.backend.service.PlanService;
import es.upv.pin.backend.service.SuscripcionService;
import java.util.Arrays;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/planes")
public class PlanController {
    private final PlanService servicio;
    private final SuscripcionService suscripciones;
    public PlanController(PlanService servicio, SuscripcionService suscripciones) {
        this.servicio = servicio;
        this.suscripciones = suscripciones;
    }
    public record Oferta(Plan plan, int generacionesMes, int generacionesHora, long cuotaBytes) {
        static Oferta de(Plan p) { return new Oferta(p, p.generacionesMes(), p.generacionesHora(), p.cuotaBytes()); }
    }
    public record Actual(Plan plan, int generacionesMes, int generacionesHora, long cuotaBytes, boolean demoHabilitada) {}
    public record Cambio(Plan plan) {}
    private Actual dto(Plan p, boolean demo) { return new Actual(p, p.generacionesMes(), p.generacionesHora(), p.cuotaBytes(), demo); }
    @GetMapping("/oferta")
    public List<Oferta> oferta() { return Arrays.stream(Plan.values()).map(Oferta::de).toList(); }
    @GetMapping("/actual")
    public ResponseEntity<Actual> actual(@AuthenticationPrincipal UsuarioAutenticado usuario) {
        Plan plan = servicio.actual(usuario.getId());
        boolean demo = servicio.demoHabilitada() && !suscripciones.gestionaPlan(usuario.getId());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(dto(plan, demo));
    }
    @PostMapping("/demo/cambiar")
    public ResponseEntity<Actual> cambiar(@AuthenticationPrincipal UsuarioAutenticado usuario, @RequestBody Cambio cambio) {
        if (suscripciones.gestionaPlan(usuario.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "El plan se gestiona mediante Stripe.");
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(dto(servicio.cambiarDemo(usuario.getId(), cambio.plan()), true));
    }
}
