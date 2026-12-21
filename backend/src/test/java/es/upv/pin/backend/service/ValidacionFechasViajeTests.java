package es.upv.pin.backend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import es.upv.pin.backend.dto.FechaHoraDto;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/**
 * REQUISITO: fechas y horas del viaje.
 *
 * Cómo leer este archivo:
 *   - Cada fila de una tabla es un caso de prueba. JUnit ejecuta el método una vez por fila.
 *   - Los números son los de la tabla de la IA, ya revisada. A1 y A2 se añadieron en la revisión.
 *   - Todas las pruebas suponen que hoy es 1 de marzo de 2027.
 */
@DisplayName("Fechas y horas del viaje")
class ValidacionFechasViajeTests {

    // ---------- Datos comunes ----------

    private static final DateTimeFormatter FORMATO = DateTimeFormatter.ofPattern("dd/MM/uuuu HH:mm");
    private static final LocalDateTime HOY = fecha("01/03/2027 12:00");

    private static final String MENSAJE_SALIDA_NO_POSTERIOR =
            "La salida debe ser posterior a la llegada. Revisa las fechas y las horas para disponer de tiempo de viaje.";
    private static final String MENSAJE_LLEGADA_PASADA =
            "La fecha de llegada debe ser hoy o un día posterior.";
    private static final String MENSAJE_MAS_DE_10_DIAS =
            "El viaje puede durar como máximo 10 días, contando el inicio y el fin.";

    /** La regla real de Rute, con la fecha de hoy fijada. */
    private final FechaHoraService regla =
            new FechaHoraService(Clock.fixed(HOY.toInstant(ZoneOffset.UTC), ZoneOffset.UTC));

    // ---------- Viajes que se aceptan ----------

    @DisplayName("Se acepta el viaje y se cuentan bien sus días")
    @ParameterizedTest(name = "Caso {0}: {4}")
    @CsvSource(delimiter = '|', textBlock = """
            # Caso | Llegada          | Salida           | Días | Qué comprueba
            1      | 03/03/2027 10:00 | 07/03/2027 18:00 | 5    | viaje normal
            2      | 01/03/2027 00:00 | 01/03/2027 23:59 | 1    | llegada hoy
            5      | 10/03/2027 10:00 | 10/03/2027 10:01 | 1    | salida un minuto después
            8      | 10/03/2027 20:00 | 11/03/2027 08:00 | 2    | hora de salida menor, al día siguiente
            10     | 05/03/2027 23:59 | 06/03/2027 00:00 | 2    | un minuto que ocupa dos días
            11     | 01/03/2027 09:00 | 10/03/2027 09:00 | 10   | duración máxima
            14     | 01/03/2027 08:00 | 10/03/2027 22:00 | 10   | diez días con salida por la noche
            15     | 25/03/2027 12:00 | 03/04/2027 12:00 | 10   | cambio de mes
            16     | 26/03/2027 12:00 | 29/03/2027 12:00 | 4    | cambio de hora
            17     | 25/12/2027 10:00 | 03/01/2028 10:00 | 10   | cambio de año
            18     | 25/02/2028 10:00 | 05/03/2028 10:00 | 10   | año bisiesto
            32     | 15/06/2030 10:00 | 20/06/2030 10:00 | 6    | llegada lejana
            A1     | 10/03/2027 10:00 | 10/03/2027 18:00 | 1    | de 10:00 a 18:00 el mismo día
            A2     | 10/03/2027 18:00 | 11/03/2027 10:00 | 2    | de 18:00 a 10:00 del día siguiente
            """)
    void aceptaElViajeYCuentaSusDias(
            String caso, String llegada, String salida, int diasEsperados, String queComprueba) {
        // 1. Preparar: el viaje que escribe la persona, todavía sin duración
        FechaHoraDto viaje = new FechaHoraDto(fecha(llegada), fecha(salida), null);

        // 2. Ejecutar: se lo pasamos a la regla real de Rute
        FechaHoraDto resultado = regla.validar(viaje);

        // 3. Comprobar: mismas fechas y duración correcta
        assertEquals(new FechaHoraDto(fecha(llegada), fecha(salida), diasEsperados), resultado);
    }

    // ---------- Viajes que se rechazan ----------

