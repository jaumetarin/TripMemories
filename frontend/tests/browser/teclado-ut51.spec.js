import { test, expect } from '@playwright/test'
import { id, config, catalog, itinerary } from './data.js'

// La navegación se hace con Tab/Mayús+Tab, Intro, espacio y flechas. No se usa click ni focus.
async function tabHasta(page, destino, inverso = false) {
  for (let i = 0; i < 100; i++) {
    if (await destino.evaluate(n => n === document.activeElement)) return
    await page.keyboard.press(inverso ? 'Shift+Tab' : 'Tab')
  }
  await expect(destino).toBeFocused()
}
async function activar(page, destino) { await tabHasta(page, destino); await page.keyboard.press('Enter') }
const abrir = (page, screen) => page.goto(`/tests/browser/harness.html?screen=${screen}`)

test.beforeEach(async ({ page }) => {
  await page.route(/https?:\/\/(?!127\.0\.0\.1)/, r => r.abort())
  await page.route('**/api/**', r => r.fulfill({ status: 501, json: { mensaje: 'API de prueba sin configurar' } }))
  await page.route('**/test-tiles/**', r => r.fulfill({ path: 'public/brand/bird.png', contentType: 'image/png' }))
  await page.route('**/api/auth/csrf', r => r.fulfill({ json: { token: 'csrf', cabecera: 'X-CSRF-TOKEN' } }))
})

test('UT51: destino, fechas, preferencias, generación y consulta textual solo con teclado', async ({ page }) => {
  await page.route('**/api/destinos?*', r => r.fulfill({ json: [config.destino] }))
  await page.route('**/api/itinerarios/catalogo-preferencias', r => r.fulfill({json:[{codigo:'ARTE',nombre:'Arte',subcategorias:[]}]}))
  await page.route('**/api/itinerarios/opciones-gasto-distancia',r=>r.fulfill({json:{nivelesGasto:[{codigo:'MODERADO',nombre:'Moderado',descripcion:'Gasto moderado'}],distanciaMinimaKm:1,distanciaMaximaKm:20,pasoDistanciaKm:1,nivelGastoInicial:'MODERADO',distanciaInicialKm:5,significadoGasto:'Por actividad',significadoDistancia:'Desde el alojamiento'}}))
  for (const accion of ['validar-fecha-hora','validar-preferencias','confirmar-configuracion']) {
    await page.route(`**/api/itinerarios/${accion}`,r=>r.fulfill({json:{...r.request().postDataJSON(),duracionDias:1}}))
  }
  await page.route('**/api/lugares/buscar', r=>r.fulfill({json:catalog}))
  await page.route('**/api/lugares/revisar', r=>r.fulfill({json:catalog}))
  await page.route('**/api/itinerarios/consumo', r=>r.fulfill({json:{limite:3,restantes:3,enCurso:false,reinicio:'2027-01-01T00:00:00Z',limiteMensual:20,restantesMensuales:20,reinicioMensual:'2027-01-01T00:00:00Z'}}))
  await page.route('**/api/itinerarios/generar',r=>r.fulfill({json:itinerary,headers:{'X-Itinerario-Id':'generacion-teclado'}}))
  await abrir(page,'crear-nuevo')
  await tabHasta(page,page.getByRole('combobox'))
  await page.keyboard.type('Valencia')
  await expect(page.getByRole('option')).toBeVisible()
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter')
  await tabHasta(page,page.getByLabel('Fecha inicio',{exact:true})); await page.keyboard.type('12122027')
  await tabHasta(page,page.getByLabel('Fecha fin',{exact:true})); await page.keyboard.type('12122027')
  await activar(page,page.getByRole('button',{name:'Continuar',exact:true}))
  await expect(page.getByRole('heading',{name:'Alojamiento y horarios',exact:true})).toBeFocused()
  await tabHasta(page,page.getByLabel('Continuar sin alojamiento',{exact:true})); await page.keyboard.press('Space')
  await activar(page,page.getByRole('button',{name:'Continuar',exact:true}))
  await tabHasta(page,page.getByRole('checkbox',{name:'Arte',exact:true})); await page.keyboard.press('Space')
  await activar(page,page.getByRole('button',{name:'Continuar',exact:true}))
  await expect(page.getByRole('heading',{name:'Tu selección (0/30)'})).toBeVisible()
  await activar(page,page.getByRole('button',{name:'Continuar →',exact:true}))
  await activar(page,page.getByRole('button',{name:'Confirmar configuración',exact:true}))
  await activar(page,page.getByRole('button',{name:'Generar itinerario',exact:true}))
  await expect(page.getByRole('heading',{name:'Tu itinerario en Valencia'})).toBeVisible()
  const lista=page.getByRole('list',{name:/Actividades del día/})
  await tabHasta(page,lista)
  await page.keyboard.press('End')
  await expect(page.getByText('Actividad 3 de 3',{exact:true})).toBeVisible()
  await page.keyboard.press('Home')
  await expect(page.getByText('Actividad 1 de 3',{exact:true})).toBeVisible()
  const detalles=page.getByText('Detalles de la actividad',{exact:true}).last()
  await tabHasta(page,detalles)
  await page.keyboard.press('Enter')
  await expect(detalles.locator('..')).toHaveAttribute('open','')
  const caja=await detalles.boundingBox(), marco=await lista.boundingBox()
  expect(caja.x).toBeGreaterThanOrEqual(marco.x-1)
  expect(caja.x+caja.width).toBeLessThanOrEqual(marco.x+marco.width+1)
})

