# UT50 y UT51: móvil y navegación por teclado

Las dos UT completan los componentes existentes; no cambian la generación, las cuotas ni la política de pagos.

## Ajustes realizados

- A 480 px o menos, fechas y horarios pasan a una columna para mostrar el campo completo.
- En pantallas táctiles, se amplían a 44 px los controles del carrusel, filtros, prioridades, enlaces al mapa y cierre de avisos.
- Los campos móviles mantienen al menos 16 px de texto, sin desactivar el zoom del usuario.
- Los autocompletados desplazan la sugerencia activa a la zona visible al usar flechas.
- El carrusel muestra la tarjeta que recibe foco y admite flechas izquierda/derecha e Inicio/Fin al enfocar su contenedor. Los controles internos conservan sus propias teclas.

## Criterios de aceptación

| Recorrido | UT50: móvil | UT51: teclado |
| --- | --- | --- |
| Portada, cuenta y perfil | Menús, formularios y acciones sin solaparse | Menú, acceso y salida con foco visible |
| Configuración | Destino, fechas, alojamiento y preferencias utilizables en pantalla estrecha | Completar formularios y seleccionar sugerencias sin ratón |
| Lugares e itinerario | Lista/mapa, detalles, días y acciones accesibles | Alternativa textual al mapa, selección y detalle alcanzables |
| Viajes y edición | Guardar, abrir y editar sin controles ocultos | Acciones de edición y confirmaciones alcanzables |
| Recuerdos | Formularios, subida, visor y asociaciones utilizables | Selector de archivos, visor y diálogos sin trampas de foco |
| Suscripción | Oferta, portal y resultado de contratación legibles | Acceso al checkout y continuación tras el retorno |

No se debe ocultar el desbordamiento de toda la página para aparentar adaptación. Un mapa, una tira de días o un carrusel pueden tener desplazamiento propio, siempre que sus controles sean utilizables y el documento no se ensanche.

## Comprobación reproducible

Desde `frontend`:

```powershell
npm run lint
npm run build
npx playwright test movil-ut50.spec.js teclado-ut51.spec.js --workers=2
npm run test:browser -- --workers=2
```

La configuración de Playwright incluye escritorio Edge/Chromium, Firefox y móvil emulado. Las pruebas nuevas incluyen anchos estrechos; las API se simulan y las llamadas a proveedores externos se bloquean. No se crean cuentas reales, no se envían correos ni se realizan cobros. Las pruebas generales siguen comprobando generación, guardado, edición, recuerdos y suscripciones.

## Comprobación manual de aceptación

Registrar fecha, dispositivo, sistema operativo, navegador y versión al ejecutar cada recorrido.

1. En un teléfono físico, abrir la aplicación, entrar y completar destino, fechas, alojamiento y preferencias.
2. Generar un viaje, alternar lista/mapa, abrir detalles y cambiar de día. Guardar, reabrir y editar el viaje.
3. Crear o abrir un álbum, subir una imagen desde el selector del dispositivo y visualizarla. Comprobar el visor en vertical y horizontal.
4. Consultar Planes y gestionar una suscripción de prueba. Verificar los controles de Stripe, regresar a Rute y comprobar el resultado.
5. En escritorio, repetir sin ratón utilizando Tab, Mayús+Tab, Enter, Espacio y Escape. El foco debe verse y los diálogos deben devolverlo al control que los abrió, cuando siga existiendo.
6. Revisar sugerencias con flechas y Enter, los campos de fecha, confirmaciones, selector de fotos y el acceso textual a actividades del mapa.
7. Con zoom de navegador al 200 %, comprobar que las acciones esenciales siguen visibles y alcanzables.

## Alcance de las evidencias automáticas

La emulación no acredita Safari/iOS, el teclado virtual, un teléfono físico ni la accesibilidad de las páginas alojadas por Stripe. La aceptación con esos dispositivos y el checkout externo se registra por separado cuando se disponga del entorno de demostración. La publicación y la comprobación completa de proveedores corresponden a UT52.

## Resultado de la comprobación (16/12/2026)

- Compilación de producción correcta y lint sin errores; se mantienen los avisos previos de efectos en componentes de versiones/variantes.
- 11 pruebas nuevas, ejecutadas en los tres perfiles de navegador: 33 comprobaciones de móvil y teclado aprobadas.
- Batería general: 183 casos ejecutados. La primera pasada tuvo 178 aprobados y 5 fallos. Se ajustó el enfoque del carrusel en Firefox y se corrigieron pruebas de suscripción que no abrían el menú móvil.
- Repetición centrada en los cambios: 19 de 20 aprobados; el caso restante necesitaba esperar la confirmación de cierre de sesión antes de abrir el menú. Tras corregir esa sincronización, la comprobación individual también pasó. Todos los casos inicialmente fallidos quedaron comprobados correctamente, sin repetir la batería completa.
- Inspección visual del formulario de destino y fechas a 320 px.
- No se ha realizado la aceptación manual en teléfono físico, Safari/iOS, zoom real al 200 % ni checkout externo real.
