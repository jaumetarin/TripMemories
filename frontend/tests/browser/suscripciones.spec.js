import { expect, test } from '@playwright/test'
import { id } from './data.js'

const usuario = { id, nombre: 'Prueba', correo: 'prueba@example.test' }
const free = { plan: 'FREE', generacionesMes: 5, generacionesHora: 3, cuotaBytes: 524288000 }
const premium = { plan: 'PREMIUM', generacionesMes: 20, generacionesHora: 5, cuotaBytes: 2147483648 }
const sessionId = 'cs_test_compra'
const estado = {
  pagosHabilitados: true, planEfectivo: 'FREE', estado: 'INACTIVA', enPeriodoGracia: false,
  cancelaAlFinPeriodo: false, finPeriodoActual: null, graciaHasta: null, tienePortal: false,
}

test.beforeEach(async ({ page }) => {
  await page.route(/https?:\/\/(?!127\.0\.0\.1)/, ruta => ruta.abort())
  await page.route('**/api/**', ruta => ruta.fulfill({ status: 501, json: { mensaje: 'API sin configurar' } }))
  await page.route('**/api/auth/sesion', ruta => ruta.fulfill({ json: usuario }))
  await page.route('**/api/auth/csrf', ruta => ruta.fulfill({ json: { token: 'test-csrf', cabecera: 'X-CSRF-TOKEN' } }))
  await page.route('**/api/planes/oferta', ruta => ruta.fulfill({ json: [free, premium] }))
  await page.route('**/api/planes/actual', ruta => ruta.fulfill({ json: { ...free, demoHabilitada: true } }))
  await page.route('**/api/suscripciones/estado', ruta => ruta.fulfill({ json: estado }))
})

async function abrirMenuSiMovil(page) {
  const menu = page.getByRole('button', { name: 'Abrir menú', exact: true })
  if (await menu.isVisible()) await menu.click()
}

async function interceptarStripe(page, url, respuesta) {
  await page.route(url, ruta => ruta.fulfill({
    status: 302, headers: { Location: new URL(respuesta, page.url()).href },
  }))
}

test('Checkout envía CSRF y vuelve a Rute sin activar Premium por URL', async ({ page }) => {
  const checkoutUrl = 'https://checkout.stripe.com/c/pay/cs_test_compra'
  await interceptarStripe(page, checkoutUrl, `/?pago=resultado&session_id=${sessionId}`)
  await page.route('**/api/suscripciones/checkout', ruta => {
    expect(ruta.request().method()).toBe('POST')
    expect(ruta.request().headers()['x-csrf-token']).toBe('test-csrf')
    return ruta.fulfill({ json: { checkoutUrl, sessionId } })
  })
  await page.route(`**/api/suscripciones/checkout/${sessionId}`, ruta =>
    ruta.fulfill({ json: { sessionId, estado: 'PENDIENTE', planEfectivo: 'FREE', mensaje: 'Esperando confirmación.' } }))
  await page.goto('/')
  await page.locator('.rute-pie').getByRole('button', { name: 'Planes', exact: true }).click()
  await page.getByRole('button', { name: 'Contratar Premium' }).click()
  await expect(page.getByRole('status')).toContainText('Esperando confirmación.')
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { name: 'Premium activo' })).toHaveCount(0)
})

test('Planes y Mi perfil abren el portal con el cliente de la sesión', async ({ page }) => {
  const portalUrl = 'https://billing.stripe.com/p/session/prueba'
  let visitas = 0
  await interceptarStripe(page, portalUrl, '/?pago=portal')
  await page.route('**/api/suscripciones/estado', ruta => ruta.fulfill({ json: { ...estado, tienePortal: true } }))
  await page.route('**/api/suscripciones/portal', ruta => {
    expect(ruta.request().method()).toBe('POST')
    expect(ruta.request().headers()['x-csrf-token']).toBe('test-csrf')
    visitas++
    return ruta.fulfill({ json: { portalUrl } })
  })
  await page.goto('/')
  await abrirMenuSiMovil(page)
  await page.getByRole('button', { name: 'Mi cuenta' }).click()
  await page.getByRole('button', { name: 'Mi perfil' }).click()
  await page.getByRole('button', { name: 'Gestionar suscripción' }).click()
  await expect(page.getByRole('heading', { name: 'Un espacio para cada viaje.' })).toBeVisible()
  await expect(page).toHaveURL('/')
  await page.getByRole('button', { name: 'Gestionar suscripción' }).click()
  await expect.poll(() => visitas).toBe(2)
})

