import { test, expect } from '@playwright/test'
import { catalog, config, editState, id, itinerary, proposalId, summary, trip } from './data.js'

const open = (page, screen) => page.goto(`/tests/browser/harness.html?screen=${screen}`)
test.beforeEach(async ({ page }) => {
  // No real account, mail, route-provider or saved trip is touched.
  await page.clock.setFixedTime(new Date('2026-12-02T12:00:00Z'))
  await page.route(/https?:\/\/(?!127\.0\.0\.1)/, route => route.abort())
  await page.route('**/api/**', route => route.fulfill({ status: 501, json: { mensaje: 'API sin configurar en la prueba' } }))
  await page.route('**/test-tiles/**',route=>route.fulfill({path:'public/brand/bird.png',contentType:'image/png'}))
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
  await expect.poll(()=>list.evaluate(e=>e.scrollHeight-e.clientHeight)).toBeLessThanOrEqual(1)
  await expect.poll(()=>list.evaluate(e=>e.scrollTop)).toBe(0)
  await page.getByRole('button',{name:'Actividades anteriores',exact:true}).click()
  await expect.poll(()=>list.evaluate(e=>e.clientHeight)).toBeGreaterThan(800)
  await list.getByText('Detalles de la actividad',{exact:true}).first().click()
  await expect.poll(()=>list.evaluate(e=>e.clientHeight)).toBeLessThan(600)
  await expect.poll(()=>list.evaluate(e=>e.scrollHeight-e.clientHeight)).toBeLessThanOrEqual(1)
  await page.setViewportSize({width:390,height:844})
  await page.getByRole('button',{name:'Mapa',exact:true}).click()
  await page.getByRole('button',{name:'Lista',exact:true}).click()
  await expect.poll(()=>list.evaluate(e=>e.clientHeight)).toBeGreaterThan(200)
  await expect.poll(()=>list.evaluate(e=>e.scrollHeight-e.clientHeight)).toBeLessThanOrEqual(1)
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
  const assets=[]
  page.on('request',r=>assets.push(r.url()))
  await page.goto('/')
  await expect(page.locator('.inicio-foto-principal')).toBeVisible()
  await expect.poll(()=>page.locator('.inicio-foto-principal').evaluate(e=>e.complete && e.naturalWidth>0)).toBe(true)
  expect(await page.locator('.inicio-foto-principal').evaluate(e=>e.currentSrc)).toContain('.webp')
  await page.evaluate(()=>document.fonts.ready)
  const fonts=assets.filter(url=>url.includes('/fonts/'))
  expect(fonts.length).toBeGreaterThan(0)
  expect(fonts.every(url=>url.endsWith('.woff2'))).toBe(true)
  expect(assets.some(url=>/\/src\/pages\/(CrearItinerario|MisViajes|MisRecuerdos|Planes|MiPerfil)/.test(url))).toBe(false)
  await page.getByRole('button',{name:'Crear viaje',exact:true}).last().click()
  await expect(page.getByRole('heading',{name:'Qué bien verte de nuevo.'})).toBeVisible()
})

