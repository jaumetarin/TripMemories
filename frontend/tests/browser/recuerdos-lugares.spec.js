import { test, expect } from '@playwright/test'

const id = '11111111-1111-4111-8111-111111111111'
const segundo = '22222222-2222-4222-8222-222222222222'
const terceraFoto = '44444444-4444-4444-8444-444444444444'
const foto = { id: '33333333-3333-4333-8333-333333333333', nombre: 'foto.png', mime: 'image/png',
  bytesOriginal: 100, bytesMiniatura: 50, ancho: 10, alto: 10, estado: 'DISPONIBLE', subidaEn: '2026-01-01T10:00:00Z' }
const album = { id, viajeId: id, titulo: 'Álbum Valencia', viajeTitulo: 'Vacaciones en Valencia', destino: 'Valencia',
  fechaInicio: null, fechaFin: null, fotos: 1, portadaId: null, viajeEliminado: false, eliminando: false }

test('busca viajes y consulta recuerdos agrupados con acceso al álbum de origen', async ({ page }) => {
  await page.route(/https?:\/\/(?!127\.0\.0\.1)/, route => route.abort())
  await page.route('**/api/**', route => route.fulfill({ status: 501, json: {} }))
  await page.route('**/api/albumes', route => route.fulfill({ json: [album, { ...album, id: segundo, viajeId: segundo, viajeTitulo: 'Escapada a Roma', destino: 'Roma' }] }))
  await page.route('**/api/albumes/' + id, route => route.fulfill({ json: { album, fotos: [foto], bytesUsados: 150,
    limites: { formatos: ['image/png'], maxArchivoBytes: 1000000, maxFotosAlbum: 100, cuotaBytes: 10000000, maxPixeles: 1000000 } } }))
  await page.route('**/api/fotos/*/miniatura*', route => route.fulfill({ path: 'public/brand/bird.png', contentType: 'image/png' }))
  await page.route('**/api/fotos/*/contenido', route => route.fulfill({ path: 'public/brand/bird.png', contentType: 'image/png' }))
  await page.route('**/api/recuerdos/lugares/catalogo?*', route => route.fulfill({ json: [] }))
  await page.route('**/api/recuerdos/lugares?*', route => route.fulfill({ json: [
    { lugarId: 'museo', nombre: 'Museo común', direccion: 'Calle 1', albumId: id, viajeTitulo: album.viajeTitulo, foto },
    { lugarId: 'museo', nombre: 'Museo común', direccion: 'Calle 1', albumId: segundo, viajeTitulo: 'Escapada a Roma', foto: { ...foto, id: segundo } },
    { lugarId: 'plaza', nombre: 'Plaza Mayor', direccion: 'Calle 2', albumId: id, viajeTitulo: 'Escapada de verano '.repeat(5), foto: { ...foto, id: terceraFoto } },
  ].filter(r => (r.nombre+' '+r.direccion).toLowerCase().includes(new URL(route.request().url()).searchParams.get('texto').toLowerCase())) }))
  await page.goto('/tests/browser/harness.html?screen=recuerdos')
  await page.getByLabel('Buscar recuerdos por viaje').fill('ROMA')
  await expect(page.getByRole('button', { name: 'Abrir álbum de Escapada a Roma', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Abrir álbum de Vacaciones en Valencia', exact: true })).toHaveCount(0)
  await page.getByLabel('Buscar recuerdos por viaje').fill('sin coincidencia')
  await expect(page.getByRole('heading', { name: 'No hay viajes que coincidan.' })).toBeVisible()
  await page.getByRole('button', { name: 'Mostrar todos los viajes' }).click()
  await page.getByRole('button', { name: 'Ver recuerdos por lugar' }).click()
  await expect(page.getByRole('heading', { name: 'Museo común' })).toHaveCount(1)
  const botonesAlbum = page.getByRole('button', { name: 'Abrir álbum de origen' })
  await expect(botonesAlbum).toHaveCount(3)
  await expect.poll(() => page.locator('.recuerdos-galeria img').first().evaluate(img => img.naturalWidth)).toBeGreaterThan(0)
  const siguienteLugar = await page.getByRole('heading', { name: 'Plaza Mayor' }).boundingBox()
  for (const tarjeta of await page.locator('.recuerdos-galeria > li').all()) {
    const caja = await tarjeta.boundingBox()
    const botonAlbum = await tarjeta.getByRole('button', { name: 'Abrir álbum de origen' }).boundingBox()
    expect(caja.y + caja.height).toBeGreaterThanOrEqual(botonAlbum.y + botonAlbum.height)
    if (caja.y < siguienteLugar.y) expect(botonAlbum.y + botonAlbum.height).toBeLessThan(siguienteLugar.y)
  }
  await page.getByLabel('Buscar lugar').fill('inexistente')
  await expect(page.getByText('No hay lugares que coincidan con la búsqueda.')).toBeVisible()
  await page.getByLabel('Buscar lugar').fill('')
  await page.getByRole('button', { name: 'Abrir álbum de origen' }).first().click()
  await expect(page.getByRole('heading', { name: 'Álbum Valencia', exact: true })).toBeVisible()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click()
  await page.getByRole('button', { name: 'Volver al lugar', exact: false }).click()
  await expect(page.getByRole('button', { name: 'Abrir foto foto.png de Vacaciones en Valencia', exact: true })).toBeFocused()
})


async function prepararAlbum(page) {
  await page.route(/https?:\/\/(?!127\.0\.0\.1)/, route => route.abort())
  await page.route('**/api/**', route => route.fulfill({ status: 501, json: {} }))
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { token: 'csrf', cabecera: 'X-CSRF-TOKEN' } }))
  await page.route('**/api/albumes', route => route.fulfill({ json: [album] }))
  await page.route('**/api/albumes/'+id, route => route.fulfill({ json: { album, fotos: [{ ...foto, revisionLugar: 0 }], bytesUsados: 150,
    limites: { formatos: ['image/png'], maxArchivoBytes: 1000000, maxFotosAlbum: 100, cuotaBytes: 10000000, maxPixeles: 1000000 } } }))
  await page.route('**/api/fotos/*/miniatura', route => route.fulfill({ path: 'public/brand/bird.png', contentType: 'image/png' }))
  await page.route('**/api/fotos/*/contenido', route => route.fulfill({ path: 'public/brand/bird.png', contentType: 'image/png' }))
  await page.route('**/api/recuerdos/lugares/catalogo?*', route => route.fulfill({ json: [] }))
  await page.goto('/tests/browser/harness.html?screen=recuerdos')
}