test('la gracia conserva Premium y ofrece acceso directo al portal', async ({ page }) => {
  const portalUrl = 'https://billing.stripe.com/p/session/gracia'
  await interceptarStripe(page, portalUrl, '/?pago=portal')
  await page.route('**/api/planes/actual', ruta => ruta.fulfill({ json: { ...premium, demoHabilitada: false } }))
  await page.route('**/api/suscripciones/estado', ruta => ruta.fulfill({
    json: { ...estado, planEfectivo: 'PREMIUM', estado: 'PERIODO_GRACIA', enPeriodoGracia: true, tienePortal: true },
  }))
  await page.route('**/api/suscripciones/portal', ruta => ruta.fulfill({ json: { portalUrl } }))
  await page.goto('/')
  const aviso = page.getByRole('status').filter({ hasText: /período de gracia/ })
  await aviso.getByRole('button', { name: 'Gestionar suscripción' }).click()
  await expect(page.getByRole('article', { name: 'Premium' })).toContainText('Este es tu plan')
})

test('Free avisa al superar la cuota y permite abrir fotos guardadas', async ({ page }) => {
  const fotoId = '44444444-4444-4444-8444-444444444444'
  const album = {
    id, viajeId: id, titulo: 'Valencia', viajeTitulo: 'Viaje de prueba', destino: 'Valencia',
    fechaInicio: null, fechaFin: null, fotos: 1, portadaId: fotoId, viajeEliminado: false, eliminando: false,
  }
  const foto = {
    id: fotoId, nombre: 'Valencia.png', mime: 'image/png', bytesOriginal: free.cuotaBytes, bytesMiniatura: 4,
    ancho: 16, alto: 16, estado: 'DISPONIBLE', subidaEn: '2026-12-01T10:00:00Z',
  }
  await page.route('**/api/albumes', ruta => ruta.fulfill({ json: [album] }))
  await page.route(`**/api/albumes/${id}`, ruta => ruta.fulfill({
    json: { album, fotos: [foto], bytesUsados: free.cuotaBytes + 4,
      limites: { formatos: ['image/png'], maxArchivoBytes: 5000000, maxFotosAlbum: 100, cuotaBytes: free.cuotaBytes, maxPixeles: 10000000 } },
  }))
  await page.route(`**/api/fotos/${fotoId}/**`, ruta => ruta.fulfill({ path: 'public/brand/bird.png', contentType: 'image/png' }))
  await page.goto('/')
  await abrirMenuSiMovil(page)
  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('button', { name: 'Mis recuerdos' }).click()
  await page.getByRole('button', { name: 'Abrir álbum de Viaje de prueba' }).click()
  await expect(page.getByRole('status').filter({ hasText: /Tus fotos guardadas siguen disponibles/ })).toBeVisible()
  await page.getByRole('button', { name: 'Abrir foto Valencia.png' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('el retorno pide login y conserva la sesión de pago hasta su confirmación', async ({ page }) => {
  let conectado = false, confirmado = false, consultas = 0
  await page.route('**/api/auth/sesion', ruta => ruta.fulfill(conectado ? { json: usuario } : { status: 401 }))
  await page.route('**/api/auth/login', ruta => {
    conectado = true
    return ruta.fulfill({ json: usuario })
  })
  await page.route(`**/api/suscripciones/checkout/${sessionId}`, ruta => {
    expect(conectado).toBe(true)
    consultas++
    return ruta.fulfill({ json: { sessionId, estado: confirmado ? 'ACTIVO' : 'PENDIENTE',
      planEfectivo: confirmado ? 'PREMIUM' : 'FREE', mensaje: confirmado ? 'Tu plan Premium está activo.' : 'Esperando confirmación.' } })
  })
  await page.goto(`/?pago=resultado&session_id=${sessionId}`)
  await expect(page.getByRole('heading', { name: 'Qué bien verte de nuevo.' })).toBeVisible()
  await expect(page).toHaveURL('/')
  expect(consultas).toBe(0)
  await page.getByLabel('Correo electrónico', { exact: true }).fill(usuario.correo)
  await page.getByLabel('Contraseña', { exact: true }).fill('Prueba123!')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Esperando confirmación.')
  const pendientes = consultas
  confirmado = true
  await expect(page.getByRole('heading', { name: 'Premium activo' })).toBeVisible()
  expect(consultas).toBeGreaterThan(pendientes)
})

test('muestra el fallo con alerta y la cancelación sin consultar una sesión', async ({ page }) => {
  let consultas = 0
  await page.route(`**/api/suscripciones/checkout/${sessionId}`, ruta => {
    consultas++
    return ruta.fulfill({ json: { sessionId, estado: 'FALLIDO', planEfectivo: 'FREE', mensaje: 'Pago rechazado.' } })
  })
  await page.goto(`/?pago=resultado&session_id=${sessionId}`)
  await expect(page.getByRole('alert')).toContainText('Pago rechazado.')
  const antes = consultas
  await page.goto('/?pago=cancelado')
  await expect(page.getByRole('heading', { name: 'Pago cancelado' })).toBeVisible()
  expect(consultas).toBe(antes)
})

test('al agotarse el sondeo se puede comprobar el pago de nuevo', async ({ page }) => {
  await page.addInitScript(() => {
    const timeout = AbortSignal.timeout.bind(AbortSignal)
    AbortSignal.timeout = ms => timeout(ms === 20000 ? 900 : ms)
  })
  let confirmado = false
  await page.route(`**/api/suscripciones/checkout/${sessionId}`, ruta =>
    ruta.fulfill({ json: { sessionId, estado: confirmado ? 'ACTIVO' : 'PENDIENTE',
      planEfectivo: confirmado ? 'PREMIUM' : 'FREE', mensaje: confirmado ? 'Premium confirmado.' : 'Esperando confirmación.' } }))
  await page.goto(`/?pago=resultado&session_id=${sessionId}`)
  await expect(page.getByRole('status')).toContainText('El pago sigue pendiente de confirmación.')
  confirmado = true
  await page.getByRole('button', { name: 'Comprobar de nuevo' }).click()
  await expect(page.getByRole('heading', { name: 'Premium activo' })).toBeVisible()
})

test('al confirmarse ACTIVO actualiza suscripción en Mi perfil y muestra cancelación programada sin fugar sesión al salir', async ({ page }) => {
  let activo = false
  let conectado = true
  const usuarioB = { id: '55555555-5555-4555-8555-555555555555', nombre: 'Otra cuenta', correo: 'otra@example.test' }
  let actual = usuario
  let consultasCheckout = 0
  await page.route('**/api/auth/sesion', ruta => ruta.fulfill(conectado ? { json: actual } : { status: 401 }))
  await page.route('**/api/auth/logout', ruta => {
    conectado = false
    return ruta.fulfill({ json: { codigo: 'SESION_CERRADA', mensaje: 'Has cerrado sesión.' } })
  })
  await page.route('**/api/auth/login', ruta => {
    conectado = true
    actual = usuarioB
    return ruta.fulfill({ json: usuarioB })
  })
  await page.route('**/api/suscripciones/estado', ruta => ruta.fulfill({
    json: activo && actual.id === usuario.id
      ? {
        ...estado, planEfectivo: 'PREMIUM', estado: 'ACTIVA', tienePortal: true,
        cancelaAlFinPeriodo: true, finPeriodoActual: '2027-01-15T12:00:00Z',
      }
      : estado,
  }))
  await page.route(`**/api/suscripciones/checkout/${sessionId}`, ruta => {
    consultasCheckout++
    activo = true
    return ruta.fulfill({ json: { sessionId, estado: 'ACTIVO', planEfectivo: 'PREMIUM', mensaje: 'Tu plan Premium está activo.' } })
  })

  await page.goto(`/?pago=resultado&session_id=${sessionId}`)
  await expect(page.getByRole('heading', { name: 'Premium activo' })).toBeVisible()
  await abrirMenuSiMovil(page)
  await page.getByRole('button', { name: 'Mi cuenta' }).click()
  await page.getByRole('button', { name: 'Mi perfil' }).click()
  await expect(page.getByRole('button', { name: 'Gestionar suscripción' })).toBeVisible()
  await expect(page.getByRole('status')).toContainText(/Tu plan Premium termina el 15\/1\/2027\./)

  const antesDeSalir = consultasCheckout
  await abrirMenuSiMovil(page)
  await page.getByRole('button', { name: 'Mi cuenta' }).click()
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page.getByText('Has cerrado sesión.', { exact: true })).toBeVisible()
  await abrirMenuSiMovil(page)
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await page.getByLabel('Correo electrónico', { exact: true }).fill(usuarioB.correo)
  await page.getByLabel('Contraseña', { exact: true }).fill('Prueba123!')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Mi perfil' })).toBeVisible()
  expect(consultasCheckout).toBe(antesDeSalir)
})
