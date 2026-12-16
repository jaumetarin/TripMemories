import { peticionApi } from './sesion'

export interface EstadoSuscripcion {
  pagosHabilitados: boolean
  planEfectivo: 'FREE' | 'PREMIUM'
  estado: string
  enPeriodoGracia: boolean
  cancelaAlFinPeriodo: boolean
  finPeriodoActual: string | null
  graciaHasta: string | null
  tienePortal: boolean
}

export async function consultarSuscripcion(signal: AbortSignal): Promise<EstadoSuscripcion | null> {
  const respuesta = await fetch('/api/suscripciones/estado', {
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  })
  return respuesta.ok ? respuesta.json() : null
}

export async function abrirStripe(destino: 'checkout' | 'portal') {
  const respuesta = await peticionApi(`/api/suscripciones/${destino}`, { method: 'POST', signal: AbortSignal.timeout(20000) })
  const datos = await respuesta.json().catch(() => null)
  const url = destino === 'checkout' ? datos?.checkoutUrl : datos?.portalUrl
  if (!respuesta.ok || typeof url !== 'string') {
    throw new Error(typeof datos?.mensaje === 'string' ? datos.mensaje : 'No se ha podido abrir Stripe. Vuelve a intentarlo.')
  }
  window.location.assign(url)
}
