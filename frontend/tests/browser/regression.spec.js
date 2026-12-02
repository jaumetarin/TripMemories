import { test, expect } from '@playwright/test'
import { catalog, config, editState, id, itinerary, summary, trip } from './data.js'

const open = (page, screen) => page.goto(`/tests/browser/harness.html?screen=${screen}`)
test.beforeEach(async ({ page }) => {
  // No real account, mail, route-provider or saved trip is touched.
  await page.clock.setFixedTime(new Date('2026-12-02T12:00:00Z'))
  await page.route(/https?:\/\/(?!127\.0\.0\.1)/, route => route.abort())
  await page.route('**/api/**', route => route.fulfill({ status: 501, json: { mensaje: 'API sin configurar en la prueba' } }))
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { token: 'test-csrf', cabecera: 'X-CSRF-TOKEN' } }))
})

test('registro y login: validación, error del servidor y confirmación de solicitud', async ({page}) => {
  let requests = 0
  await page.route('**/api/auth/registro', route => { requests++; return route.fulfill(requests===1 ? { status: 400, json: { mensaje: 'Revisa el correo de prueba.' } } : { json: {} }) })
  await page.route('**/api/auth/login', route => route.fulfill({ json: { id, nombre: 'Prueba', correo: 'prueba@example.test' } }))
  await open(page,'registro')
  await page.getByRole('button',{name:'Crear cuenta',exact:true}).click()
  await expect(page.getByRole('alert')).toContainText('Revisa los datos')
  expect(requests).toBe(0)
  await page.getByLabel('Tu nombre',{exact:true}).fill('Prueba')
  await page.getByLabel('Correo electrónico',{exact:true}).fill('prueba@example.test')
  await page.locator('#registro-contrasena').fill('Prueba123!')
  await page.locator('#registro-confirmacion').fill('Prueba123!')
  await page.getByRole('button',{name:'Crear cuenta',exact:true}).click()
  await expect(page.getByRole('alert')).toContainText('Revisa el correo de prueba.')
  await page.getByRole('button',{name:'Crear cuenta',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Revisa tu correo.'})).toBeVisible()
  await page.getByRole('button',{name:'Ir a iniciar sesión'}).click()
  await page.getByLabel('Correo electrónico',{exact:true}).fill('prueba@example.test')
  await page.getByLabel('Contraseña',{exact:true}).fill('Prueba123!')
  await page.getByRole('button',{name:'Entrar',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Tu itinerario en Valencia'})).toBeVisible()
})

test('carrusel: adapta altura al expandir, avanzar y volver', async ({page}) => {
  await open(page,'ruta')
  const list = page.getByRole('list',{name:'Actividades del día'})
  await list.getByText('Detalles de la actividad',{exact:true}).first().click()
  await expect.poll(()=>list.evaluate(e=>e.clientHeight)).toBeGreaterThan(800)
  await page.getByRole('button',{name:'Actividades siguientes',exact:true}).click()
  await expect.poll(()=>list.evaluate(e=>e.clientHeight)).toBeLessThan(600)
  await page.getByRole('button',{name:'Actividades anteriores',exact:true}).click()
  await expect.poll(()=>list.evaluate(e=>e.clientHeight)).toBeGreaterThan(800)
  await list.getByText('Detalles de la actividad',{exact:true}).first().click()
  await expect.poll(()=>list.evaluate(e=>e.clientHeight)).toBeLessThan(600)
})

test('lugares: el filtro retira el destacado oculto y conserva las prioridades', async ({page}) => {
  let selections = []
  await page.route('**/api/lugares/buscar', route=>route.fulfill({json:{...catalog,selecciones:selections}}))
  await page.route('**/api/lugares/seleccion', route=>{
    const body=route.request().postDataJSON()
    selections=[{lugar:catalog.lugares.find(l=>l.id===body.lugarId),estado:body.estado}]
    return route.fulfill({json:{...catalog,selecciones:selections}})
  })
  await open(page,'lugares')
  const first=page.locator('.lugar-tarjeta').filter({hasText:'Visita 1'})
  await first.getByRole('button',{name:'Ver en el mapa',exact:true}).click()
  await expect(page.getByRole('button',{name:'Ver tarjeta del lugar destacado'})).toBeVisible()
  await page.getByRole('button',{name:'Filtrar',exact:true}).click()
  await page.getByRole('button',{name:'Naturaleza',exact:true}).click()
  await expect(page.getByRole('button',{name:'Ver tarjeta del lugar destacado'})).toHaveCount(0)
  await page.getByRole('button',{name:'Todos',exact:true}).click()
  if(await page.getByRole('button',{name:'Lista',exact:true}).isVisible()) await page.getByRole('button',{name:'Lista',exact:true}).click()
  await page.getByLabel('Preferencia para Visita 1').selectOption('PREFERIDO')
  await expect(page.getByLabel('Preferencia para Visita 1')).toHaveValue('PREFERIDO')
  await page.getByRole('button',{name:'Naturaleza',exact:true}).click()
  await expect(page.getByLabel('Preferencia para Visita 1')).toBeVisible()
})

test('guardar, abrir, cambiar título y editar actividades sin perder el viaje', async ({page}) => {
  let saved=false, title=summary.titulo, revision=1, edited=false
  const stored=structuredClone(trip), draft=structuredClone(editState)
  await page.route('**/api/viajes', route=>route.fulfill({json:saved?[{...summary,titulo:title,revision}]:[]}))
  await page.route('**/api/viajes/desde-generacion/*', route=>{saved=true; return route.fulfill({json:{id}})})
  await page.route(`**/api/viajes/${id}`, route=>{
    if(route.request().method()==='PUT'){title=route.request().postDataJSON().titulo; revision++; return route.fulfill({json:{id,revision}})}
    return route.fulfill({json:{...stored,resumen:{...summary,titulo:title,revision}}})
  })
  await page.route(`**/api/viajes/${id}/edicion/**`, route=>{
    if(route.request().url().endsWith('/guardar')){edited=true; stored.itinerario=structuredClone(draft.propuesta.itinerario); stored.actividades.shift(); return route.fulfill({json:{id,revision:++revision}})}
    draft.propuesta.revisionBase=revision
    if(route.request().url().endsWith('/eliminar')){draft.modificada=true; draft.dias[0].visitas.shift(); draft.propuesta.itinerario.dias[0].bloques.shift()}
    return route.fulfill({json:draft})
  })
  await open(page,'ruta')
  await page.getByRole('button',{name:'Guardar viaje',exact:true}).click()
  await expect(page.getByRole('button',{name:'Guardado',exact:true})).toBeDisabled()
  await page.getByRole('button',{name:'Ir a Mis viajes',exact:true}).click()
  await page.getByRole('button',{name:'Abrir itinerario: Valencia de prueba'}).click()
  await page.getByText('Cambiar título del viaje',{exact:true}).click()
  await page.getByLabel('Título del viaje',{exact:true}).fill('Valencia actualizada')
  await expect(page.getByRole('button',{name:'Editar actividades',exact:true})).toBeDisabled()
  await page.getByRole('button',{name:'Guardar título',exact:true}).click()
  await expect(page.getByRole('button',{name:'Editar actividades',exact:true})).toBeEnabled()
  await page.getByRole('button',{name:'Editar actividades',exact:true}).click()
  await page.getByRole('button',{name:'Eliminar Visita 1',exact:true}).click()
  await page.getByRole('button',{name:'Guardar cambios',exact:true}).click()
  await expect.poll(()=>edited).toBe(true)
  await page.getByRole('button',{name:'Abrir itinerario: Valencia actualizada'}).click()
  await expect(page.getByRole('button',{name:'Editar actividades',exact:true})).toBeVisible()
  expect(title).toBe('Valencia actualizada')
  await expect(page.getByRole('button',{name:'Visita 1: Visita 1. Ver en el mapa',exact:true})).toHaveCount(0)
  expect(stored.itinerario.dias[0].bloques).toHaveLength(2)
})

test('inicio: sirve fotos adaptadas y mantiene las acciones de navegación', async ({page}) => {
  await page.route('**/api/auth/sesion',route=>route.fulfill({status:401,json:{}}))
  await page.goto('/')
  await expect(page.locator('.inicio-foto-principal')).toBeVisible()
  await expect.poll(()=>page.locator('.inicio-foto-principal').evaluate(e=>e.complete && e.naturalWidth>0)).toBe(true)
  expect(await page.locator('.inicio-foto-principal').evaluate(e=>e.currentSrc)).toContain('.webp')
  await page.getByRole('button',{name:'Crear viaje',exact:true}).last().click()
  await expect(page.getByRole('heading',{name:'Qué bien verte de nuevo.'})).toBeVisible()
})

test('configuración: recorre los pasos y genera una propuesta recuperándose de un error', async ({page}) => {
  let generated = 0
  await page.route('**/api/itinerarios/catalogo-preferencias', route=>route.fulfill({json:[{codigo:'ARTE',nombre:'Arte',subcategorias:[]},{codigo:'NATURALEZA',nombre:'Naturaleza',subcategorias:[]}]}))
  await page.route('**/api/itinerarios/opciones-gasto-distancia',route=>route.fulfill({json:{nivelesGasto:[{codigo:'MODERADO',nombre:'Moderado',descripcion:'Gasto moderado'}],distanciaMinimaKm:1,distanciaMaximaKm:20,pasoDistanciaKm:1,nivelGastoInicial:'MODERADO',distanciaInicialKm:5,significadoGasto:'Por actividad',significadoDistancia:'Desde el alojamiento'}}))
  await page.route('**/api/itinerarios/validar-fecha-hora',route=>route.fulfill({json:{...route.request().postDataJSON(),duracionDias:1}}))
  await page.route('**/api/itinerarios/validar-preferencias',route=>route.fulfill({json:route.request().postDataJSON()}))
  await page.route('**/api/lugares/buscar',route=>route.fulfill({json:catalog}))
  await page.route('**/api/lugares/revisar',route=>route.fulfill({json:catalog}))
  await page.route('**/api/itinerarios/consumo',route=>route.fulfill({json:{limite:3,restantes:3,enCurso:false,reinicio:'2027-01-01T00:00:00Z',limiteMensual:20,restantesMensuales:20,reinicioMensual:'2027-01-01T00:00:00Z'}}))
  await page.route('**/api/itinerarios/confirmar-configuracion',route=>route.fulfill({json:route.request().postDataJSON()}))
  await page.route('**/api/itinerarios/generar',route=>{
    generated++
    expect(route.request().postDataJSON().destino).toEqual(config.destino)
    return route.fulfill(generated===1 ? {status:503,json:{mensaje:'Generación de prueba no disponible.'}} : {json:itinerary,headers:{'X-Itinerario-Id':'generacion-prueba'}})
  })
  await open(page,'crear')
  // Reconfiguring an existing trip starts with real values and traverses the same wizard.
  await page.getByRole('button',{name:'Continuar',exact:true}).click()
  await page.getByLabel('Continuar sin alojamiento',{exact:true}).check()
  await page.getByRole('button',{name:'Continuar',exact:true}).click()
  await page.getByRole('button',{name:'Continuar',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Tu selección (0/30)'})).toBeVisible()
  await page.getByRole('button',{name:'Continuar →',exact:true}).click()
  await page.getByRole('button',{name:'Confirmar configuración',exact:true}).click()
  await page.getByRole('button',{name:'Generar itinerario',exact:true}).click()
  await expect(page.getByText('Generación de prueba no disponible.',{exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Reintentar generación',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Tu itinerario en Valencia'})).toBeVisible()
  await page.locator('.resultado-guardar > summary').click()
  await expect(page.getByRole('button',{name:'Guardar cambios',exact:true})).toBeEnabled()
  expect(generated).toBe(2)
})