test('crear viaje externo recupera una respuesta perdida con la misma clave', async ({ page }) => {
  await prepararAlbum(page)
  const claves = []
  await page.route('**/api/albumes/externos', async route => {
    claves.push(route.request().headers()['idempotency-key'])
    if (claves.length === 1) return route.abort('failed')
    return route.fulfill({ status: 201, json: { ...album, viajeTitulo: 'Viaje externo', destino: 'Valencia' } })
  })
  await page.getByRole('button', { name: 'Registrar viaje externo', exact: true }).click()
  await page.getByLabel('Título', { exact: true }).fill('Viaje externo')
  await page.getByLabel('Destino', { exact: true }).fill('Valencia')
  await page.getByLabel('Fecha de inicio').fill('2025-01-01')
  await page.getByLabel('Fecha de fin').fill('2025-02-01')
  await page.getByRole('button', { name: 'Crear viaje y álbum' }).click()
  await expect(page.getByRole('alert')).toContainText('reintentas')
  await page.getByRole('button', { name: 'Crear viaje y álbum' }).click()
  await expect(page.getByRole('heading', { name: 'Álbum Valencia' })).toBeVisible()
  expect(claves).toHaveLength(2)
  expect(claves[0]).toBeTruthy()
  expect(claves[0]).toBe(claves[1])
})

test('guardar y quitar lugar bloquea la navegación y comprueba la revisión', async ({ page }) => {
  await prepararAlbum(page)
  let revision = 0
  await page.route('**/api/fotos/'+foto.id+'/lugar', async route => {
    expect(route.request().headers()['x-revision-lugar']).toBe(String(revision))
    const quitar = route.request().method() === 'DELETE'
    await new Promise(resolve => setTimeout(resolve,300))
    revision++
    await route.fulfill({ json: { ...foto, revisionLugar: revision, lugar: quitar ? null : { nombre: 'Museo', direccion: 'Calle 1', id: 'museo' } } })
  })
  await page.getByRole('button', { name: 'Abrir álbum de Vacaciones en Valencia' }).click()
  await page.getByRole('button', { name: 'Abrir foto foto.png' }).click()
  await page.getByLabel('Nombre del lugar').fill('Museo')
  await page.getByLabel('Dirección completa').fill('Calle 1')
  await page.getByRole('button', { name: 'Guardar lugar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Cerrar', exact: true })).toBeDisabled()
  await expect(page.getByText('Lugar guardado.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Quitar lugar', exact: true }).click()
  await expect(page.getByText('Lugar retirado.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Quitar lugar', exact: true })).toHaveCount(0)
})

