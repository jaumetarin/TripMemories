# Comprobaciones de navegador

`npm run test:browser -- --workers=2` ejecuta las regresiones de componentes y de la aplicación en Chromium (Edge en Windows), móvil y Firefox. Requiere `npx playwright install chromium firefox` (en Linux, añadir `--with-deps`). Las API se simulan para reproducir fallos de red, avisos, guardado, edición y navegación de forma determinista. Se impiden las llamadas externas.

`npm run test:integration` comprueba la aplicación contra Spring y PostgreSQL reales, sin interceptar las API. Requiere Java 25, Docker en ejecución y Maven Wrapper. Arranca un PostgreSQL desechable mediante Testcontainers y un servidor exclusivo en 18084; Vite usa 4175. Comprueba login, persistencia de sesión, consultas privadas, rechazo de escrituras sin CSRF y cierre de sesión en Chromium y Firefox. La cuenta de prueba existe únicamente en esa base temporal. Las claves de proveedores se vacían expresamente. No envía correos ni genera rutas con servicios externos. La configuración de desarrollo y sus datos no se utilizan.

El flujo de configuración y generación completo se cubre en la batería simulada; la integración real no acredita la disponibilidad ni las respuestas de los proveedores externos. La integración se ejecuta también en CI y los archivos de `src/test` del backend no se incluyen en la aplicación publicada.

`npm run build` verifica TypeScript y genera los fragmentos de producción; `npm run lint` comprueba el código. Las fotos y las TTF originales se conservan; `python scripts-compress-fonts.py` regenera las copias WOFF2 (requiere fonttools y brotli).

`npm run test:production` sirve el paquete ya compilado en 4176 y verifica fotos, fuentes, marca y pantallas en Chromium y Firefox. El build publica WebP/WOFF2 y conserva las fuentes y fotografías originales en public, sin copiarlas a dist cuando tienen una versión optimizada.
