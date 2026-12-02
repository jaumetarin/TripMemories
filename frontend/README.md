# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## Comprobaciones del navegador

`npm run test:browser` arranca un servidor de prueba en el puerto 4174 y ejecuta los casos en escritorio y en una ventana móvil de 390 px. En Windows usa Edge instalado; en otros sistemas, instala Chromium con `npx playwright install --with-deps chromium`.

Los casos cubren los recorridos de configuración nueva y existente, generación y guardado (incluidos reintentos tras error), registro (validación y respuesta del servidor), login, filtros y prioridades, altura y ausencia de desplazamiento vertical sobrante del carrusel, portadas adaptadas de álbumes, guardado de un resultado, apertura, cambio de título, edición de actividades y navegación desde inicio. Montan los componentes reales con respuestas de API controladas: no envían correos, no consumen generaciones y no modifican cuentas ni viajes reales. No sustituyen las pruebas de integración del servidor o una prueba completa con proveedores externos. La configuración de GitHub ejecuta lint, compilación y estos casos al actualizar una PR.

Para ver fallos: `npx playwright show-trace test-results/<caso>/trace.zip`. Los resultados no se incluyen en Git.

## Fotografías

Los PNG de `public/images/home` y `public/images/revision` siguen siendo los originales. `FotoLocal` sirve copias WebP con `srcset` de 640, 1280 y 1920 px, manteniendo proporciones y sin recortar el archivo. El navegador elige el tamaño según el espacio y la densidad de pantalla; el encuadre visual sigue controlado por CSS.

Para regenerarlas, instala Pillow y ejecuta `python scripts-optimize-images.py` desde `frontend`. Las copias se incluyen en Git para que compilar la web no requiera Python. Las cuatro imágenes de inicio suman aproximadamente 1,6 MB en la variante de 1280 px frente a los 21,9 MB originales.

## Configuración de mapas

Los mapas de destino, selección de lugares e itinerario comparten `src/configuracionMapa.ts`. `VITE_MAP_TILES_URL` permite definir la plantilla de teselas (`{z}`, `{x}`, `{y}`); `VITE_MAP_ATTRIBUTION` permite indicar la atribución del proveedor. Sin esas variables se usa OpenStreetMap. Vite aplica estas variables al arrancar o compilar: reinicia el servidor de desarrollo o recompila después de cambiarlas.

La batería de navegador arranca su propio servidor en el puerto 4174 con un proveedor local de prueba y comprueba los tres mapas. Ese puerto debe estar libre. Las imágenes de las teselas de prueba se sirven mediante las respuestas controladas de Playwright.
