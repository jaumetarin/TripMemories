import { test, expect } from '@playwright/test'
import {catalog,id} from './data.js'
const album={id,viajeId:id,titulo:'Álbum Valencia',viajeTitulo:'Vacaciones en Valencia',destino:'Valencia',fechaInicio:null,fechaFin:null,fotos:1,portadaId:null,viajeEliminado:false,eliminando:false}
const foto={id:'33333333-3333-4333-8333-333333333333',nombre:'foto-de-vacaciones.png',mime:'image/png',bytesOriginal:100,bytesMiniatura:50,ancho:10,alto:10,estado:'DISPONIBLE',subidaEn:'2026-01-01T10:00:00Z'}
test.beforeEach(async({page})=>{
 await page.route(/https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort())
 await page.route('**/api/**',r=>r.fulfill({status:501,json:{mensaje:'API sin configurar'}}))
 await page.route('**/api/auth/sesion',r=>r.fulfill({json:{id,nombre:'Prueba',correo:'prueba@example.test'}}))
 await page.route('**/api/auth/csrf',r=>r.fulfill({json:{token:'csrf',cabecera:'X-CSRF-TOKEN'}}))
 await page.route('**/api/lugares/buscar',r=>r.fulfill({json:catalog}))
 await page.route('**/api/planes/oferta',r=>r.fulfill({json:[{plan:'FREE',generacionesMes:5,generacionesHora:3,cuotaBytes:524288000},{plan:'PREMIUM',generacionesMes:20,generacionesHora:5,cuotaBytes:2147483648}]}))
 await page.route('**/api/planes/actual',r=>r.fulfill({json:{plan:'FREE',generacionesMes:5,generacionesHora:3,cuotaBytes:524288000,demoHabilitada:false}}))
 await page.route('**/api/albumes',r=>r.fulfill({json:[album]}))
 await page.route('**/api/albumes/'+id,r=>r.fulfill({json:{album,fotos:[foto],bytesUsados:150,limites:{formatos:['image/png'],maxArchivoBytes:1000000,maxFotosAlbum:100,cuotaBytes:10000000,maxPixeles:1000000}}}))
 await page.route('**/api/fotos/*/**',r=>r.fulfill({path:'public/brand/bird.png',contentType:'image/png'}))
})
async function sinDesbordamiento(page){
 await page.evaluate(()=>document.fonts.ready)
 const fuera=await page.locator('body').evaluate(body=>[...body.querySelectorAll('*')].filter(e=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>0&&s.position!=='absolute'&&s.position!=='fixed'&&s.visibility!=='hidden'&&r.right>innerWidth+2&&r.left>=0}).map(e=>e.className).slice(0,12))
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),JSON.stringify(fuera)).toBeLessThanOrEqual(1)
}
for(const width of [320,390,768]) test(`UT50: pantallas esenciales sin desbordamiento a ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:844})
 for(const screen of ['app','registro','login','crear-nuevo','lugares','ruta','planes','recuerdos']){
  await page.goto(screen === 'app' ? '/' : `/tests/browser/harness.html?screen=${screen}`)
  await expect(page.getByRole('heading').first()).toBeVisible()
  await sinDesbordamiento(page)
  if(screen==='crear-nuevo' && width <= 390) {
   const fechas=page.locator('.destino-fechas-campos input[type=text]');
   for(const entrada of await fechas.all()) expect(await entrada.evaluate(e=>parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);
   for(const entrada of await fechas.all()) expect((await entrada.boundingBox()).width).toBeGreaterThan(200);
   if(width===320) await page.screenshot({path:test.info().outputPath('ut50-320.png'),fullPage:true});
  }
 }
 await page.getByRole('button',{name:'Abrir álbum de Vacaciones en Valencia'}).click()
 await expect(page.getByRole('heading',{name:'Álbum Valencia',exact:true})).toBeVisible()
 await sinDesbordamiento(page)
 await page.getByRole('button',{name:'Abrir foto foto-de-vacaciones.png'}).click()
 await expect(page.getByRole('dialog')).toBeVisible()
 await sinDesbordamiento(page)
})

for(const width of [320,390,768]) test(`UT50: ruta pública y resultado de pago a ${width}px`, async({page})=>{
 await page.setViewportSize({width,height:844})
 const token='a'.repeat(43)
 await page.route('**/api/compartidos/**',r=>r.fulfill({json:{destino:'Valencia',version:1,dias:[{fecha:'2027-02-01',bloques:[{tipo:'VISITA',inicio:'2027-02-01T10:00',fin:'2027-02-01T11:00',lugar:{nombre:'Museo público',direccion:'Dirección pública',latitud:39.47,longitud:-.37},pendienteConfirmacion:true}]}]}}))
 await page.goto('/#compartir='+token)
 await expect(page.getByText('Museo público',{exact:true})).toBeVisible()
 await sinDesbordamiento(page)
 await page.goto('/?pago=cancelado')
 await expect(page.getByRole('heading',{name:'Pago cancelado'})).toBeVisible()
 await sinDesbordamiento(page)
})
test('UT50: carga de lugares utilizable en móvil estrecho',async({page})=>{
 await page.setViewportSize({width:320,height:568})
 let liberar
 const espera=new Promise(r=>liberar=r)
 await page.route('**/api/lugares/buscar',async r=>{await espera; await r.fulfill({json:catalog})})
 await page.goto('/tests/browser/harness.html?screen=lugares')
 await expect(page.getByRole('heading',{name:'Encontrando lugares'})).toBeVisible()
 await sinDesbordamiento(page)
 liberar()
 await expect(page.getByLabel('Preferencia para Visita 1')).toBeVisible()
 await page.getByRole('button',{name:'Mapa',exact:true}).click()
 await page.getByRole('button',{name:'Lista',exact:true}).click()
 await expect(page.getByLabel('Preferencia para Visita 1')).toBeVisible()
})