for (const nuevo of [false, true, 'app']) test(`configuración ${nuevo==='app' ? 'desde la aplicación' : nuevo ? 'nueva' : 'existente'}: genera, reintenta y muestra el estado de guardado`, async ({page}) => {
  let generated = 0
  await page.route('**/api/itinerarios/catalogo-preferencias', route=>route.fulfill({json:[{codigo:'ARTE',nombre:'Arte',subcategorias:[]},{codigo:'NATURALEZA',nombre:'Naturaleza',subcategorias:[]}]}))
  await page.route('**/api/itinerarios/opciones-gasto-distancia',route=>route.fulfill({json:{nivelesGasto:[{codigo:'MODERADO',nombre:'Moderado',descripcion:'Gasto moderado'}],distanciaMinimaKm:1,distanciaMaximaKm:20,pasoDistanciaKm:1,nivelGastoInicial:'MODERADO',distanciaInicialKm:5,significadoGasto:'Por actividad',significadoDistancia:'Desde el alojamiento'}}))
  await page.route('**/api/itinerarios/validar-fecha-hora',route=>route.fulfill({json:{...route.request().postDataJSON(),duracionDias:1}}))
  await page.route('**/api/itinerarios/validar-preferencias',route=>route.fulfill({json:route.request().postDataJSON()}))
  let selections=[], warnings=[]
  await page.route('**/api/lugares/buscar',route=>route.fulfill({json:{...catalog,selecciones:selections,avisos:warnings}}))
  await page.route('**/api/lugares/seleccion',route=>{
    const body=route.request().postDataJSON()
    selections=body.estado ? [{lugar:catalog.lugares[0],estado:body.estado}] : []
    warnings=body.estado ? ['Aviso temporal de selección'] : []
    return route.fulfill({json:{...catalog,selecciones:selections,avisos:warnings}})
  })
  await page.route('**/api/lugares/revisar',route=>route.fulfill({json:catalog}))
  await page.route('**/api/itinerarios/consumo',route=>route.fulfill({json:{limite:3,restantes:3,enCurso:false,reinicio:'2027-01-01T00:00:00Z',limiteMensual:20,restantesMensuales:20,reinicioMensual:'2027-01-01T00:00:00Z'}}))
  await page.route('**/api/itinerarios/confirmar-configuracion',route=>route.fulfill({json:route.request().postDataJSON()}))
  await page.route('**/api/itinerarios/generar',route=>{
    generated++
    expect(route.request().postDataJSON().destino).toEqual(config.destino)
    return route.fulfill(generated===1 ? {status:503,json:{mensaje:'Generación de prueba no disponible.'}} : {json:itinerary,headers:{'X-Itinerario-Id':'generacion-prueba'}})
  })
  let saves=0
  let liberarGuardado
  const esperaGuardado=new Promise(resolve=>{liberarGuardado=resolve})
  const saveRoute=async route=>{
    saves++
    if(saves===4) await esperaGuardado
    return route.fulfill(saves===1 || saves===3 ? {status:503,json:{mensaje:'No se ha podido guardar la prueba.'}} : {json:{id,revision:saves}})
  }
  await page.route('**/api/viajes/desde-generacion/*',saveRoute)
  await page.route(`**/api/viajes/${id}/desde-generacion/*`,saveRoute)
  await page.route('**/api/destinos?*',route=>route.fulfill({json:[config.destino]}))
  if(nuevo==='app') {
    await page.route('**/api/auth/sesion',r=>r.fulfill({json:{id,nombre:'Prueba',correo:'prueba@example.test'}}))
    await page.goto('/')
    const menu=page.getByRole('button',{name:'Abrir menú',exact:true})
    if(await menu.isVisible()) await menu.click()
    await page.getByRole('navigation',{name:'Navegación principal'}).getByRole('button',{name:'Crear viaje',exact:true}).click()
  } else await open(page,nuevo ? 'crear-nuevo' : 'crear')
  if(nuevo) {
    await page.getByRole('combobox').fill('Valencia')
    await page.getByRole('option').first().click()
    await page.locator('#fecha-llegada').fill('12/12/2027')
    await page.locator('#fecha-salida').fill('12/12/2027')
  }
  await page.getByRole('button',{name:'Continuar',exact:true}).click()
  await page.getByLabel('Continuar sin alojamiento',{exact:true}).check()
  await page.getByRole('button',{name:'Continuar',exact:true}).click()
  if(nuevo) await page.getByRole('checkbox',{name:'Arte',exact:true}).check()
  await page.getByRole('button',{name:'Continuar',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Tu selección (0/30)'})).toBeVisible()
  await page.getByLabel('Preferencia para Visita 1').selectOption('PREFERIDO')
  await expect(page.getByText('Aviso temporal de selección',{exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Retirar selección',exact:true}).click()
  await expect(page.getByText('Aviso temporal de selección',{exact:true})).toHaveCount(0)
  await page.getByRole('button',{name:'Continuar →',exact:true}).click()
  await page.getByRole('button',{name:'Confirmar configuración',exact:true}).click()
  await page.getByRole('button',{name:'Generar itinerario',exact:true}).click()
  await expect(page.getByText('Generación de prueba no disponible.',{exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Reintentar generación',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Tu itinerario en Valencia'})).toBeVisible()
  const status=page.locator('.resultado-estado-guardado')
  await expect(status).toContainText(nuevo ? 'Ruta sin guardar.' : 'Cambios sin guardar.')
  await expect(page.locator('.resultado-guardar')).not.toHaveAttribute('open','')
  await page.locator('.resultado-guardar > summary').click()
  const save=page.getByRole('button',{name:nuevo ? 'Guardar viaje' : 'Guardar cambios',exact:true})
  await save.click()
  await expect(page.getByRole('alert')).toContainText('No se ha podido guardar la prueba.')
  await expect(status).toContainText(nuevo ? 'Ruta sin guardar.' : 'Cambios sin guardar.')
  await save.click()
  await expect(status).toHaveText('Ruta guardada en Mis viajes.')
  await page.locator('.resultado-guardar > summary').click()
  await expect(status).toBeVisible()
  expect(generated).toBe(2)
  expect(saves).toBe(2)
  await page.locator('.resultado-guardar > summary').click()
  const title=page.getByLabel('Título del viaje',{exact:true})
  const savedTitle=await title.inputValue()
  await title.fill('Título pendiente')
  await expect(status).toContainText('Cambios sin guardar.')
  if(nuevo==='app') {
    const menu=page.getByRole('button',{name:'Abrir menú',exact:true})
    if(await menu.isVisible()) await menu.click()
    await page.getByRole('navigation',{name:'Navegación principal'}).getByRole('button',{name:'Mis viajes',exact:true}).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByRole('button',{name:'Cancelar',exact:true}).click()
    await expect(title).toHaveValue('Título pendiente')
  }
  await title.fill(savedTitle)
  await expect(status).toHaveText('Ruta guardada en Mis viajes.')
  await expect(page.getByRole('button',{name:'Guardado',exact:true})).toBeDisabled()
  await title.fill('Título pendiente')
  await page.locator('.resultado-guardar > summary').click()
  await expect(status).toContainText('Cambios sin guardar.')
  await page.locator('.resultado-guardar > summary').click()
  await page.getByRole('button',{name:'Guardar cambios',exact:true}).click()
  await expect(page.getByRole('alert')).toContainText('No se ha podido guardar la prueba.')
  await expect(status).toContainText('Cambios sin guardar.')
  await page.getByRole('button',{name:'Guardar cambios',exact:true}).click()
  await expect(page.getByRole('button',{name:'← Volver al resumen',exact:true})).toBeDisabled()
  liberarGuardado()
  await expect(status).toHaveText('Ruta guardada en Mis viajes.')
  expect(saves).toBe(4)
  await title.fill('Título pendiente de revisión')
  await page.getByRole('button',{name:'← Volver al resumen',exact:true}).click()
  await page.getByRole('button',{name:'Editar destino',exact:true}).click()
  await expect(page.getByRole('dialog',{name:'¿Descartar el título pendiente?'})).toBeVisible()
  await page.getByRole('dialog').getByRole('button',{name:'Cancelar',exact:true}).click()
  await page.getByRole('button',{name:'Ver itinerario',exact:true}).click()
  await expect(title).toHaveValue('Título pendiente de revisión')
  await page.getByRole('button',{name:'← Volver al resumen',exact:true}).click()
  await page.getByRole('button',{name:'Editar lugares y prioridades',exact:true}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Descartar título y editar',exact:true}).click()
  await expect(page.getByLabel('Buscar lugares en Valencia',{exact:true})).toBeFocused()
  await expect(title).toHaveCount(0)
})


test('mis viajes: usa la miniatura del álbum y recurre a la imagen del destino o al pájaro', async ({ page }) => {
  const portada = '44444444-4444-4444-8444-444444444444'
  const portadaAusente = '55555555-5555-4555-8555-555555555555'
  await page.route(`**/api/fotos/${portada}/miniatura`, route =>
    route.fulfill({ path: 'public/brand/bird.png', contentType: 'image/png' }))
  await page.route(`**/api/fotos/${portadaAusente}/miniatura`, route => route.fulfill({ status: 404 }))
  await page.route('**/api/viajes', route => route.fulfill({ json: [
    { ...summary, titulo: 'Madrid con fotos', destino: 'Madrid', portadaId: portada },
    { ...summary, id: proposalId, portadaId: portadaAusente },
    { ...summary, id: portada, titulo: 'Barcelona sin fotos', destino: 'Barcelona', portadaId: null },
  ] }))

  await open(page, 'viajes')
  const privada = page.getByRole('img', { name: 'Foto del álbum de Madrid' })
  await expect(privada).toHaveAttribute('src', `/api/fotos/${portada}/miniatura`)
  await expect.poll(() => privada.evaluate(img => img.naturalWidth)).toBeGreaterThan(0)
  const predeterminada = page.getByRole('img', { name: 'Vista de Valencia' })
  await predeterminada.scrollIntoViewIfNeeded()
  await expect.poll(() => predeterminada.evaluate(img => img.naturalWidth)).toBeGreaterThan(0)
  await expect(predeterminada).toHaveAttribute('src', /valencia-1280\.webp$/)
  await expect(page.locator('.coleccion-sin-foto').filter({ hasText: 'Barcelona' }).locator('img'))
    .toHaveAttribute('src', '/brand/bird.png')
})

test('álbumes: portadas predeterminadas ligeras y miniaturas privadas intactas', async ({page}) => {
  const privatePhoto='44444444-4444-4444-8444-444444444444'
  await page.route(`**/api/fotos/${privatePhoto}/miniatura`,route=>route.fulfill({path:'public/brand/bird.png',contentType:'image/png'}))
  await page.route('**/api/albumes',route=>route.fulfill({json:[
    {id,viajeId:id,titulo:'Valencia',viajeTitulo:'Viaje de prueba',destino:'Valencia',fechaInicio:null,fechaFin:null,fotos:0,portadaId:null,viajeEliminado:false,eliminando:false},
    {id:'55555555-5555-4555-8555-555555555555',viajeId:id,titulo:'Privado',viajeTitulo:'Otro viaje',destino:'Madrid',fechaInicio:null,fechaFin:null,fotos:1,portadaId:privatePhoto,viajeEliminado:false,eliminando:false}
  ]}))
  const images=[]
  page.on('request',req=>{if(req.resourceType()==='image') images.push(req.url())})
  await open(page,'recuerdos')
  const cover=page.locator('.album-portada img').first()
  await expect.poll(()=>cover.evaluate(e=>e.complete && e.naturalWidth>0)).toBe(true)
  expect(await cover.evaluate(e=>e.currentSrc)).toContain('/images/optimized/revision/valencia-')
  expect(await cover.evaluate(e=>e.currentSrc)).toContain('.webp')
  await expect(page.locator('.album-portada img').nth(1)).toHaveAttribute('src',`/api/fotos/${privatePhoto}/miniatura`)
  expect(images.filter(url=>url.includes('/images/') && url.endsWith('.png'))).toEqual([])
})


test('mapas: destino, lugares y ruta respetan el proveedor configurado', async ({page}) => {
  await page.route('**/api/lugares/buscar',route=>route.fulfill({json:catalog}))
  const externalTiles=[]
  page.on('request',req=>{if(req.url().includes('tile.openstreetmap.org')) externalTiles.push(req.url())})
  for(const screen of ['crear','lugares','ruta']) {
    await open(page,screen)
    const mapButton=page.getByRole('button',{name:'Mapa',exact:true})
    if(await mapButton.isVisible()) await mapButton.click()
    const tiles=page.locator('.leaflet-tile')
    await expect(tiles.first()).toHaveAttribute('src',/^http:\/\/127\.0\.0\.1:4174\/test-tiles\//)
    await expect.poll(()=>tiles.evaluateAll(images=>images.every(img=>img.complete && img.naturalWidth>0))).toBe(true)
    const urls=await tiles.evaluateAll(images=>images.map(img=>img.src))
    expect(urls.every(url=>url.includes('/test-tiles/'))).toBe(true)
    await expect(page.locator('.leaflet-control-attribution').first()).toContainText('Teselas de prueba')
  }
  expect(externalTiles).toEqual([])
})


test('mapa y carrusel: muestra la tarjeta seleccionada y respeta los extremos', async ({page}) => {
  await open(page,'ruta')
  await expect(page.getByRole('button',{name:'Actividades anteriores',exact:true})).toBeDisabled()
  await expect(page.getByText('Actividad 1 de 3',{exact:true})).toBeVisible()
  const mapButton=page.getByRole('button',{name:'Mapa',exact:true})
  if(await mapButton.isVisible()) await mapButton.click()
  await page.getByRole('button',{name:'Mostrar visita 3. Visita 3',exact:true}).click()
  await page.getByRole('button',{name:'Ver tarjeta',exact:true}).click()
  await expect(page.getByText('Actividad 3 de 3',{exact:true})).toBeVisible()
  const button=page.getByRole('button',{name:/^Visita 3: Visita 3/})
  await expect(button).toBeFocused()
  await expect.poll(()=>button.evaluate(e=>{
    const card=e.closest('li').getBoundingClientRect(),list=e.closest('ol').getBoundingClientRect()
    return card.left>=list.left-1 && card.right<=list.right+1
  })).toBe(true)
  await expect(page.getByRole('button',{name:'Actividades siguientes',exact:true})).toBeDisabled()
  await page.getByRole('button',{name:'Actividades anteriores',exact:true}).click()
  await expect(page.getByText('Actividad 2 de 3',{exact:true})).toBeVisible()
})

test('título generado: protege los cambios y libera la protección al guardarlos', async ({page}) => {
  await open(page,'ruta')
  await page.evaluate(()=>{
    window.pendingChanges=[]
    window.addEventListener('rute-edicion-pendiente',e=>window.pendingChanges.push(e.detail))
  })
  await page.getByLabel('Título del viaje',{exact:true}).fill('Cambio pendiente')
  await expect.poll(()=>page.evaluate(()=>window.pendingChanges.at(-1))).toBe(true)
  expect(await page.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented})).toBe(true)
  await page.route('**/api/viajes/desde-generacion/*',r=>r.fulfill({json:{id,revision:1}}))
  await page.getByRole('button',{name:'Guardar viaje',exact:true}).click()
  await expect(page.getByRole('button',{name:'Guardado',exact:true})).toBeDisabled()
  await expect.poll(()=>page.evaluate(()=>window.pendingChanges.at(-1))).toBe(false)
  expect(await page.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented})).toBe(false)
})

test('verificación y pie: sin desbordamiento en el cambio de tamaño y texto legible', async ({page}) => {
  await page.setViewportSize({width:761,height:900})
  await page.goto('/?test=verification#verificar-correo=prueba')
  await expect(page.locator('.verificacion-pajaro')).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0)
  const ratio=await page.locator('.rute-pie').evaluate(e=>{
    const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number)
    const lum=c=>rgb(c).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0)
    const s=getComputedStyle(e),a=lum(s.color),b=lum(s.backgroundColor)
    return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
  })
  expect(ratio).toBeGreaterThanOrEqual(4.5)
})


