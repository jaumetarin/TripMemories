import { test, expect } from '@playwright/test'

const id = '11111111-1111-4111-8111-111111111111'
const segundo = '22222222-2222-4222-8222-222222222222'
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
  await page.route('**/api/fotos/*/miniatura', route => route.fulfill({ path: 'public/brand/bird.png', contentType: 'image/png' }))
  await page.route('**/api/recuerdos/lugares', route => route.fulfill({ json: [
    { lugarId: 'museo', nombre: 'Museo común', direccion: 'Calle 1', albumId: id, viajeTitulo: album.viajeTitulo, foto },
    { lugarId: 'museo', nombre: 'Museo común', direccion: 'Calle 1', albumId: segundo, viajeTitulo: 'Escapada a Roma', foto: { ...foto, id: segundo } },
  ] }))
  await page.goto('/tests/browser/harness.html?screen=recuerdos')
  await page.getByLabel('Buscar recuerdos por viaje').fill('ROMA')
  await expect(page.getByRole('button', { name: 'Abrir álbum de Escapada a Roma', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Abrir álbum de Vacaciones en Valencia', exact: true })).toHaveCount(0)
  await page.getByLabel('Buscar recuerdos por viaje').fill('sin coincidencia')
  await expect(page.getByRole('heading', { name: 'No hay viajes que coincidan.' })).toBeVisible()
  await page.getByRole('button', { name: 'Mostrar todos los viajes' }).click()
  await page.getByRole('button', { name: 'Ver recuerdos por lugar' }).click()
  await expect(page.getByRole('heading', { name: 'Museo común' })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Abrir álbum de origen' })).toHaveCount(2)
  await page.getByLabel('Buscar lugar').fill('inexistente')
  await expect(page.getByText('No hay lugares que coincidan con la búsqueda.')).toBeVisible()
  await page.getByLabel('Buscar lugar').fill('')
  await page.getByRole('button', { name: 'Abrir álbum de origen' }).first().click()
  await expect(page.getByRole('heading', { name: 'Álbum Valencia', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Abrir foto foto.png' })).toBeVisible()
})
