import { test, expect } from '@playwright/test'
import { id, summary, trip } from './data.js'

const version = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const version2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const token = 'a'.repeat(43)
const enlace = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', versionId: version, version: 1,
  creadoEn: '2026-12-02T12:00:00Z', caducaEn: '2027-01-01T12:00:00Z', revocadoEn: null, activo: true, ruta: '#compartir=' + token }
const bloque = (nombre, hora = '10', tipo = 'VISITA') => ({ tipo, inicio: `2027-02-01T${hora}:00`, fin: `2027-02-01T${hora}:45`,
  lugar: { nombre, direccion: 'Dirección pública', latitud: 39.47, longitud: -.37 }, pendienteConfirmacion: true })
const publico = { destino: 'Valencia', version: 1, dias: [
  { fecha: '2027-02-01', bloques: [bloque('Museo público'), bloque('Restaurante público', '13', 'COMIDA')] },
  { fecha: '2027-02-02', bloques: [{ ...bloque('Jardín público'), inicio: '2027-02-02T11:00', fin: '2027-02-02T12:00' }] },
] }

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T12:00:00Z'))
  await page.route(/https?:\/\/(?!127\.0\.0\.1)/, route => route.abort())
  await page.route('**/api/**', route => route.fulfill({ status: 501, json: { mensaje: 'API sin configurar' } }))
  await page.route('**/test-tiles/**', route => route.fulfill({ path: 'public/brand/bird.png', contentType: 'image/png' }))
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { token: 'test-csrf', cabecera: 'X-CSRF-TOKEN' } }))
})