test('planes: reintenta la consulta y recupera una respuesta de cambio perdida', async ({page}) => {
  const free={plan:'FREE',generacionesMes:20,generacionesHora:3,cuotaBytes:104857600}
  const premium={plan:'PREMIUM',generacionesMes:100,generacionesHora:10,cuotaBytes:1073741824}
  let offerCalls=0, current=free
  await page.route('**/api/planes/oferta',r=>r.fulfill(++offerCalls===1 ? {status:503,json:{mensaje:'Consulta temporalmente no disponible'}} : {json:[free,premium]}))
  await page.route('**/api/planes/actual',r=>r.fulfill({json:{...current,demoHabilitada:true}}))
  await page.route('**/api/planes/demo/cambiar',r=>{current=premium;return r.abort('failed')})
  await open(page,'planes')
  await expect(page.getByRole('alert')).toContainText('Consulta temporalmente no disponible')
  await page.getByRole('button',{name:'Reintentar consulta',exact:true}).click()
  await page.getByRole('button',{name:'Probar Premium en demo',exact:true}).click()
  await expect(page.getByText('Plan Premium activado en modo demostración.',{exact:true})).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('verificación: conserva la contraseña al fallar y permite reintentar', async ({page}) => {
  let writes=0
  await page.route('**/api/auth/verificar',r=>r.fulfill(++writes===1 ? {status:400,json:{mensaje:'Revisa la contraseña.'}} : {json:{mensaje:'Correo verificado.'}}))
  await open(page,'verificar')
  await page.getByLabel('Contraseña elegida al registrarte',{exact:true}).fill('Prueba123!')
  await page.getByRole('button',{name:'Verificar mi correo',exact:true}).click()
  await expect(page.getByRole('alert')).toContainText('Revisa la contraseña.')
  await expect(page.getByLabel('Contraseña elegida al registrarte',{exact:true})).toHaveValue('Prueba123!')
  await page.getByRole('button',{name:'Verificar mi correo',exact:true}).click()
  await expect(page.getByRole('heading',{name:/Correo verificado/})).toBeVisible()
})

test('guardar título: renueva CSRF una vez sin perder la edición', async ({page}) => {
  let tokens=0,writes=0,title=summary.titulo
  await page.route('**/api/auth/csrf',r=>r.fulfill({json:{token:`csrf-${++tokens}`,cabecera:'X-CSRF-TOKEN'}}))
  await page.route('**/api/viajes',r=>r.fulfill({json:[summary]}))
  await page.route(`**/api/viajes/${id}`,r=>{
    if(r.request().method()==='PUT') {
      writes++
      if(writes===1) return r.fulfill({status:403,json:{codigo:'CSRF_INVALIDO',mensaje:'Renueva la protección'}})
      expect(r.request().headers()['x-csrf-token']).toBe('csrf-2')
      title=r.request().postDataJSON().titulo
      return r.fulfill({json:{id,revision:2}})
    }
    return r.fulfill({json:{...trip,resumen:{...summary,titulo:title}}})
  })
  await open(page,'viajes')
  await page.getByRole('button',{name:'Abrir itinerario: Valencia de prueba'}).click()
  await page.getByText('Cambiar título del viaje',{exact:true}).click()
  await page.getByLabel('Título del viaje',{exact:true}).fill('Título recuperado')
  await page.getByRole('button',{name:'Guardar título',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Título recuperado',exact:true})).toBeVisible()
  expect(tokens).toBe(2)
  expect(writes).toBe(2)
})


test('pantalla diferida: conserva la navegación si falla el módulo y permite recuperarse',async({page})=>{
  await page.route('**/api/auth/sesion',r=>r.fulfill({status:401,json:{}}))
  const free={plan:'FREE',generacionesMes:20,generacionesHora:3,cuotaBytes:104857600}
  await page.route('**/api/planes/oferta',r=>r.fulfill({json:[free,{...free,plan:'PREMIUM'}]}))
  let fallar=true
  await page.route('**/src/pages/Planes.tsx*',r=>fallar?r.abort('failed'):r.continue())
  await page.goto('/')
  await page.locator('.rute-pie').getByRole('button',{name:'Planes',exact:true}).click()
  await expect(page.getByRole('heading',{name:'No hemos podido abrir esta pantalla.',exact:true})).toBeFocused()
  await expect(page.getByRole('button',{name:'Rute, inicio',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Volver al inicio',exact:true}).click()
  await expect(page.locator('.inicio-foto-principal')).toBeVisible()
  await page.locator('.rute-pie').getByRole('button',{name:'Planes',exact:true}).click()
  await expect(page.getByRole('heading',{name:'No hemos podido abrir esta pantalla.',exact:true})).toBeVisible()
  fallar=false
  await page.getByRole('button',{name:'Recargar Rute',exact:true}).click()
  await expect(page.locator('.inicio-foto-principal')).toBeVisible()
  await page.locator('.rute-pie').getByRole('button',{name:'Planes',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Un espacio para cada viaje.',exact:true})).toBeVisible()
})

test('login tardío: actualiza la sesión sin cambiar la pantalla elegida',async({page})=>{
  const user={id,nombre:'Prueba',correo:'prueba@example.test'}
  let autenticado=false,liberar
  const espera=new Promise(resolve=>{liberar=resolve})
  await page.route('**/api/auth/sesion',r=>r.fulfill(autenticado?{json:user}:{status:401,json:{}}))
  await page.route('**/api/auth/login',async r=>{await espera;autenticado=true;return r.fulfill({json:user})})
  await page.goto('/')
  const menu=page.getByRole('button',{name:'Abrir menú',exact:true})
  if(await menu.isVisible())await menu.click()
  await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click()
  await page.getByLabel('Correo electrónico',{exact:true}).fill(user.correo)
  await page.getByLabel('Contraseña',{exact:true}).fill('Prueba123!')
  const pending=page.waitForRequest('**/api/auth/login')
  await page.getByRole('button',{name:'Entrar',exact:true}).click();await pending
  await page.getByRole('button',{name:'Rute, inicio',exact:true}).click()
  await expect(page.locator('.inicio-foto-principal')).toBeVisible()
  liberar()
  if(await menu.isVisible())await menu.click()
  await expect(page.getByRole('button',{name:'Mi cuenta',exact:true})).toBeVisible()
  await expect(page.locator('.inicio-foto-principal')).toBeVisible()
  await expect(page.getByRole('heading',{name:'Mi perfil',exact:true})).toHaveCount(0)
})

test('historial: consultar una versión anterior conserva el viaje activo', async ({ page }) => {
  const versionActualId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  const versionAnteriorId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  const actual = {
    ...structuredClone(trip),
    resumen: { ...summary, revision: 2 },
  }
  const anterior = structuredClone(itinerary)
  anterior.dias[0].bloques[0].candidato.lugar.nombre = 'Visita de la versión anterior'

  const escrituras = []
  page.on('request', request => {
    const ruta = new URL(request.url()).pathname
    if (ruta.startsWith('/api/viajes/')
      && request.method() !== 'GET'
      && !ruta.endsWith('/trazados')) {
      escrituras.push(ruta)
    }
    if (ruta === '/api/itinerarios/generar') escrituras.push(ruta)
  })

  await page.route('**/api/viajes', route =>
    route.fulfill({ json: [actual.resumen] }))

  await page.route(`**/api/viajes/${id}`, route =>
    route.fulfill({ json: actual }))

  await page.route(`**/api/viajes/${id}/trazados`, route =>
    route.fulfill({
      json: { dia: itinerary.dias[0].fecha, tramos: [], reintentarDesde: null },
    }))

  await page.route(`**/api/viajes/${id}/versiones`, route =>
    route.fulfill({
      json: [
        { id: versionActualId, version: 2, actual: true },
        { id: versionAnteriorId, version: 1, actual: false },
      ],
    }))

  await page.route(`**/api/viajes/${id}/versiones/${versionAnteriorId}`, route =>
    route.fulfill({
      json: {
        viajeId: id,
        resumen: { id: versionAnteriorId, version: 1, actual: false },
        configuracion: config,
        itinerario: anterior,
      },
    }))

  const consultasTrazados = []

  await page.route(
    `**/api/viajes/${id}/versiones/${versionAnteriorId}/trazados?*`,
    route => {
      const peticion = route.request()
      const url = new URL(peticion.url())

      consultasTrazados.push({
        metodo: peticion.method(),
        dia: url.searchParams.get('dia'),
      })

      return route.fulfill({
        json: {
          dia: anterior.dias[0].fecha,
          tramos: [{
            clave: 'tramo-historico-sin-geometria',
            origenId: 'referencia:inicio',
            destinoId: 'lugar-1',
            estado: 'NO_DISPONIBLE',
            geometria: null,
          }],
          reintentarDesde: null,
        },
      })
    }
  )

  await open(page, 'viajes')
  await page.getByRole('button', {
    name: 'Abrir itinerario: Valencia de prueba',
    exact: true,
  }).click()

  await page.getByRole('button', {
    name: 'Historial de versiones',
    exact: true,
  }).click()

  await expect(page.getByRole('heading', {
    name: 'Historial de versiones',
    exact: true,
  })).toBeVisible()

  await expect(page.locator('.historial-versiones-lista > li').first())
    .toContainText('Versión 2')

  await page.getByRole('button', {
    name: 'Consultar versión 1',
    exact: true,
  }).click()

  await expect(page.getByRole('heading', {
    name: 'Versión 1',
    exact: true,
  })).toBeVisible()

  await expect(page.getByText('Versión anterior', { exact: true }))
    .toBeVisible()

  await expect(page.getByRole('button', {
    name: 'Visita 1: Visita de la versión anterior. Ver en el mapa',
    exact: true,
  })).toBeVisible()

  await expect(page.getByRole('button', {
    name: 'Editar actividades',
    exact: true,
  })).toHaveCount(0)

  const botonMapa = page.getByRole('button', {
    name: 'Mapa',
    exact: true,
  })

  if (await botonMapa.isVisible()) await botonMapa.click()

  await page.locator('.itinerario-mapa-panel').scrollIntoViewIfNeeded()

  await expect(page.getByText(
    'Esta versión no tiene trazados guardados para algunos tramos. La lista del itinerario sigue disponible.',
    { exact: true }
  )).toBeVisible()

  await expect(page.getByRole('button', {
    name: 'Reintentar trazados',
    exact: true,
  })).toHaveCount(0)

  expect(consultasTrazados.length).toBeGreaterThan(0)
  expect(consultasTrazados.every(consulta =>
    consulta.metodo === 'GET'
    && consulta.dia === anterior.dias[0].fecha
  )).toBe(true)

  await page.getByRole('button', {
    name: '← Volver al historial',
    exact: true,
  }).click()

  await expect(page.getByRole('button', {
    name: 'Consultar versión 2',
    exact: true,
  })).toBeVisible()

  await page.getByRole('button', {
    name: '← Volver al viaje actual',
    exact: true,
  }).click()

  await expect(page.getByRole('button', {
    name: 'Historial de versiones',
    exact: true,
  })).toBeFocused()

  await expect(page.getByRole('button', {
    name: 'Visita 1: Visita 1. Ver en el mapa',
    exact: true,
  })).toBeVisible()

  expect(escrituras).toEqual([])
})

test('historial: permite reintentar el listado y la consulta de una versión', async ({ page }) => {
  const versionId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  let intentosListado = 0
  let intentosDetalle = 0

  await page.route('**/api/viajes', route =>
    route.fulfill({ json: [summary] }))

  await page.route(`**/api/viajes/${id}`, route =>
    route.fulfill({ json: trip }))

  await page.route(`**/api/viajes/${id}/trazados`, route =>
    route.fulfill({
      json: { dia: itinerary.dias[0].fecha, tramos: [], reintentarDesde: null },
    }))

  await page.route(`**/api/viajes/${id}/versiones`, route => {
    intentosListado++

    return route.fulfill(intentosListado === 1
      ? {
          status: 503,
          json: { mensaje: 'Fallo temporal del historial de prueba.' },
        }
      : {
          json: [{ id: versionId, version: 1, actual: true }],
        })
  })

  await page.route(`**/api/viajes/${id}/versiones/${versionId}`, route => {
    intentosDetalle++

    return route.fulfill(intentosDetalle === 1
      ? {
          status: 503,
          json: { mensaje: 'Fallo temporal de la versión de prueba.' },
        }
      : {
          json: {
            viajeId: id,
            resumen: { id: versionId, version: 1, actual: true },
            configuracion: config,
            itinerario: itinerary,
          },
        })
  })

  const peticionesTrazados = []

  await page.route(
    `**/api/viajes/${id}/versiones/${versionId}/trazados?*`,
    route => {
      peticionesTrazados.push(route.request().method())

      return route.fulfill(peticionesTrazados.length === 1
        ? {
            status: 503,
            json: { mensaje: 'Fallo temporal de los trazados de prueba.' },
          }
        : {
            json: {
              dia: itinerary.dias[0].fecha,
              tramos: [{
                clave: 'tramo-historico-disponible',
                origenId: 'referencia:inicio',
                destinoId: 'lugar-1',
                estado: 'DISPONIBLE',
                geometria: {
                  coordenadas: [
                    [-0.377, 39.47],
                    [-0.377, 39.471],
                  ],
                  fuente: 'openrouteservice',
                },
              }],
              reintentarDesde: null,
            },
          })
    }
  )

  await open(page, 'viajes')
  await page.getByRole('button', {
    name: 'Abrir itinerario: Valencia de prueba',
    exact: true,
  }).click()

  await page.getByRole('button', {
    name: 'Historial de versiones',
    exact: true,
  }).click()

  await expect(page.getByRole('alert'))
    .toContainText('Fallo temporal del historial de prueba.')

  await page.getByRole('button', {
    name: 'Actualizar historial',
    exact: true,
  }).click()

  await page.getByRole('button', {
    name: 'Consultar versión 1',
    exact: true,
  }).click()

  await expect(page.getByRole('alert'))
    .toContainText('Fallo temporal de la versión de prueba.')

  await expect(page.getByRole('heading', {
    name: 'Tu itinerario en Valencia',
    exact: true,
  })).toHaveCount(0)

  await page.getByRole('button', {
    name: 'Actualizar consulta',
    exact: true,
  }).click()

  await expect(page.getByRole('heading', {
    name: 'Versión 1',
    exact: true,
  })).toBeVisible()

  await expect(page.getByRole('heading', {
    name: 'Tu itinerario en Valencia',
    exact: true,
  })).toBeVisible()

  await expect(page.getByRole('alert')).toHaveCount(0)

  expect(intentosListado).toBe(2)
  expect(intentosDetalle).toBe(2)

  const botonMapa = page.getByRole('button', {
    name: 'Mapa',
    exact: true,
  })

  if (await botonMapa.isVisible()) await botonMapa.click()

  await page.locator('.itinerario-mapa-panel').scrollIntoViewIfNeeded()

  const avisoTrazados = page.getByText(
    'No se ha podido cargar el recorrido. La lista sigue disponible.',
    { exact: true }
  )

  await expect(avisoTrazados).toBeVisible()

  await page.getByRole('button', {
    name: 'Reintentar trazados',
    exact: true,
  }).click()

  await expect(page.locator('.mapa-itinerario-lienzo')).toBeVisible()

  await expect(page.locator(
    '.leaflet-overlay-pane path.leaflet-interactive'
  )).toHaveAttribute('d', /^M.+L/)

  await expect(avisoTrazados).toHaveCount(0)

  await expect(page.getByRole('button', {
    name: 'Reintentar trazados',
    exact: true,
  })).toHaveCount(0)

  expect(peticionesTrazados).toEqual(['GET', 'GET'])
})

test('versiones: cancelar conserva el viaje y confirmar activa la elegida', async ({ page }) => {
  const versionActualId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  const versionAnteriorId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  const actual = structuredClone(trip)
  actual.resumen.revision = 2

  const recuperado = structuredClone(actual)
  recuperado.resumen.revision = 3
  recuperado.itinerario.dias[0].bloques[0].candidato.lugar.nombre =
    'Visita recuperada'

  let activada = false
  const peticionesActivacion = []

  await page.route('**/api/viajes', route =>
    route.fulfill({
      json: [(activada ? recuperado : actual).resumen],
    }))

  await page.route(`**/api/viajes/${id}`, route =>
    route.fulfill({ json: activada ? recuperado : actual }))

  await page.route(`**/api/viajes/${id}/trazados`, route =>
    route.fulfill({
      json: { dia: itinerary.dias[0].fecha, tramos: [], reintentarDesde: null },
    }))

  await page.route(`**/api/viajes/${id}/versiones`, route =>
    route.fulfill({
      json: [
        { id: versionActualId, version: 2, actual: !activada },
        { id: versionAnteriorId, version: 1, actual: activada },
      ],
    }))

  await page.route(`**/api/viajes/${id}/versiones/${versionAnteriorId}`, route =>
    route.fulfill({
      json: {
        viajeId: id,
        resumen: { id: versionAnteriorId, version: 1, actual: activada },
        configuracion: config,
        itinerario: recuperado.itinerario,
      },
    }))

  await page.route(
    `**/api/viajes/${id}/versiones/${versionAnteriorId}/trazados?*`,
    route => route.fulfill({
      json: { dia: itinerary.dias[0].fecha, tramos: [], reintentarDesde: null },
    })
  )

  await page.route(
    `**/api/viajes/${id}/versiones/${versionAnteriorId}/activar`,
    route => {
      peticionesActivacion.push({
        metodo: route.request().method(),
        cuerpo: route.request().postDataJSON(),
      })
      activada = true
      return route.fulfill({ json: { id, revision: 3 } })
    }
  )

  await open(page, 'viajes')

  await page.getByRole('button', {
    name: 'Abrir itinerario: Valencia de prueba',
    exact: true,
  }).click()

  await page.getByRole('button', {
    name: 'Historial de versiones',
    exact: true,
  }).click()

  await page.getByRole('button', {
    name: 'Consultar versión 1',
    exact: true,
  }).click()

  const botonActivar = page.getByRole('button', {
    name: 'Activar esta versión',
    exact: true,
  })
  const dialogo = page.getByRole('dialog', {
    name: '¿Activar la versión 1?',
    exact: true,
  })

  await botonActivar.click()
  await expect(dialogo).toBeVisible()

  await dialogo.getByRole('button', {
    name: 'Cancelar',
    exact: true,
  }).click()

  await expect(dialogo).toHaveCount(0)
  await expect(botonActivar).toBeFocused()
  expect(peticionesActivacion).toEqual([])

  await botonActivar.click()

  await dialogo.getByRole('button', {
    name: 'Activar versión',
    exact: true,
  }).click()

  await expect(page.getByText('Versión 1 activada.', {
    exact: true,
  })).toBeVisible()

  await expect(page.getByRole('button', {
    name: 'Visita 1: Visita recuperada. Ver en el mapa',
    exact: true,
  })).toBeVisible()

  expect(peticionesActivacion).toEqual([
    { metodo: 'POST', cuerpo: { revision: 2 } },
  ])

  await page.getByRole('button', {
    name: 'Historial de versiones',
    exact: true,
  }).click()

  const versiones = page.locator('.historial-versiones-lista > li')
  await expect(versiones).toHaveCount(2)
  await expect(versiones.nth(0)).toContainText('Anterior')
  await expect(versiones.nth(1)).toContainText('Actual')

  await page.getByRole('button', {
    name: 'Consultar versión 1',
    exact: true,
  }).click()

  await expect(page.getByRole('button', {
    name: 'Activar esta versión',
    exact: true,
  })).toHaveCount(0)

  await page.reload()

  await page.getByRole('button', {
    name: 'Abrir itinerario: Valencia de prueba',
    exact: true,
  }).click()

  await expect(page.getByRole('button', {
    name: 'Visita 1: Visita recuperada. Ver en el mapa',
    exact: true,
  })).toBeVisible()

  expect(peticionesActivacion).toHaveLength(1)
})

for (const escenario of [
  'REVISION_ANTIGUA',
  'RECARGA_FALLIDA',
  'RESPUESTA_PERDIDA',
]) {
  test(`versiones: recupera el estado tras ${escenario}`, async ({ page }) => {
    const versionActualId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    const versionAnteriorId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    const actual = structuredClone(trip)
    actual.resumen.revision = 2

    const recuperado = structuredClone(actual)
    recuperado.resumen.revision = 3
    recuperado.itinerario.dias[0].bloques[0].candidato.lugar.nombre =
      'Visita recuperada'

    let activada = false
    let fallarRecarga = false
    let peticionesActivacion = 0

    await page.route('**/api/viajes', route =>
      route.fulfill({
        json: [(activada ? recuperado : actual).resumen],
      }))

    await page.route(`**/api/viajes/${id}`, route => {
      if (fallarRecarga) {
        fallarRecarga = false
        return route.fulfill({
          status: 503,
          json: { mensaje: 'Fallo temporal de lectura.' },
        })
      }

      return route.fulfill({ json: activada ? recuperado : actual })
    })

    await page.route(`**/api/viajes/${id}/trazados`, route =>
      route.fulfill({
        json: { dia: itinerary.dias[0].fecha, tramos: [], reintentarDesde: null },
      }))

    await page.route(`**/api/viajes/${id}/versiones`, route =>
      route.fulfill({
        json: [
          { id: versionActualId, version: 2, actual: !activada },
          { id: versionAnteriorId, version: 1, actual: activada },
        ],
      }))

    await page.route(
      `**/api/viajes/${id}/versiones/${versionAnteriorId}`,
      route => route.fulfill({
        json: {
          viajeId: id,
          resumen: { id: versionAnteriorId, version: 1, actual: activada },
          configuracion: config,
          itinerario: recuperado.itinerario,
        },
      })
    )

    await page.route(
      `**/api/viajes/${id}/versiones/${versionAnteriorId}/trazados?*`,
      route => route.fulfill({
        json: { dia: itinerary.dias[0].fecha, tramos: [], reintentarDesde: null },
      })
    )

    await page.route(
      `**/api/viajes/${id}/versiones/${versionAnteriorId}/activar`,
      route => {
        peticionesActivacion++

        if (escenario === 'REVISION_ANTIGUA') {
          actual.resumen.revision = 3

          return route.fulfill({
            status: 409,
            json: {
              codigo: 'REVISION_DESACTUALIZADA',
              mensaje: 'El viaje ha cambiado.',
            },
          })
        }

        activada = true

        if (escenario === 'RESPUESTA_PERDIDA') {
          return route.abort('failed')
        }

        fallarRecarga = true
        return route.fulfill({ json: { id, revision: 3 } })
      }
    )

    await open(page, 'viajes')

    await page.getByRole('button', {
      name: 'Abrir itinerario: Valencia de prueba',
      exact: true,
    }).click()

    await page.getByRole('button', {
      name: 'Historial de versiones',
      exact: true,
    }).click()

    await page.getByRole('button', {
      name: 'Consultar versión 1',
      exact: true,
    }).click()

    await page.getByRole('button', {
      name: 'Activar esta versión',
      exact: true,
    }).click()

    await page.getByRole('dialog').getByRole('button', {
      name: 'Activar versión',
      exact: true,
    }).click()

    const mensajeEsperado = escenario === 'REVISION_ANTIGUA'
      ? 'El viaje ha cambiado desde que lo abriste.'
      : escenario === 'RECARGA_FALLIDA'
        ? 'La activación está confirmada, pero no hemos podido cargar el viaje actualizado.'
        : 'No hemos podido confirmar la activación.'

    await expect(page.getByRole('alert')).toContainText(mensajeEsperado)

    await expect(page.getByRole('heading', {
      name: 'Mis viajes',
      exact: true,
    })).toBeVisible()

    await expect(page.getByText('Versión 1 activada.', {
      exact: true,
    })).toHaveCount(0)

    expect(peticionesActivacion).toBe(1)

    await page.getByRole('button', {
      name: 'Reintentar carga',
      exact: true,
    }).click()

    await page.getByRole('button', {
      name: 'Abrir itinerario: Valencia de prueba',
      exact: true,
    }).click()

    const nombreVisita = escenario === 'REVISION_ANTIGUA'
      ? 'Visita 1'
      : 'Visita recuperada'

    await expect(page.getByRole('button', {
      name: `Visita 1: ${nombreVisita}. Ver en el mapa`,
      exact: true,
    })).toBeVisible()

    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(peticionesActivacion).toBe(1)
  })
}

// UT37 · Escenario 1: los obligatorios impiden reducir el ritmo.
test('variante relajada: explica la limitación sin retirar obligatorios ni guardar', async ({ page }) => {
  const guardados = []
  await page.route('**/api/viajes', route => route.fulfill({ json: [summary] }))
  await page.route(`**/api/viajes/${id}`, route => route.fulfill({ json: trip }))
  await page.route(`**/api/viajes/${id}/trazados`, route =>
    route.fulfill({ json: { dia: itinerary.dias[0].fecha, tramos: [], reintentarDesde: null } }))
  await page.route(`**/api/viajes/${id}/edicion/**`, route => {
    if (route.request().url().endsWith('/guardar')) guardados.push(route.request().postDataJSON())
    return route.fulfill({ json: {
      viable: false,
      explicacion: 'No se consigue una variante más relajada viable: no hay visitas opcionales que se puedan retirar sin quitar obligatorios. No se ha eliminado ninguna visita y tu itinerario se mantiene sin cambios.',
      motivos: ['El 2027-12-12 solo tiene visitas obligatorias («Visita 1», «Visita 2», «Visita 3»), que no se retiran.'],
      retiradas: [], obligatoriosConservados: ['Visita 1', 'Visita 2', 'Visita 3'],
      ritmoOriginal: config.ritmo, ritmoVariante: config.ritmo, dias: [], propuesta: null,
    } })
  })
  await open(page, 'viajes')
  await page.getByRole('button', { name: 'Abrir itinerario: Valencia de prueba', exact: true }).click()
  await page.getByRole('button', { name: 'Crear versión más relajada', exact: true }).click()
  await expect(page.getByText('No se puede crear una versión más relajada. Tu itinerario no ha cambiado.')).toBeVisible()
  await expect(page.getByText(/solo tiene visitas obligatorias/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Guardar como nueva versión' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Volver al viaje', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Crear versión más relajada', exact: true })).toBeVisible()
  expect(guardados).toEqual([])
})

// UT37 · Escenario 2: hay opcionales; se compara, se guarda como nueva versión y el historial la etiqueta.
test('variante relajada: compara, guarda una nueva versión y conserva el original en el historial', async ({ page }) => {
  let guardada = false
  const peticiones = []
  const variante = structuredClone(editState)
  variante.modificada = true
  variante.dias[0].visitas = variante.dias[0].visitas.slice(0, 2)
  variante.eliminadas = [{ dia: '2027-12-12', visita: editState.dias[0].visitas[2] }]
  variante.propuesta.itinerario.dias[0].bloques = [
    ...itinerary.dias[0].bloques.slice(0, 2),
    { ...itinerary.dias[0].bloques[2], tipo: 'TIEMPO_LIBRE', candidato: null, descripcion: 'Tiempo libre' },
  ]
  const actual = structuredClone(trip)
  await page.route('**/api/viajes', route => route.fulfill({ json: [{ ...summary, revision: guardada ? 2 : 1 }] }))
  await page.route(`**/api/viajes/${id}`, route => route.fulfill({ json: guardada
    ? { ...actual, resumen: { ...summary, revision: 2 }, itinerario: variante.propuesta.itinerario } : actual }))
  await page.route(`**/api/viajes/${id}/trazados`, route =>
    route.fulfill({ json: { dia: itinerary.dias[0].fecha, tramos: [], reintentarDesde: null } }))
  await page.route(`**/api/viajes/${id}/versiones`, route => route.fulfill({ json: guardada
    ? [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', version: 2, actual: true, etiqueta: 'Variante relajada' },
       { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', version: 1, actual: false, etiqueta: null }]
    : [{ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', version: 1, actual: true, etiqueta: null }] }))
  await page.route(`**/api/viajes/${id}/edicion/**`, route => {
    peticiones.push({ url: route.request().url().split('/edicion/')[1], cuerpo: route.request().postDataJSON() })
    if (route.request().url().endsWith('/guardar')) { guardada = true; return route.fulfill({ json: { id, revision: 2 } }) }
    return route.fulfill({ json: {
      viable: true,
      explicacion: 'Variante más relajada: de 3 a 2 visitas y de 0 a 70 minutos de descansos, márgenes y tiempo libre. Se conservan todos los obligatorios. El itinerario original se conserva en el historial de versiones.',
      motivos: [],
      retiradas: [{ dia: '2027-12-12', actividadId: editState.dias[0].visitas[2].actividadId, lugarId: 'lugar-3', nombre: 'Visita 3',
        prioridad: null, minutosLiberados: 60, motivo: 'Visita sin prioridad marcada; es la que más tiempo libera ese día.' }],
      obligatoriosConservados: ['Visita 1'],
      ritmoOriginal: config.ritmo, ritmoVariante: { ...config.ritmo, descansoDuracionMinutos: 25, margenMinutos: 20 },
      dias: [{ fecha: '2027-12-12', visitasOriginal: 3, visitasVariante: 2, minutosDescansoOriginal: 0, minutosDescansoVariante: 70 }],
      propuesta: variante,
    } })
  })
  await open(page, 'viajes')
  await page.getByRole('button', { name: 'Abrir itinerario: Valencia de prueba', exact: true }).click()
  await page.getByRole('button', { name: 'Crear versión más relajada', exact: true }).click()
  await expect(page.locator('.variante-resumen')).toContainText('1 visita menos')
  await expect(page.locator('.variante-resumen')).toContainText('+1 h 10 min')
  await expect(page.locator('.variante-resumen')).toContainText('1 obligatorio conservado')
  await expect(page.locator('.variante-retiradas')).toContainText('Visita 3')
  await expect(page.locator('.variante-retiradas')).toContainText('1 h')
  await expect(page.locator('.variante-retiradas')).not.toContainText('Preferida')
  await page.getByText('Ver comparación por día', { exact: true }).click()
  await expect(page.locator('.variante-tabla')).toContainText('3 → 2')
  await expect(page.locator('.variante-tabla')).toContainText('0 min → 1 h 10 min')
  await expect(page.getByText(/Margen entre actividades: 10 → 20 min/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Visita 3: Visita 3. Ver en el mapa', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Original', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Visita 3: Visita 3. Ver en el mapa', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Guardar como nueva versión', exact: true }).click()
  await expect(page.getByText(/Versión más relajada guardada/)).toBeVisible()
  expect(peticiones.map(p => p.url)).toEqual(['relajar', `${proposalId}/guardar`])
  expect(peticiones[0].cuerpo).toEqual({ revision: 1 })
  await page.getByRole('button', { name: 'Abrir itinerario: Valencia de prueba', exact: true }).click()
  await page.getByRole('button', { name: 'Historial de versiones', exact: true }).click()
  const versiones = page.locator('.historial-versiones-lista > li')
  await expect(versiones).toHaveCount(2)
  await expect(versiones.nth(0)).toContainText('Variante relajada')
  await expect(versiones.nth(0)).toContainText('Actual')
  await expect(versiones.nth(1)).toContainText('Anterior')
  await expect(versiones.nth(1)).not.toContainText('Variante relajada')
})

// UT38 · Escenario 1: no hay mejora viable; se explica y no se anuncia ninguna reducción.
test('menos desplazamientos: sin mejora explica el motivo, no anuncia reducción y mantiene el original', async ({ page }) => {
  const guardados = []
  await page.route('**/api/viajes', route => route.fulfill({ json: [summary] }))
  await page.route(`**/api/viajes/${id}`, route => route.fulfill({ json: trip }))
  await page.route(`**/api/viajes/${id}/trazados`, route =>
    route.fulfill({ json: { dia: itinerary.dias[0].fecha, tramos: [], reintentarDesde: null } }))
  await page.route(`**/api/viajes/${id}/edicion/**`, route => {
    if (route.request().url().endsWith('/guardar')) guardados.push(route.request().postDataJSON())
    return route.fulfill({ json: {
      viable: false,
      explicacion: 'No hay una variante con menos desplazamientos que respete horarios y obligatorios. Tu itinerario se mantiene sin cambios.',
      motivos: ['El 2027-12-12 tiene un orden más cercano, pero incumpliría horarios o la disponibilidad (Esta visita no cabe en el día manteniendo el orden elegido.), así que conserva su orden.'],
      metrosOriginal: 2400, metrosVariante: null, ahorroMetros: null, ahorroPorcentaje: null,
      dias: [], obligatoriosConservados: ['Visita 1'], propuesta: null,
    } })
  })
  await open(page, 'viajes')
  await page.getByRole('button', { name: 'Abrir itinerario: Valencia de prueba', exact: true }).click()
  await page.getByRole('button', { name: 'Crear versión con menos desplazamientos', exact: true }).click()
  await expect(page.getByText(/Tu itinerario se mantiene sin cambios/)).toBeVisible()
  await expect(page.getByText(/incumpliría horarios/)).toBeVisible()
  await expect(page.getByText('Recorrido actual:')).toContainText('2,4 km')
  await expect(page.locator('.variante-resumen')).toHaveCount(0)
  await expect(page.getByText(/menos\)/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Guardar como variante' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Mantener el original', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Crear versión con menos desplazamientos', exact: true })).toBeVisible()
  expect(guardados).toEqual([])
})

// UT38 · Defensa: aunque llegara una respuesta "viable" con un recorrido igual, no se anuncia como reducido.
test('menos desplazamientos: un recorrido igual al original nunca se presenta como reducido', async ({ page }) => {
  await page.route('**/api/viajes', route => route.fulfill({ json: [summary] }))
  await page.route(`**/api/viajes/${id}`, route => route.fulfill({ json: trip }))
  await page.route(`**/api/viajes/${id}/trazados`, route =>
    route.fulfill({ json: { dia: itinerary.dias[0].fecha, tramos: [], reintentarDesde: null } }))
  await page.route(`**/api/viajes/${id}/edicion/**`, route => route.fulfill({ json: {
    viable: true, explicacion: 'Variante con menos desplazamientos', motivos: [],
    metrosOriginal: 2400, metrosVariante: 2400, ahorroMetros: 0, ahorroPorcentaje: 0,
    dias: [], obligatoriosConservados: [], propuesta: { ...structuredClone(editState), modificada: true },
  } }))
  await open(page, 'viajes')
  await page.getByRole('button', { name: 'Abrir itinerario: Valencia de prueba', exact: true }).click()
  await page.getByRole('button', { name: 'Crear versión con menos desplazamientos', exact: true }).click()
  await expect(page.getByText(/La variante recibida no es válida/)).toBeVisible()
  await expect(page.locator('.variante-resumen')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Guardar como variante' })).toHaveCount(0)
})

// UT38 · Escenario 2: hay un recorrido mejorable; se comparan km, se guarda como variante y el historial la etiqueta.
test('menos desplazamientos: compara la distancia, guarda una nueva versión y conserva el original', async ({ page }) => {
  let guardada = false
  const peticiones = []
  const variante = structuredClone(editState)
  variante.modificada = true
  const horario = nombre => ({ nivel: 'AVISO', codigo: 'HORARIO_NO_CONFIRMADO', dia: '2027-12-12', actividadId: null,
    lugarId: nombre, mensaje: `Confirma el horario de «${nombre}» antes de ir.` })
  variante.propuesta.incidencias = [horario('Visita 1'), horario('Visita 2'), horario('Visita 1')]
  variante.propuesta.puedeGuardar = true
  const actual = structuredClone(trip)
  await page.route('**/api/viajes', route => route.fulfill({ json: [{ ...summary, revision: guardada ? 2 : 1 }] }))
  await page.route(`**/api/viajes/${id}`, route => route.fulfill({ json: guardada
    ? { ...actual, resumen: { ...summary, revision: 2 }, itinerario: variante.propuesta.itinerario } : actual }))
  await page.route(`**/api/viajes/${id}/trazados`, route =>
    route.fulfill({ json: { dia: itinerary.dias[0].fecha, tramos: [], reintentarDesde: null } }))
  await page.route(`**/api/viajes/${id}/versiones`, route => route.fulfill({ json: guardada
    ? [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', version: 2, actual: true, etiqueta: 'Menos desplazamientos' },
       { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', version: 1, actual: false, etiqueta: null }]
    : [{ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', version: 1, actual: true, etiqueta: null }] }))
  await page.route(`**/api/viajes/${id}/edicion/**`, route => {
    peticiones.push({ url: route.request().url().split('/edicion/')[1], cuerpo: route.request().postDataJSON() })
    if (route.request().url().endsWith('/guardar')) { guardada = true; return route.fulfill({ json: { id, revision: 2 } }) }
    return route.fulfill({ json: {
      viable: true,
      explicacion: 'Variante con menos desplazamientos: de 4,2 km a 2,6 km a pie (1,6 km menos, un 38 %). Se reordenan las visitas de 1 día sin cambiarlas de día ni cambiar el restaurante. Se respetan los horarios y se conservan todos los obligatorios. El itinerario original se conserva en el historial de versiones.',
      motivos: ['El 13 de diciembre conserva su orden: con el orden más corto, «Visita 4» quedaría fuera de su horario.'],
      metrosOriginal: 4200, metrosVariante: 2600, ahorroMetros: 1600, ahorroPorcentaje: 38,
      dias: [{ fecha: '2027-12-12', metrosOriginal: 4200, metrosVariante: 2600, ordenCambiado: true,
        ordenOriginal: ['Visita 1', 'Visita 3', 'Visita 2'], ordenVariante: ['Visita 1', 'Visita 2', 'Visita 3'] }],
      obligatoriosConservados: ['Visita 1'],
      propuesta: variante,
    } })
  })
  await open(page, 'viajes')
  await page.getByRole('button', { name: 'Abrir itinerario: Valencia de prueba', exact: true }).click()
  await page.getByRole('button', { name: 'Crear versión con menos desplazamientos', exact: true }).click()
  const resumen = page.locator('.variante-resumen')
  await expect(resumen).toContainText('4,2 km')
  await expect(resumen).toContainText('2,6 km')
  await expect(resumen).toContainText('−1,6 km')
  await expect(resumen).toContainText('38 % menos')
  await expect(resumen).toContainText('1 obligatorio conservado')
  // Los horarios sin confirmar se agrupan en un solo aviso, sin duplicados y plegados.
  const avisoHorarios = page.locator('.variante-avisos summary')
  await expect(avisoHorarios).toHaveText('2 sitios tienen el horario sin confirmar. Revísalos antes de ir.')
  await expect(page.getByText('Confirma el horario de', { exact: false })).toHaveCount(0)
  await expect(page.locator('.variante-sin-cambios summary')).toHaveText('1 día mantiene su orden')
  await expect(page.getByText(/quedaría fuera de su horario/)).toBeHidden()
  // Las cifras y los botones van antes que el detalle.
  const guardar = page.getByRole('button', { name: 'Guardar como variante', exact: true })
  await expect(guardar).toBeDisabled()
  const posicionBoton = await guardar.boundingBox()
  const posicionDetalle = await page.locator('.variante-sin-cambios').boundingBox()
  expect(posicionBoton.y).toBeLessThan(posicionDetalle.y)
  await page.getByLabel('He revisado los avisos').check()
  await expect(page.locator('.variante-tabla')).toContainText('4,2 km → 2,6 km')
  await expect(page.locator('.variante-tabla')).toContainText('Visita 1 → Visita 2 → Visita 3')
  await page.getByRole('button', { name: 'Original', exact: true }).click()
  await page.getByRole('button', { name: 'Guardar como variante', exact: true }).click()
  await expect(page.getByText(/Versión con menos desplazamientos guardada/)).toBeVisible()
  expect(peticiones.map(p => p.url)).toEqual(['menos-desplazamientos', `${proposalId}/guardar`])
  expect(peticiones[0].cuerpo).toEqual({ revision: 1 })
  await page.getByRole('button', { name: 'Abrir itinerario: Valencia de prueba', exact: true }).click()
  await page.getByRole('button', { name: 'Historial de versiones', exact: true }).click()
  const versiones = page.locator('.historial-versiones-lista > li')
  await expect(versiones).toHaveCount(2)
  await expect(versiones.nth(0)).toContainText('Menos desplazamientos')
  await expect(versiones.nth(1)).not.toContainText('Menos desplazamientos')
})