test('UT51: sugerencias largas mantienen visible la opción activa y Escape permite continuar', async ({page})=>{
  const destinos=Array.from({length:15},(_,i)=>({...config.destino,id:`ciudad-${i}`,nombre:`Ciudad ${i+1}`}))
  await page.route('**/api/destinos?*',r=>r.fulfill({json:destinos}))
  await abrir(page,'crear-nuevo')
  const campo=page.getByRole('combobox')
  await tabHasta(page,campo); await page.keyboard.type('Ciudad')
  await expect(page.getByRole('option')).toHaveCount(15)
  for(let i=0;i<15;i++) await page.keyboard.press('ArrowDown')
  const opcion=page.getByRole('option',{name:'Ciudad 15',exact:false})
  await expect(opcion).toHaveAttribute('aria-selected','true')
  const caja=await opcion.boundingBox(),lista=await page.getByRole('listbox').boundingBox()
  expect(caja.y).toBeGreaterThanOrEqual(lista.y-1)
  expect(caja.y+caja.height).toBeLessThanOrEqual(lista.y+lista.height+1)
  await page.keyboard.press('Escape')
  await expect(campo).toHaveAttribute('aria-expanded','false')
  await expect(campo).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button',{name:'Borrar destino'})).toBeFocused()
})

test('UT51: selector de archivos, visor y confirmación conservan foco sin salir del diálogo',async({page})=>{
  const fotoId='44444444-4444-4444-8444-444444444444'
  const album={id,viajeId:id,titulo:'Valencia',viajeTitulo:'Viaje de prueba',destino:'Valencia',fechaInicio:null,fechaFin:null,fotos:1,portadaId:fotoId,viajeEliminado:false,eliminando:false}
  const foto={id:fotoId,nombre:'Valencia.png',mime:'image/png',bytesOriginal:100,bytesMiniatura:4,ancho:16,alto:16,estado:'DISPONIBLE',subidaEn:'2026-12-01T10:00:00Z'}
  await page.route('**/api/albumes',r=>r.fulfill({json:[album]}))
  await page.route(`**/api/albumes/${id}`,r=>r.fulfill({json:{album,fotos:[foto],bytesUsados:104,limites:{formatos:['image/png'],maxArchivoBytes:5000000,maxFotosAlbum:100,cuotaBytes:524288000,maxPixeles:10000000}}}))
  await page.route(`**/api/fotos/${fotoId}/**`,r=>r.fulfill({path:'public/brand/bird.png',contentType:'image/png'}))
  await abrir(page,'recuerdos')
  await activar(page,page.getByRole('button',{name:'Abrir álbum de Viaje de prueba'}))
  const archivo=page.getByLabel('Seleccionar una foto')
  await tabHasta(page,archivo)
  const chooser=page.waitForEvent('filechooser'); await page.keyboard.press('Enter')
  await (await chooser).setFiles('public/brand/bird.png')
  await expect(page.getByText(/Seleccionada: bird.png/)).toBeVisible()
  const miniatura=page.getByRole('button',{name:'Abrir foto Valencia.png'})
  await activar(page,miniatura)
  const dialogo=page.getByRole('dialog',{name:'Valencia.png',exact:true})
  await expect(dialogo.getByRole('button',{name:'Cerrar',exact:true})).toBeFocused()
  for (let i=0;i<12;i++) {
    await page.keyboard.press(i<6 ? 'Tab' : 'Shift+Tab')
    expect(await dialogo.evaluate(n => n.contains(document.activeElement) || document.activeElement === document.body)).toBe(true)
  }
  await activar(page,dialogo.getByRole('button',{name:'Eliminar foto',exact:true}))
  const confirmar=page.getByRole('dialog',{name:'¿Eliminar esta foto?'})
  await expect(confirmar.getByRole('button',{name:'Cancelar',exact:true})).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(confirmar).toHaveCount(0)
  await expect(dialogo.getByRole('button',{name:'Eliminar foto',exact:true})).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialogo).toHaveCount(0)
  await expect(miniatura).toBeFocused()
})