    @DisplayName("Se rechaza si la salida no es posterior a la llegada")
    @ParameterizedTest(name = "Caso {0}: {3}")
    @CsvSource(delimiter = '|', textBlock = """
            # Caso | Llegada          | Salida           | Qué comprueba
            6      | 10/03/2027 10:00 | 10/03/2027 10:00 | misma fecha y hora
            7      | 10/03/2027 10:00 | 10/03/2027 09:59 | salida un minuto antes
            9      | 10/03/2027 08:00 | 09/03/2027 20:00 | salida el día anterior
            """)
    void rechazaUnaSalidaQueNoEsPosterior(
            String caso, String llegada, String salida, String queComprueba) {
        compruebaQueSeRechaza(llegada, salida, MENSAJE_SALIDA_NO_POSTERIOR);
    }

    // El caso 31 tiene dos errores, pero Rute avisa de uno cada vez.
    @DisplayName("Se rechaza si la llegada es anterior a hoy")
    @ParameterizedTest(name = "Caso {0}: {3}")
    @CsvSource(delimiter = '|', textBlock = """
            # Caso | Llegada          | Salida           | Qué comprueba
            3      | 28/02/2027 23:59 | 02/03/2027 10:00 | llegada ayer
            4      | 10/02/2027 10:00 | 12/02/2027 10:00 | todo el viaje en el pasado
            31     | 20/02/2027 10:00 | 05/03/2027 10:00 | llegada pasada y 14 días
            """)
    void rechazaUnaLlegadaPasada(
            String caso, String llegada, String salida, String queComprueba) {
        compruebaQueSeRechaza(llegada, salida, MENSAJE_LLEGADA_PASADA);
    }

    @DisplayName("Se rechaza si dura más de 10 días")
    @ParameterizedTest(name = "Caso {0}: {3}")
    @CsvSource(delimiter = '|', textBlock = """
            # Caso | Llegada          | Salida           | Qué comprueba
            12     | 01/03/2027 09:00 | 11/03/2027 09:00 | once días
            13     | 01/03/2027 20:00 | 11/03/2027 08:00 | once días con menos de 240 horas
            19     | 25/02/2028 10:00 | 06/03/2028 10:00 | once días en año bisiesto
            """)
    void rechazaMasDeDiezDias(
            String caso, String llegada, String salida, String queComprueba) {
        compruebaQueSeRechaza(llegada, salida, MENSAJE_MAS_DE_10_DIAS);
    }

    // Una casilla vacía significa que falta ese dato.
    // En el caso 30 faltan los dos, pero Rute avisa primero de la llegada.
    @DisplayName("Se rechaza si falta un dato y se explica cuál")
    @ParameterizedTest(name = "Caso {0}: {4}")
    @CsvSource(delimiter = '|', textBlock = """
            # Caso | Llegada          | Salida           | Mensaje esperado                        | Qué comprueba
            26     |                  | 12/03/2027 10:00 | Completa la fecha y la hora de llegada. | falta la llegada
            28     | 10/03/2027 10:00 |                  | Completa la fecha y la hora de salida.  | falta la salida
            30     |                  |                  | Completa la fecha y la hora de llegada. | faltan todos los datos
            """)
    void explicaQueDatoFalta(
            String caso, String llegada, String salida, String mensajeEsperado, String queComprueba) {
        compruebaQueSeRechaza(llegada, salida, mensajeEsperado);
    }

    // ---------- Ayudas ----------

    /** Comprueba que Rute rechaza el viaje y que lo hace por el motivo esperado. */
    private void compruebaQueSeRechaza(String llegada, String salida, String mensajeEsperado) {
        // 1. Preparar: el viaje que escribe la persona
        FechaHoraDto viaje = new FechaHoraDto(fecha(llegada), fecha(salida), null);

        // 2. Ejecutar: la regla real de Rute debe rechazarlo
        IllegalArgumentException rechazo =
                assertThrows(IllegalArgumentException.class, () -> regla.validar(viaje));

        // 3. Comprobar: el mensaje es el de ese motivo
        assertEquals(mensajeEsperado, rechazo.getMessage());
    }

    /** Convierte "10/03/2027 18:00" en una fecha. Una casilla vacía se queda sin fecha. */
    private static LocalDateTime fecha(String texto) {
        return texto == null ? null : LocalDateTime.parse(texto, FORMATO);
    }
}
