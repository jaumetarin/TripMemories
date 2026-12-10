# Base visual de Rute

Referencia: `Diseño web de Rute.zip`, exportado de Figma Make. Esta fase incorpora
los fundamentos y controles comunes, sin importar pantallas, rutas, datos de
demostración ni imágenes del prototipo.

## Archivos

- `frontend/src/styles/tokens.css`: colores, fuentes, radios, espaciado y estados.
- `frontend/src/styles/fonts.css`: fuentes oficiales locales con `font-display: swap`.
- `frontend/src/styles/controls.css`: controles compartidos y clases reutilizables.
- `frontend/src/index.css`: tipografía y accesibilidad globales.

## Componentes para las siguientes pantallas

- Botón neutro: `boton`.
- Acción principal crema: `boton boton-primario`.
- Acción secundaria azul: `boton boton-secundario`.
- Acción destacada naranja: `boton boton-acento`.
- Campo de texto, select o textarea: `rute-campo`.
- Etiqueta, ayuda y error: `rute-etiqueta`, `rute-ayuda`, `rute-error`.
- Tarjeta crema con borde: `rute-tarjeta`.
- Etiqueta azul: `rute-etiqueta-pill`.

Usar etiquetas HTML asociadas a sus campos, `aria-describedby` para la ayuda y
el error, `aria-invalid` para los errores y `disabled` para los controles bloqueados.
No reutilizar `rute-campo` en checkboxes, radios, sliders ni selectores de archivo.

## Migración gradual

Los botones y la tipografía compartida se aplican ahora. Los campos y tarjetas
especializados se adaptarán al implementar cada pantalla; sus reglas actuales
pueden prevalecer hasta entonces. Las variables heredadas se mantienen como alias.

Los colores de marca se separan de los colores semánticos de error y éxito. El
texto y el foco usan tonos oscuros para mantener legibilidad sobre fondos claros.
Los controles nuevos tienen una altura mínima de 44 px y se respeta la preferencia
de movimiento reducido. Las licencias de las fuentes están en `frontend/public/fonts`.

Las fotos originales se incorporarán en las siguientes fases sin recortes.
