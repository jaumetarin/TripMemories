package es.upv.pin.backend.controller;

import es.upv.pin.backend.PostgresTest;
import es.upv.pin.backend.dto.*;
import es.upv.pin.backend.model.*;
import es.upv.pin.backend.repository.ViajeRepository;
import es.upv.pin.backend.service.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.*;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class CompartirItinerarioIntegrationTests extends PostgresTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcClient jdbc;
    @Autowired ObjectMapper json;
    @Autowired ViajeService viajes;
    @Autowired ViajeRepository repositorio;
    @Autowired ConsultaViajeService consultas;
    @Autowired CompartirItinerarioService compartir;
    @Autowired ActivarVersionService activacion;
    private UUID usuario, viaje, version;
    private UsuarioAutenticado principal;
    private ConfiguracionItinerarioDto configuracion;

    @BeforeEach void preparar() {
        usuario = UUID.randomUUID();
        var correo = usuario + "@example.test";
        jdbc.sql("INSERT INTO usuario(id,nombre,correo,password_hash,correo_verificado) VALUES(:id,'Nombre privado',:correo,'hash',true)")
                .param("id", usuario).param("correo", correo).update();
        principal = new UsuarioAutenticado(new Usuario(usuario, "Nombre privado", correo, "hash", true));
        var inicio = LocalDate.now().plusDays(30).atTime(10, 0);
        configuracion = new ConfiguracionItinerarioDto(new DestinoDto("ciudad", "Valencia", "Valencia", "España", 39.47, -.37),
                new FechaHoraDto(inicio, inicio.plusHours(8), 1), "Dirección privada 123",
                new PreferenciasDto(List.of(CategoriaTuristica.ARTE_MUSEOS), List.of(), List.of(), NivelGasto.MODERADO, 3.0),
                new RitmoDiarioDto(LocalTime.of(13, 0), LocalTime.of(15, 0), 120, 15, 10),
                new AlojamientoDto("hotel-privado", "Hotel secreto", "Dirección privada 123", 39.123456, -.123456));
        viaje = viajes.guardarNuevo(usuario, new GuardarViajeDto("Título privado"), configuracion, plan("Museo original"));
        version = repositorio.listarVersionesPropias(usuario, viaje).getFirst().id();
    }

    @Test void comparteSoloLaCopiaAutorizadaSinDatosPrivadosNiGeometriaDelAlojamiento() throws Exception {
        var enlace = crearPorApi(version);
        String contenido = mvc.perform(get(publica(enlace))).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andExpect(jsonPath("$.version").value(1))
                .andExpect(jsonPath("$.dias[0].bloques[1].lugar.nombre").value("Museo original"))
                .andExpect(jsonPath("$.dias[0].bloques[2].lugar.nombre").value("Restaurante público"))
                .andExpect(jsonPath("$.dias[0].bloques[0].lugar").isEmpty())
                .andReturn().getResponse().getContentAsString();
        for (String privado : List.of("Nombre privado", "Título privado", "Dirección privada", "Hotel secreto", "hotel-privado",
                usuario.toString(), viaje.toString(), version.toString(), "39.123456", "configuracion", "trazados", "advertencias", "fuentes", "album", "foto", "token")) {
            assertFalse(contenido.contains(privado), "Se filtró el dato: " + privado);
        }
        assertEquals(Duration.ofDays(30), Duration.between(enlace.creadoEn(), enlace.caducaEn()));
        mvc.perform(get("/api/viajes/" + viaje)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/albumes")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/auth/sesion")).andExpect(status().isUnauthorized());
        mvc.perform(post(publica(enlace)).with(csrf())).andExpect(status().isUnauthorized());
    }

    @Test void cambiarLaVersionActivaNoModificaElEnlaceYSePuedeCompartirUnaAnterior() throws Exception {
        viajes.actualizar(usuario, viaje, new ActualizarViajeDto("Otro título privado", 1L), configuracion, plan("Museo nuevo"));
        var enlace = crearPorApi(version); // Versión anterior, no la activa.
        String anterior = mvc.perform(get(publica(enlace))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertTrue(anterior.contains("Museo original")); assertFalse(anterior.contains("Museo nuevo"));
        activacion.activar(usuario, viaje, version, new ActivarVersionDto(2L));
        viajes.actualizar(usuario, viaje, new ActualizarViajeDto("Tercer título", 3L), configuracion, plan("Museo tercero"));
        String posterior = mvc.perform(get(publica(enlace))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertEquals(anterior, posterior);
    }

    @Test void revocarImpideConsultasNuevasYElPropietarioConservaSuViaje() throws Exception {
        var enlace = crearPorApi(version);
        mvc.perform(get(publica(enlace))).andExpect(status().isOk());
        mvc.perform(delete(privada() + "/" + enlace.id()).with(user(principal)).with(csrf())).andExpect(status().isNoContent());
        for (int i = 0; i < 2; i++) mvc.perform(get(publica(enlace)))
                .andExpect(status().isNotFound()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.dias").doesNotExist());
        mvc.perform(get("/api/viajes/" + viaje).with(user(principal))).andExpect(status().isOk());
        mvc.perform(delete(privada() + "/" + enlace.id()).with(user(principal)).with(csrf())).andExpect(status().isNoContent());
        var nuevo = crearPorApi(version);
        assertNotEquals(enlace.ruta(), nuevo.ruta());
        mvc.perform(get(publica(nuevo))).andExpect(status().isOk());
    }

    @Test void caducaSinRenovarseAlRepetirYPermiteCrearOtroDistinto() throws Exception {
        var primero = crearPorApi(version);
        assertEquals(primero, crearPorApi(version));
        // Simular el paso del tiempo sin esperas ni tocar el reloj del sistema.
        jdbc.sql("UPDATE enlace_compartido SET creado_en=now()-interval '31 days', caduca_en=now()-interval '1 second' WHERE id=:id")
                .param("id", primero.id()).update();
        mvc.perform(get(publica(primero))).andExpect(status().isNotFound());
        var nuevo = crearPorApi(version);
        assertNotEquals(primero.ruta(), nuevo.ruta());
        mvc.perform(get(publica(primero))).andExpect(status().isNotFound());
        mvc.perform(get(publica(nuevo))).andExpect(status().isOk());
    }

    @Test void gestionExigePropietarioSesionCsrfYCorreoVerificado() throws Exception {
        var enlace = crearPorApi(version);
        mvc.perform(get(privada())).andExpect(status().isUnauthorized());
        mvc.perform(post(privada()).with(csrf()).contentType("application/json").content(cuerpo(version))).andExpect(status().isUnauthorized());
        mvc.perform(post(privada()).with(user(principal)).contentType("application/json").content(cuerpo(version))).andExpect(status().isForbidden());
        mvc.perform(delete(privada() + "/" + enlace.id()).with(user(principal))).andExpect(status().isForbidden());
        var otro = new UsuarioAutenticado(new Usuario(UUID.randomUUID(), "Otro", "otro@example.test", "hash", true));
        mvc.perform(get(privada()).with(user(otro))).andExpect(status().isNotFound());
        mvc.perform(post(privada()).with(user(otro)).with(csrf()).contentType("application/json").content(cuerpo(version))).andExpect(status().isNotFound());
        mvc.perform(delete(privada() + "/" + enlace.id()).with(user(otro)).with(csrf())).andExpect(status().isNotFound());
        mvc.perform(post(privada()).with(user(principal)).with(csrf()).contentType("application/json").content(cuerpo(UUID.randomUUID()))).andExpect(status().isNotFound());
        mvc.perform(post(privada()).with(user(principal)).with(csrf()).contentType("application/json").content("{}")).andExpect(status().isBadRequest());
        jdbc.sql("UPDATE usuario SET correo_verificado=false WHERE id=:id").param("id", usuario).update();
        mvc.perform(post(privada()).with(user(principal)).with(csrf()).contentType("application/json").content(cuerpo(version))).andExpect(status().isForbidden());
    }

    @Test void dosCreacionesSimultaneasReutilizanUnSoloEnlace() throws Exception {
        try (var tareas = Executors.newFixedThreadPool(2)) {
            var salida = new CountDownLatch(1);
            Callable<EnlaceCompartidoDto> crear = () -> { salida.await(); return compartir.crear(usuario, viaje, version); };
            var a = tareas.submit(crear); var b = tareas.submit(crear); salida.countDown();
            assertEquals(a.get(20, TimeUnit.SECONDS).id(), b.get(20, TimeUnit.SECONDS).id());
        }
        assertEquals(1, compartir.listar(usuario, viaje).size());
    }

    @Test void eliminarViajeInvalidaTambienSusEnlacesYNoDistingueTokensInvalidos() throws Exception {
        var enlace = crearPorApi(version);
        jdbc.sql("UPDATE viaje SET eliminado_en=now() WHERE id=:id").param("id", viaje).update();
        mvc.perform(get(publica(enlace))).andExpect(status().isNotFound());
        mvc.perform(get("/api/compartidos/" + "x".repeat(43))).andExpect(status().isNotFound());
        mvc.perform(get("/api/compartidos/invalido")).andExpect(status().isNotFound());
    }

    @Test void unLugarEnLaPosicionExactaDelAlojamientoTampocoSePublica() {
        var inicio = configuracion.disponibilidad().llegada();
        var lugaresPrivados = List.of(
                new LugarDto("hotel-privado", "Hotel secreto", "Dirección privada 123", 39.123456, -.123456, List.of(), List.of(), null),
                new LugarDto("otro-id", "Otra entrada", "Otra dirección", 39.123456, -.123456, List.of(), List.of(), null),
                new LugarDto("entrada-restaurante", "Otro nombre", "Dirección abreviada", 39.12349, -.12349, List.of(), List.of(), null),
                new LugarDto("otra-entrada", "Restaurante del edificio", "  DIRECCIÓN PRIVADA 123  ", 39.123457, -.123457, List.of(), List.of(), null));
        for (var lugarPrivado : lugaresPrivados) {
            var bloque = new BloqueItinerarioDto(TipoBloqueItinerario.VISITA, inicio, inicio.plusHours(1), candidato(lugarPrivado),
                    null, null, null, null, null, false, "Texto privado");
            var plan = new ItinerarioGeneradoDto(List.of(new DiaItinerarioDto(inicio.toLocalDate(), inicio, inicio.plusHours(8), List.of(bloque))), List.of(), false, 1, 1, List.of(), false);
            var version = consultas.recuperarVersion(usuario, viaje, this.version);
            var publico = new VistaPublicaItinerario().preparar(new VersionItinerarioDto(viaje, version.resumen(), configuracion, plan));
            assertNull(publico.dias().getFirst().bloques().getFirst().lugar());
        }
    }

    private String privada() { return "/api/viajes/" + viaje + "/enlaces"; }
    private String publica(EnlaceCompartidoDto e) { return "/api/compartidos/" + e.ruta().substring("#compartir=".length()); }
    private String cuerpo(UUID id) { return json.writeValueAsString(new CrearEnlaceDto(id)); }
    private EnlaceCompartidoDto crearPorApi(UUID id) throws Exception {
        String datos = mvc.perform(post(privada()).with(user(principal)).with(csrf()).contentType("application/json").content(cuerpo(id)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readValue(datos, EnlaceCompartidoDto.class);
    }
    private CandidatoEvaluadoDto candidato(LugarDto lugar) {
        return new CandidatoEvaluadoDto(lugar, 90, 60, "Arte", "Motivo privado", CostLevel.UNKNOWN, "Información privada",
                List.of("https://example.test/privado"), null, null, "LOCAL", CostConfidence.UNKNOWN, ScheduleStatus.UNVERIFIED,
                null, null, null, "Descripción privada", null, 90);
    }
    private ItinerarioGeneradoDto plan(String nombre) {
        var inicio = configuracion.disponibilidad().llegada();
        var visita = candidato(new LugarDto("museo", nombre, "Dirección pública", 39.47, -.37, List.of(CategoriaTuristica.ARTE_MUSEOS), List.of(), null));
        var bloques = List.of(
                new BloqueItinerarioDto(TipoBloqueItinerario.TRASLADO, inicio, inicio.plusMinutes(20), null, "hotel-privado", "museo", 1200., 1200., "ors", false, "Desde Hotel secreto"),
                new BloqueItinerarioDto(TipoBloqueItinerario.VISITA, inicio.plusMinutes(20), inicio.plusHours(2), visita, null, null, null, null, null, true, "Nota privada"),
                new BloqueItinerarioDto(TipoBloqueItinerario.COMIDA, inicio.plusHours(3), inicio.plusHours(4), null, null, null, null, null, null, true, "Comida",
                        new OpcionComidaDto("restaurante", "Restaurante público", 39.48, -.38, "Dirección pública"), List.of()));
        return new ItinerarioGeneradoDto(List.of(new DiaItinerarioDto(inicio.toLocalDate(), inicio, inicio.plusHours(8), bloques)),
                List.of("Hotel secreto"), false, 1, 1, List.of(visita), false, List.of(),
                Map.of("hotel-privado>museo", new GeometriaTramoDto(List.of(List.of(-.123456, 39.123456), List.of(-.37, 39.47)), "ors")));
    }
}
