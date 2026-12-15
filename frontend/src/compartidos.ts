import { peticionApi } from './sesion'

export interface EnlaceCompartido {
  id: string; versionId: string; version: number; creadoEn: string; caducaEn: string
  revocadoEn: string | null; activo: boolean; ruta: string | null
}
export interface LugarCompartido { nombre: string; direccion: string | null; latitud: number | null; longitud: number | null }
export interface BloqueCompartido {
  tipo: 'VISITA' | 'COMIDA' | 'TRASLADO' | 'DESCANSO' | 'MARGEN' | 'TIEMPO_LIBRE'
  inicio: string; fin: string; lugar: LugarCompartido | null; pendienteConfirmacion: boolean
}
export interface ItinerarioCompartido {
  destino: string; version: number; dias: { fecha: string; bloques: BloqueCompartido[] }[]
}
function objeto(v: unknown): v is Record<string, unknown> { return typeof v === 'object' && v !== null }
function fecha(v: unknown): v is string { return typeof v === 'string' && Number.isFinite(Date.parse(v)) }
function coordenada(v: unknown, limite: number): boolean { return v === null || typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limite }
function lugar(v: unknown): v is LugarCompartido {
  return objeto(v) && typeof v.nombre === 'string' && (v.direccion === null || typeof v.direccion === 'string')
    && coordenada(v.latitud, 90) && coordenada(v.longitud, 180)
}
function esPlan(v: unknown): v is ItinerarioCompartido {
  return objeto(v) && typeof v.destino === 'string' && Number.isSafeInteger(v.version) && Number(v.version) > 0
    && Array.isArray(v.dias) && v.dias.length > 0 && v.dias.length <= 10 && v.dias.every(d => objeto(d)
      && typeof d.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.fecha) && Array.isArray(d.bloques)
      && d.bloques.every(b => objeto(b) && typeof b.tipo === 'string'
        && ['VISITA', 'COMIDA', 'TRASLADO', 'DESCANSO', 'MARGEN', 'TIEMPO_LIBRE'].includes(b.tipo)
        && fecha(b.inicio) && fecha(b.fin) && (b.lugar === null || lugar(b.lugar)) && typeof b.pendienteConfirmacion === 'boolean'))
}
function esEnlace(v: unknown): v is EnlaceCompartido {
  return objeto(v) && typeof v.id === 'string' && typeof v.versionId === 'string' && Number.isSafeInteger(v.version)
    && fecha(v.creadoEn) && fecha(v.caducaEn) && (v.revocadoEn === null || fecha(v.revocadoEn))
    && typeof v.activo === 'boolean' && (v.ruta === null || typeof v.ruta === 'string' && /^#compartir=[A-Za-z0-9_-]{43}$/.test(v.ruta))
    && (v.activo ? v.ruta !== null : v.ruta === null)
}
async function gestionar(viajeId: string, signal: AbortSignal, metodo = 'GET', cuerpo?: unknown, enlaceId?: string) {
  const respuesta = await peticionApi(`/api/viajes/${encodeURIComponent(viajeId)}/enlaces${enlaceId ? '/' + encodeURIComponent(enlaceId) : ''}`, {
    method: metodo, signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    headers: { Accept: 'application/json', ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  })
  if (metodo === 'DELETE' && respuesta.ok && respuesta.status !== 204) {
    const enlaces = await listarEnlaces(viajeId, signal)
    if (enlaces.some(e => e.id === enlaceId && !e.activo && e.revocadoEn)) return null
    throw new Error('No se ha podido confirmar la revocación. Actualiza los enlaces antes de reintentar.')
  }
  const datos: unknown = respuesta.status === 204 ? null : await respuesta.json().catch(() => null)
  if (!respuesta.ok) throw new Error(objeto(datos) && typeof datos.mensaje === 'string' ? datos.mensaje : 'No se ha podido completar la operación del enlace. Vuelve a consultar su estado.')
  return datos
}
export async function listarEnlaces(viajeId: string, signal: AbortSignal): Promise<EnlaceCompartido[]> {
  const datos = await gestionar(viajeId, signal)
  if (!Array.isArray(datos) || !datos.every(esEnlace)) throw new Error('El listado de enlaces recibido no es válido.')
  return datos
}
export async function crearEnlace(viajeId: string, versionId: string, signal: AbortSignal): Promise<EnlaceCompartido> {
  const datos = await gestionar(viajeId, signal, 'POST', { versionId })
  if (!esEnlace(datos)) throw new Error('No se ha podido confirmar el enlace. Actualiza el listado antes de reintentar.')
  return datos
}
export async function revocarEnlace(viajeId: string, enlaceId: string, signal: AbortSignal) {
  await gestionar(viajeId, signal, 'DELETE', undefined, enlaceId)
}
export class EnlaceNoDisponible extends Error {}
export async function consultarEnlace(token: string, signal: AbortSignal): Promise<ItinerarioCompartido> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new EnlaceNoDisponible('Este enlace no está disponible. Puede haber caducado o haber sido revocado.')
  // La consulta pública no envía cookies ni dispara el flujo de sesión privada.
  const respuesta = await fetch('/api/compartidos/' + encodeURIComponent(token), {
    credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
    headers: { Accept: 'application/json' }, signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
  })
  if (respuesta.status === 404) throw new EnlaceNoDisponible('Este enlace no está disponible. Puede haber caducado o haber sido revocado.')
  if (!respuesta.ok) throw new Error('No hemos podido consultar el itinerario. Vuelve a intentarlo.')
  const datos: unknown = await respuesta.json()
  if (!esPlan(datos)) throw new Error('No hemos podido mostrar este itinerario. Vuelve a intentarlo.')
  return datos
}
export function urlCompartida(ruta: string): string {
  const url = new URL(window.location.href)
  url.search = ''; url.hash = ruta.slice(1)
  return url.href
}