test('UT51: menú, planes y retorno del checkout se recorren con teclado',async({page})=>{
  const free={plan:'FREE',generacionesMes:5,generacionesHora:3,cuotaBytes:524288000}
  await page.route('**/api/auth/sesion',r=>r.fulfill({json:{id,nombre:'Prueba',correo:'prueba@example.test'}}))
  await page.route('**/api/planes/oferta',r=>r.fulfill({json:[free,{...free,plan:'PREMIUM',generacionesMes:20}]}))
  await page.route('**/api/planes/actual',r=>r.fulfill({json:{...free,demoHabilitada:false}}))
  await page.route('**/api/suscripciones/estado',r=>r.fulfill({json:{pagosHabilitados:true,planEfectivo:'FREE',estado:'INACTIVA',enPeriodoGracia:false,cancelaAlFinPeriodo:false,finPeriodoActual:null,graciaHasta:null,tienePortal:false}}))
  await page.route('**/api/suscripciones/checkout',r=>r.fulfill({json:{checkoutUrl:'https://checkout.stripe.com/c/pay/teclado',sessionId:'cs_teclado'}}))
  await page.route('https://checkout.stripe.com/c/pay/teclado',r=>r.fulfill({status:302,headers:{Location:new URL('/?pago=resultado&session_id=cs_teclado',page.url()).href}}))
  await page.route('**/api/suscripciones/checkout/cs_teclado',r=>r.fulfill({json:{sessionId:'cs_teclado',estado:'ACTIVO',planEfectivo:'PREMIUM',mensaje:'Premium confirmado por backend de prueba.'}}))
  await page.goto('/')
  const menu=page.getByRole('button',{name:'Abrir menú',exact:true})
  if(await menu.isVisible()) await activar(page,menu)
  await activar(page,page.getByRole('button',{name:'Mi cuenta',exact:true}))
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button',{name:'Mi perfil',exact:true})).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button',{name:'Mi cuenta',exact:true})).toBeFocused()
  await activar(page,page.locator('.rute-pie').getByRole('button',{name:'Planes',exact:true}))
  await activar(page,page.getByRole('button',{name:'Contratar Premium',exact:true}))
  await expect(page.getByRole('heading',{name:'Premium activo',exact:true})).toBeVisible({ timeout: 15000 })
  await activar(page,page.getByRole('button',{name:'Ver planes',exact:true}))
  await expect(page.getByRole('heading',{name:'Un espacio para cada viaje.'})).toBeVisible()
})
