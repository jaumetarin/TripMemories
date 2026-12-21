# Generación de casos con IA: prompt y respuesta original

- Modelo indicado por Denis: Opus 5.5 (chat nuevo de Claude).
- Respuesta recibida: 10 de diciembre de 2026.
- Archivo recreado el 11 de diciembre de 2026 con el texto que Denis pegó en el chat del proyecto.
- La respuesta se conserva sin correcciones. La revisión va en un documento aparte.

## Prompt utilizado (texto confirmado por Denis el 11 de diciembre de 2026)

> Una aplicación de viajes pide fecha y hora de llegada y de salida. Todos los datos son obligatorios. La salida debe ser posterior a la llegada, comparando fecha y hora juntas. El viaje dura entre 1 y 10 días, contando el primero y el último. La llegada no puede ser anterior a hoy; supón que hoy es 1 de marzo de 2027. Propón casos de prueba variados, incluyendo límites y errores frecuentes. Devuélvelos en una tabla con: llegada, salida, resultado esperado (se acepta o se rechaza), duración si se acepta y motivo.

## Respuesta original

```text
Supuestos que he tomado:

Duración: se cuenta en días de calendario, ambos incluidos: (fecha de salida − fecha de llegada) + 1. Las horas no influyen.
"No anterior a hoy": se compara solo la fecha. Cualquier hora del 01/03/2027 vale.
Límite superior: no hay fecha máxima de llegada.
Años bisiestos: 2027 no lo es. 2028 sí, así que tiene 29/02.
Formato: todas las fechas son dd/mm/aaaa y las horas hh:mm.
#	Llegada	Salida	Resultado	Duración	Motivo
1	03/03/2027 10:00	07/03/2027 18:00	Se acepta	5 días	Caso normal
2	01/03/2027 00:00	01/03/2027 23:59	Se acepta	1 día	Llegada justo hoy, en el primer minuto del día (límite inferior)
3	28/02/2027 23:59	02/03/2027 10:00	Se rechaza	—	La llegada es ayer, un minuto antes del límite
4	10/02/2027 10:00	12/02/2027 10:00	Se rechaza	—	Todo el viaje está en el pasado
5	10/03/2027 10:00	10/03/2027 10:01	Se acepta	1 día	Salida un minuto después; duración mínima
6	10/03/2027 10:00	10/03/2027 10:00	Se rechaza	—	Salida igual a la llegada; tiene que ser posterior
7	10/03/2027 10:00	10/03/2027 09:59	Se rechaza	—	Misma fecha y salida más temprana. Falla si solo se comparan fechas
8	10/03/2027 20:00	11/03/2027 08:00	Se acepta	2 días	Hora de salida menor, pero fecha posterior. Falla si se comparan fecha y hora por separado
9	10/03/2027 08:00	09/03/2027 20:00	Se rechaza	—	Hora de salida mayor, pero fecha anterior. Falla si solo se comparan horas
10	05/03/2027 23:59	06/03/2027 00:00	Se acepta	2 días	Solo un minuto de diferencia, pero cuenta 2 días de calendario
11	01/03/2027 09:00	10/03/2027 09:00	Se acepta	10 días	Duración máxima exacta
12	01/03/2027 09:00	11/03/2027 09:00	Se rechaza	—	11 días: uno más del máximo
13	01/03/2027 20:00	11/03/2027 08:00	Se rechaza	—	11 días de calendario aunque pasen menos de 10 × 24 h. Falla si la duración se calcula en horas
14	01/03/2027 08:00	10/03/2027 22:00	Se acepta	10 días	Pasan 9 días y 14 h. Falla si se redondea hacia arriba y luego se suma 1 (daría 11)
15	25/03/2027 12:00	03/04/2027 12:00	Se acepta	10 días	Cambio de mes (marzo tiene 31 días)
16	26/03/2027 12:00	29/03/2027 12:00	Se acepta	4 días	Incluye el cambio de hora del 28/03 (el día dura 23 h). Falla si se divide entre 24 h
17	25/12/2027 10:00	03/01/2028 10:00	Se acepta	10 días	Cambio de año
18	25/02/2028 10:00	05/03/2028 10:00	Se acepta	10 días	Año bisiesto: hay que contar el 29/02
19	25/02/2028 10:00	06/03/2028 10:00	Se rechaza	—	11 días por el 29/02. Si se olvida el bisiesto, saldría 10 y se aceptaría por error
20	29/02/2027 10:00	03/03/2027 10:00	Se rechaza	—	Fecha inexistente: 2027 no es bisiesto
21	31/04/2027 10:00	02/05/2027 10:00	Se rechaza	—	Fecha inexistente: abril tiene 30 días
22	10/03/2027 25:00	12/03/2027 10:00	Se rechaza	—	Hora inexistente
23	10/03/2027 10:60	12/03/2027 10:00	Se rechaza	—	Minutos fuera de rango
24	"mañana" 10:00	12/03/2027 10:00	Se rechaza	—	El texto no es una fecha
25	(fecha vacía) 10:00	12/03/2027 10:00	Se rechaza	—	Falta la fecha de llegada
26	10/03/2027 (hora vacía)	12/03/2027 10:00	Se rechaza	—	Falta la hora de llegada
27	10/03/2027 10:00	(fecha vacía) 10:00	Se rechaza	—	Falta la fecha de salida
28	10/03/2027 10:00	12/03/2027 (hora vacía)	Se rechaza	—	Falta la hora de salida
29	10/03/2027 10:00	12/03/2027 " "	Se rechaza	—	Un campo con solo espacios cuenta como vacío
30	(todo vacío)	(todo vacío)	Se rechaza	—	Faltan los cuatro datos; deben salir todos los avisos
31	20/02/2027 10:00	05/03/2027 10:00	Se rechaza	—	Dos errores a la vez: llegada pasada y 14 días. Hay que comprobar que se muestran los dos motivos
32	15/06/2030 10:00	20/06/2030 10:00	Se acepta	6 días	Llegada muy lejana; no hay límite superior

Los errores frecuentes más importantes están en los casos 7–9, 13–14, 16 y 19. Son los fallos típicos al comparar fecha y hora por separado, al calcular la duración en horas en lugar de días de calendario y al tratar los bisiestos. Si la llegada tuviera que ser posterior a la hora actual y no solo a la fecha de hoy, el caso 2 dependería de a qué hora se haga la prueba.
```