test('propietario: elige versión, evita doble creación y confirma revocación sin éxito falso', async ({ page }) => {
  let creaciones = 0, revocaciones = 0, enlaces = []
  await page.route('**/api/viajes', route => route.fulfill({ json: [summary] }))
  await page.route(`**/api/viajes/${id}`, route => route.fulfill({ json: trip }))
  await page.route(`**/api/viajes/${id}/versiones`, route => route.fulfill({ json: [
    { id: version2, version: 2, actual: true }, { id: version, version: 1, actual: false },
  ] }))
  await page.route(`**/api/viajes/${id}/enlaces`, async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: enlaces })
    expect(route.request().postDataJSON()).toEqual({ versionId: version })
    creaciones++; await new Promise(resolve => setTimeout(resolve, 200)); enlaces = [enlace]
    return route.fulfill({ json: enlace })
  })
  await page.route(`**/api/viajes/${id}/enlaces/${enlace.id}`, route => {
    revocaciones++
    if (revocaciones === 1) return route.fulfill({ status: 202, json: {} })
    enlaces = [{ ...enlace, activo: false, ruta: null, revocadoEn: '2026-12-02T12:01:00Z' }]
    return route.fulfill({ status: 204 })
  })
  await page.goto('/tests/browser/harness.html?screen=viajes')
  await page.getByRole('button', { name: /^Abrir itinerario:/ }).click()
  await page.getByRole('button', { name: 'Compartir itinerario', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Compartir itinerario' })).toBeFocused()
  await page.getByLabel('Versión que quieres compartir').selectOption(version)
  await page.getByRole('button', { name: 'Crear o consultar enlace', exact: true }).evaluate(boton => { boton.click(); boton.click() })
  await expect(page.getByLabel('Dirección para compartir la versión 1')).toHaveValue(new RegExp('#compartir=' + token))
  expect(creaciones).toBe(1)
  await page.getByRole('button', { name: 'Revocar enlace', exact: true }).click()
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  expect(revocaciones).toBe(0)
  await page.getByRole('button', { name: 'Revocar enlace', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Revocar enlace', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('No se ha podido confirmar')
  await expect(page.getByLabel('Dirección para compartir la versión 1')).toBeVisible()
  await page.getByRole('button', { name: 'Revocar enlace', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Revocar enlace', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Enlace revocado')
  await expect(page.getByLabel('Dirección para compartir la versión 1')).toHaveCount(0)
  await page.getByRole('button', { name: 'Volver al viaje', exact: false }).click()
  await expect(page.getByRole('button', { name: 'Compartir itinerario', exact: true })).toBeFocused()
})

test('destinatario: consulta sin cuenta, días y mapa sincronizados, revocación al recargar y en otra ventana', async ({ page, context }, testInfo) => {
  let revocado = false, peticionesPrivadas = 0
  const errores = []
  page.on('pageerror', error => errores.push(error.message))
  page.on('request', request => { if (request.url().includes('/api/') && !request.url().includes('/api/compartidos/')) peticionesPrivadas++ })
  const responder = route => route.fulfill(revocado ? { status: 404, json: { mensaje: 'No disponible' } } : { json: publico })
  await page.route('**/api/compartidos/*', responder)
  await page.goto('/tests/browser/harness.html?screen=app#compartir=' + token)
  await expect(page.getByRole('heading', { name: 'Valencia · Versión 1', exact: true })).toBeVisible()
  await expect(page.locator('.leaflet-container')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Editar actividades' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Ver álbum y añadir fotos' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Ver en el mapa', exact: true }).first().click()
  await expect(page.locator('.compartido-seleccionado')).toContainText('Museo público')
  await page.getByRole('button', { name: 'Día 2', exact: false }).click()
  await expect(page.getByRole('heading', { name: 'Jardín público', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Museo público', exact: true })).toHaveCount(0)
  await expect(page.locator('.leaflet-overlay-pane path')).toHaveCount(1)
  expect(peticionesPrivadas).toBe(0)
  await page.screenshot({ path: testInfo.outputPath('consulta-publica.png'), fullPage: true })
  revocado = true
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('Este enlace no está disponible')
  await expect(page.getByRole('heading', { name: 'Jardín público', exact: true })).toHaveCount(0)
  await expect(page.locator('.leaflet-container')).toHaveCount(0)
  expect(errores).toEqual([])
  const otra = await context.newPage()
  await otra.route('**/api/compartidos/*', responder)
  await otra.goto('/tests/browser/harness.html?screen=app#compartir=' + token)
  await expect(otra.getByRole('alert')).toContainText('Este enlace no está disponible')
  await otra.close()
})

test('consulta fallida o caducada retira el contenido anterior y permite reintentar', async ({ page }) => {
  let estado = 200
  await page.route('**/api/compartidos/*', route => route.fulfill(estado === 200 ? { json: publico } : { status: estado, json: {} }))
  await page.goto('/tests/browser/harness.html?screen=app#compartir=' + token)
  await expect(page.getByRole('heading', { name: 'Museo público', exact: true })).toBeVisible()
  estado = 503
  await page.getByRole('button', { name: 'Actualizar consulta', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('No se ha podido cargar')
  await expect(page.getByRole('heading', { name: 'Museo público', exact: true })).toHaveCount(0)
  estado = 404
  await page.getByRole('button', { name: 'Actualizar consulta', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Este enlace no está disponible')
})

test('permite revocar con el reloj adelantado aunque falle el historial de versiones', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2028-01-01T00:00:00Z'))
  await page.route('**/api/viajes', route => route.fulfill({ json: [summary] }))
  await page.route(`**/api/viajes/${id}`, route => route.fulfill({ json: trip }))
  await page.route(`**/api/viajes/${id}/versiones`, route => route.fulfill({ status: 503, json: {} }))
  let revocado = false
  await page.route(`**/api/viajes/${id}/enlaces`, route => route.fulfill({ json: [{ ...enlace, activo: !revocado, ruta: revocado ? null : enlace.ruta, revocadoEn: revocado ? enlace.creadoEn : null }] }))
  await page.route(`**/api/viajes/${id}/enlaces/${enlace.id}`, route => { revocado = true; return route.fulfill({ status: 204 }) })
  await page.goto('/tests/browser/harness.html?screen=viajes')
  await page.getByRole('button', { name: /^Abrir itinerario:/ }).click()
  await page.getByRole('button', { name: 'Compartir itinerario', exact: true }).click()
  await page.getByRole('button', { name: 'Revocar enlace' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Revocar enlace' }).click()
  await expect(page.getByRole('status')).toContainText('Enlace revocado')
})
