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

function esEstadoSuscripcion(dato: unknown): dato is EstadoSuscripcion {
  if (typeof dato !== 'object' || dato === null) return false
  const e = dato as Record<string, unknown>
  return typeof e.pagosHabilitados === 'boolean'
    && (e.planEfectivo === 'FREE' || e.planEfectivo === 'PREMIUM')
    && typeof e.estado === 'string'
    && typeof e.enPeriodoGracia === 'boolean'
    && typeof e.cancelaAlFinPeriodo === 'boolean'
    && (e.finPeriodoActual === null || typeof e.finPeriodoActual === 'string')
    && (e.graciaHasta === null || typeof e.graciaHasta === 'string')
    && typeof e.tienePortal === 'boolean'
}

export function formatearFechaSuscripcion(iso: string | null): string | null {
  if (!iso) return null
  const fecha = new Date(iso)
  return Number.isNaN(fecha.getTime()) ? null : fecha.toLocaleDateString('es-ES')
}

export async function consultarSuscripcion(signal: AbortSignal): Promise<EstadoSuscripcion | null> {
  const respuesta = await fetch('/api/suscripciones/estado', {
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  })
  if (!respuesta.ok) return null
  const datos: unknown = await respuesta.json().catch(() => null)
  return esEstadoSuscripcion(datos) ? datos : null
}

export async function abrirStripe(destino: 'checkout' | 'portal') {
  const respuesta = await peticionApi(`/api/suscripciones/${destino}`, { method: 'POST', signal: AbortSignal.timeout(20000) })
  const datos = await respuesta.json().catch(() => null)
  const url = destino === 'checkout' ? datos?.checkoutUrl : datos?.portalUrl
  if (!respuesta.ok || typeof url !== 'string') {
    throw new Error(typeof datos?.mensaje === 'string' ? datos.mensaje : 'No se ha podido abrir Stripe. Vuelve a intentarlo.')
  }
  let destinoUrl: URL
  try {
    destinoUrl = new URL(url)
  } catch {
    throw new Error('Stripe ha devuelto una dirección de redirección no válida.')
  }
  if (destinoUrl.protocol !== 'https:') {
    throw new Error('Stripe ha devuelto una dirección de redirección no segura.')
  }
  window.location.assign(destinoUrl.href)
}