test('respuesta de lugar incorrecta no muestra éxito y reconcilia el estado', async ({ page }) => {
  await prepararAlbum(page)
  await page.route('**/api/fotos/'+foto.id+'/lugar', route => route.fulfill({ json: { ...foto, id: segundo, revisionLugar: 1 } }))
  await page.route('**/api/fotos/'+foto.id, route => route.fulfill({ json: { ...foto, revisionLugar: 0, lugar: null } }))
  await page.getByRole('button', { name: 'Abrir álbum de Vacaciones en Valencia' }).click()
  await page.getByRole('button', { name: 'Abrir foto foto.png' }).click()
  await page.getByLabel('Nombre del lugar').fill('Museo')
  await page.getByLabel('Dirección completa').fill('Calle 1')
  await page.getByRole('button', { name: 'Guardar lugar', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('No se ha podido confirmar')
  await expect(page.getByText('Lugar guardado.', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Nombre del lugar')).toHaveValue('Museo')
  await expect(page.getByLabel('Dirección completa')).toHaveValue('Calle 1')
  await page.getByRole('button', { name: 'Cargar lugar guardado', exact: true }).click()
  await expect(page.getByLabel('Nombre del lugar')).toHaveValue('')
})

test('viaje externo sin álbum mantiene la opción de eliminación', async ({ page }) => {
  await prepararAlbum(page)
  await page.route('**/api/viajes', route => route.fulfill({ json: [{ id, titulo: 'Externo sin álbum', destino: 'Roma',
    fechaInicio: null, fechaFin: null, actualizadoEn: '2026-01-01T10:00:00Z', revision: 1, externo: true }] }))
  await page.goto('/tests/browser/harness.html?screen=viajes')
  await expect(page.getByRole('heading', { name: 'Externo sin álbum' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Abrir itinerario:', exact: false })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Eliminar viaje: Externo sin álbum' })).toBeVisible()
})


test('paginación y miniaturas fallidas permiten reintentar sin perder el contexto', async ({ page }) => {
  await prepararAlbum(page)
  let fallarImagen = true
  const paginas = []
  await page.route('**/api/fotos/*/miniatura*', route => fallarImagen
    ? route.fulfill({ status: 503 }) : route.fulfill({ path: 'public/brand/bird.png', contentType: 'image/png' }))
  await page.route('**/api/recuerdos/lugares?*', route => {
    const pagina = new URL(route.request().url()).searchParams.has('despues') ? 1 : 0
    paginas.push(pagina)
    const total = pagina === 0 ? 40 : 1
    return route.fulfill({ json: Array.from({ length: total }, (_,i) => ({
      lugarId: 'museo', nombre: 'Museo de prueba', direccion: 'Calle 1', albumId: id, viajeTitulo: album.viajeTitulo,
      foto: { ...foto, id: String(pagina*40+i+1).padStart(8,'0')+'-3333-4333-8333-333333333333' },
    })) })
  })
  await page.getByRole('button', { name: 'Ver recuerdos por lugar' }).click()
  await expect(page.getByText('No se pudo cargar la miniatura.', { exact: false }).first()).toBeVisible()
  expect(paginas).toEqual([0])
  await page.getByRole('button', { name: 'Cargar más fotos' }).click()
  await expect(page.getByRole('button', { name: 'Abrir álbum de origen' })).toHaveCount(41)
  expect(paginas).toContain(1)
  const ultimaFoto = { ...foto, id: '00000041-3333-4333-8333-333333333333', revisionLugar: 0 }
  await page.route('**/api/albumes/'+id, route => route.fulfill({ json: { album, fotos: [ultimaFoto], bytesUsados: 150,
    limites: { formatos: ['image/png'], maxArchivoBytes: 1000000, maxFotosAlbum: 100, cuotaBytes: 10000000, maxPixeles: 1000000 } } }))
  await page.getByRole('button', { name: 'Abrir álbum de origen' }).last().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click()
  await page.getByRole('button', { name: 'Volver al lugar', exact: false }).click()
  await expect(page.getByRole('button', { name: 'Abrir álbum de origen' })).toHaveCount(41)
  await expect(page.getByRole('button', { name: 'Abrir foto foto.png de Vacaciones en Valencia' }).last()).toBeFocused()
  fallarImagen = false
  await page.getByRole('button', { name: 'Actualizar lugares', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Abrir álbum de origen' })).toHaveCount(40)
  await expect.poll(() => page.locator('.recuerdos-galeria img').first().evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true)
})


async function rellenarExterno(page) {
  await page.getByRole('button', { name: 'Registrar viaje externo', exact: true }).click()
  await page.getByLabel('Título', { exact: true }).fill('Viaje externo')
  await page.getByLabel('Destino', { exact: true }).fill('Valencia')
}
test('almacenamiento bloqueado conserva reintentos en memoria', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window,'sessionStorage',{ configurable: true, get() { throw new DOMException('Bloqueado','SecurityError') } }))
  await prepararAlbum(page)
  const claves = []
  await page.route('**/api/albumes/externos', route => {
    claves.push(route.request().headers()['idempotency-key'])
    return claves.length === 1 ? route.abort('failed') : route.fulfill({ status: 201, json: { ...album, viajeTitulo: 'Viaje externo' } })
  })
  await rellenarExterno(page)
  await page.getByRole('button', { name: 'Crear viaje y álbum' }).click()
  await expect(page.getByRole('alert')).toContainText('reintentas')
  await page.getByRole('button', { name: 'Crear viaje y álbum' }).click()
  await expect(page.getByRole('heading', { name: 'Álbum Valencia' })).toBeVisible()
  expect(claves).toHaveLength(2)
  expect(claves[0]).toBe(claves[1])
})
test('cada cuenta conserva su solicitud pendiente', async ({ page }) => {
  await prepararAlbum(page)
  const claves = []
  await page.route('**/api/albumes/externos', route => {
    claves.push(route.request().headers()['idempotency-key'])
    return claves.length === 1 ? route.abort('failed') : route.fulfill({ status: 201, json: { ...album, viajeTitulo: 'Viaje externo' } })
  })
  await page.goto('/tests/browser/harness.html?screen=recuerdos&usuario=A')
  await rellenarExterno(page)
  await page.getByRole('button', { name: 'Crear viaje y álbum' }).click()
  await expect(page.getByRole('alert')).toContainText('reintentas')
  await page.goto('/tests/browser/harness.html?screen=recuerdos&usuario=B')
  await rellenarExterno(page)
  await page.getByRole('button', { name: 'Crear viaje y álbum' }).click()
  await expect(page.getByRole('heading', { name: 'Álbum Valencia' })).toBeVisible()
  await page.goto('/tests/browser/harness.html?screen=recuerdos&usuario=A')
  await rellenarExterno(page)
  await page.getByRole('button', { name: 'Crear viaje y álbum' }).click()
  await expect(page.getByRole('heading', { name: 'Álbum Valencia' })).toBeVisible()
  expect(claves[0]).not.toBe(claves[1])
  expect(claves[0]).toBe(claves[2])
})
test('catálogo recuperado limpia el aviso y una selección desaparecida nunca borra', async ({ page }) => {
  await prepararAlbum(page)
  let consultas = 0, escrituras = 0
  await page.route('**/api/albumes/'+id, route => route.fulfill({ json: { album,
    fotos: [{ ...foto, revisionLugar: 0, lugar: { id: 'anterior', nombre: 'Lugar anterior', direccion: 'Calle 2' } }], bytesUsados: 150,
    limites: { formatos: ['image/png'], maxArchivoBytes: 1000000, maxFotosAlbum: 100, cuotaBytes: 10000000, maxPixeles: 1000000 } } }))
  await page.route('**/api/recuerdos/lugares/catalogo?*', route => {
    consultas++
    return consultas === 1 ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: consultas === 2
      ? [{ id: 'museo', nombre: 'Museo recuperado', direccion: 'Calle 1' }] : [] })
  })
  await page.route('**/api/fotos/'+foto.id+'/lugar', route => { escrituras++; return route.fulfill({ status: 500, json: {} }) })
  await page.getByRole('button', { name: 'Abrir álbum de Vacaciones en Valencia' }).click()
  await page.getByRole('button', { name: 'Abrir foto foto.png' }).click()
  await expect(page.getByRole('alert')).toContainText('No se pudieron cargar')
  await page.getByRole('button', { name: 'Actualizar lugares disponibles' }).click()
  await expect(page.getByRole('option', { name: 'Museo recuperado · Calle 1' })).toHaveCount(1)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByLabel('Reutilizar un lugar').selectOption('museo')
  await page.getByRole('button', { name: 'Actualizar lugares disponibles' }).click()
  await expect(page.getByRole('option', { name: 'Museo recuperado · Calle 1' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Guardar lugar', exact: true })).toBeDisabled()
  await page.locator('.foto-lugar').dispatchEvent('submit')
  expect(escrituras).toBe(0)
  await expect(page.getByText('Lugar actual: Lugar anterior · Calle 2')).toBeVisible()
})
