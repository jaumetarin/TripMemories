package es.upv.pin.backend.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import es.upv.pin.backend.exception.FechaHoraExceptionHandler;
import es.upv.pin.backend.service.FechaHoraService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

/**
 * REQUISITO: fechas y horas del viaje. Fechas y horas que no existen.
 *
 * Una fecha como el 29/02/2027 no se puede crear en Java, así que no llega a la regla.
 * Por eso aquí se simula la petición que envía la pantalla, sin abrir un servidor.
 * Las fechas van como las envía la pantalla: año-mes-díaThora.
 */
@DisplayName("Fechas y horas que no existen")
class ValidacionFechasViajeControllerTests {

    // ---------- Datos comunes ----------

    private static final String DIRECCION = "/api/itinerarios/validar-fecha-hora";
    private static final String MENSAJE_FECHA_NO_VALIDA =
            "Envía una fecha y hora válidas para llegada y salida, con el formato AAAA-MM-DDTHH:mm.";

    /** Hoy es 1 de marzo de 2027, como en las demás pruebas. */
    private static final Clock HOY = Clock.fixed(Instant.parse("2027-03-01T12:00:00Z"), ZoneOffset.UTC);

    /** Simula las peticiones a la parte de Rute que recibe las fechas. */
    private final MockMvc rute = MockMvcBuilders
            .standaloneSetup(new FechaHoraController(new FechaHoraService(HOY)))
            .setControllerAdvice(new FechaHoraExceptionHandler())
            .build();

    // ---------- Peticiones que se rechazan ----------

    @DisplayName("Se rechaza una fecha u hora que no existe")
    @ParameterizedTest(name = "Caso {0}: {3}")
    @CsvSource(delimiter = '|', textBlock = """
            # Caso | Llegada          | Salida           | Qué comprueba
            20     | 2027-02-29T10:00 | 2027-03-03T10:00 | 29 de febrero en un año no bisiesto
            21     | 2027-04-31T10:00 | 2027-05-02T10:00 | 31 de abril
            22     | 2027-03-10T25:00 | 2027-03-12T10:00 | las 25:00
            23     | 2027-03-10T10:60 | 2027-03-12T10:00 | las 10:60
            """)
    void rechazaFechasYHorasQueNoExisten(
            String caso, String llegada, String salida, String queComprueba) throws Exception {
        // 1. Preparar: los datos que enviaría la pantalla
        String datos = """
                {"llegada": "%s", "salida": "%s"}
                """.formatted(llegada, salida);

        // 2. Ejecutar: se envían a Rute
        ResultActions respuesta = rute.perform(
                post(DIRECCION).contentType(MediaType.APPLICATION_JSON).content(datos));

        // 3. Comprobar: error 400 (petición incorrecta) y su mensaje
        respuesta.andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.mensaje").value(MENSAJE_FECHA_NO_VALIDA));
    }
}
