import { test, expect } from '@playwright/test'
import { existsSync } from 'node:fs'

// Se sirve dist: detectar recursos ausentes tras excluir los originales del despliegue.
test('producción: fotos, fuentes, marca y pantallas funcionan con los recursos publicados',async({page})=>{
  const missing=[]
  page.on('response',r=>{if(r.status()>=400&&!r.url().includes('/api/'))missing.push(r.url())})
  await page.route('**/api/**',r=>r.fulfill({status:401,json:{}}))
  const free={plan:'FREE',generacionesMes:20,generacionesHora:3,cuotaBytes:104857600}
  await page.route('**/api/planes/oferta',r=>r.fulfill({json:[free,{...free,plan:'PREMIUM'}]}))
  await page.goto('/')
  const images=page.locator('img')
  for(const image of await images.all()) {
    await image.scrollIntoViewIfNeeded()
    await expect.poll(()=>image.evaluate(e=>e.complete&&e.naturalWidth>0)).toBe(true)
  }
  await page.evaluate(()=>document.fonts.ready)
  await page.evaluate(()=>Promise.all([document.fonts.load('16px Onest'),document.fonts.load('16px "Bricolage Grotesque"')]))
  expect(await page.evaluate(()=>document.fonts.check('16px Onest')&&document.fonts.check('16px "Bricolage Grotesque"'))).toBe(true)
  await page.getByRole('button',{name:'Crear viaje',exact:true}).last().click()
  await expect(page.getByRole('heading',{name:'Qué bien verte de nuevo.',exact:true})).toBeVisible()
  await expect.poll(()=>page.locator('.acceso-visual img').evaluate(e=>e.complete&&e.naturalWidth>0)).toBe(true)
  await page.locator('.rute-pie').getByRole('button',{name:'Planes',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Un espacio para cada viaje.',exact:true})).toBeVisible()
  expect(existsSync('dist/images/home/hero.png')).toBe(false)
  expect(existsSync('dist/fonts/onest-400.ttf')).toBe(false)
  expect(existsSync('public/images/home/hero.png')).toBe(true)
  expect(existsSync('public/fonts/onest-400.ttf')).toBe(true)
  expect(missing).toEqual([])
})
