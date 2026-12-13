# Resultados: fechas y horas del viaje

Ejecución del 10 de diciembre de 2026 a las 19:03, sobre una copia limpia de la rama `validacion-fechas-horas`, sin servicios externos. Las pruebas suponen que hoy es 1 de marzo de 2027.

## Pruebas

30 ejecutadas, 30 superadas.

| Clase | Pruebas | Casos |
|---|---|---|
| `ValidacionFechasViajeTests` | 26 | 1–19, 26, 28, 30, 31, 32, A1 y A2 |
| `ValidacionFechasViajeControllerTests` | 4 | 20–23 |

## Qué queda cubierto de los 32 casos de la IA

| Casos | Situación |
|---|---|
| 1–23, 26, 28, 30, 31 y 32 | 28 casos con su propia prueba de JUnit |
| 25 y 27 | Cubiertos en el servidor por las pruebas de los casos 26 y 28 |
| 24 | Sin probar: escribir `mañana` como fecha solo se puede comprobar en la pantalla |
| 29 | Descartado |

Las 30 pruebas son esos 28 casos más A1 y A2. Los casos 25 y 27 no tienen prueba propia: para el servidor, que falte la fecha o que falte la hora es el mismo dato vacío.

Estas pruebas no comprueban la pantalla: ni el aviso que ve el usuario en el formulario ni si puede avanzar al paso siguiente.

## Revisión de los casos propuestos por la IA

| Casos | Decisión |
|---|---|
| 1–23, 26, 28 y 32 | Aceptados |
| 25 y 27 | Corregidos: se comprueban en el servidor, igual que 26 y 28 |
| 24 | Sin probar: solo se puede comprobar en la pantalla |
| 30 y 31 | Corregidos: la aplicación avisa de un error cada vez |
| 29 | Descartado: el selector de hora no admite espacios |
| A1 y A2 | Añadidos: de 10:00 a 18:00 el mismo día y de 18:00 a 10:00 del día siguiente |

## Cobertura (JaCoCo 0.8.14)

| Código | Líneas | Ramas |
|---|---|---|
| Método `validar`, que contiene la regla | 16/17 (94 %) | 11/12 (92 %) |
| Clase `FechaHoraService` completa | 19/28 (68 %) | 11/22 (50 %) |

En `validar` falta el caso de no recibir ningún dato del viaje. El resto de la clase sin cubrir es `validarActividad`, que trata de actividades y no de este requisito, y el constructor que usa la hora real.

## Comprobación de las propias pruebas

En una copia temporal se cambió la regla a propósito, un cambio cada vez. Las pruebas detectaron los seis cambios.

| Cambio | Pruebas que dejaron de pasar |
|---|---|
| Permitir 11 días | 3 |
| Permitir salida igual a la llegada | 1 |
| No contar el último día | 17 |
| Contar bloques de 24 horas en lugar de días | 4 |
| Permitir llegar ayer | 1 |
| Comparar solo las horas, sin la fecha | 16 |

## Repetir

Desde `backend`: `.\mvnw.cmd "-Dtest=ValidacionFechasViaje*" test`

Si el editor ya había compilado el proyecto, JaCoCo puede contar otro número de líneas. Para obtener estas cifras hay que partir de una copia limpia.
