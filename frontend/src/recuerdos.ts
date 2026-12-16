import { peticionApi } from './sesion'

export interface Album {
  id: string; viajeId: string; titulo: string; viajeTitulo: string; destino: string
  fechaInicio: string | null; fechaFin: string | null; fotos: number; portadaId: string | null; viajeEliminado: boolean; eliminando: boolean
}
export interface Foto {
  id: string; nombre: string; mime: string; bytesOriginal: number; bytesMiniatura: number
  ancho: number; alto: number; estado: 'PENDIENTE' | 'DISPONIBLE' | 'ERROR' | 'ELIMINANDO'; subidaEn: string; revisionLugar?: number; lugar?: { nombre: string; direccion: string | null; id?: string | null } | null
}
export interface ContenidoAlbum {
  album: Album; fotos: Foto[]; bytesUsados: number
  limites: { formatos: string[]; maxArchivoBytes: number; maxFotosAlbum: number; cuotaBytes: number; maxPixeles: number }
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function objeto(x: unknown): x is Record<string, unknown> { return typeof x === 'object' && x !== null }
function esId(x: unknown): x is string { return typeof x === 'string' && uuid.test(x) }
function numero(x: unknown): x is number { return typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 }
function esAlbum(x: unknown): x is Album {
  return objeto(x) && esId(x.id) && esId(x.viajeId) && typeof x.titulo === 'string' && typeof x.viajeTitulo === 'string'
    && typeof x.destino === 'string' && numero(x.fotos) && (x.portadaId === null || esId(x.portadaId))
    && typeof x.viajeEliminado === 'boolean' && typeof x.eliminando === 'boolean'
    && (x.fechaInicio === null || typeof x.fechaInicio === 'string') && (x.fechaFin === null || typeof x.fechaFin === 'string')
}
function esFoto(x: unknown): x is Foto {
  return objeto(x) && esId(x.id) && typeof x.nombre === 'string' && ['image/jpeg','image/png'].includes(String(x.mime))
    && (x.lugar == null || objeto(x.lugar) && typeof x.lugar.nombre === 'string'
      && (x.lugar.direccion === null || typeof x.lugar.direccion === 'string'))
    && (x.revisionLugar === undefined || numero(x.revisionLugar))
    && numero(x.bytesOriginal) && numero(x.bytesMiniatura) && numero(x.ancho) && numero(x.alto)
    && ['PENDIENTE','DISPONIBLE','ERROR','ELIMINANDO'].includes(String(x.estado)) && typeof x.subidaEn === 'string'
}
async function leer(respuesta: Response): Promise<unknown> {
  const datos: unknown = await respuesta.json().catch(() => null)
  if (!respuesta.ok) throw new Error(objeto(datos) && typeof datos.mensaje === 'string' ? datos.mensaje
    : 'No hemos podido confirmar la operación. Actualiza el álbum antes de reintentar.')
  return datos
}
export const urlMiniatura = (id: string) => `/api/fotos/${encodeURIComponent(id)}/miniatura`
export const urlOriginal = (id: string) => `/api/fotos/${encodeURIComponent(id)}/contenido`
export function megabytes(bytes: number) { return new Intl.NumberFormat('es-ES',{ maximumFractionDigits: 1 }).format(bytes / 1048576) + ' MB' }
export async function listarAlbumes(signal: AbortSignal): Promise<Album[]> {
  const datos = await leer(await peticionApi('/api/albumes',{ signal }))
  if (!Array.isArray(datos) || !datos.every(esAlbum)) throw new Error('El listado de álbumes recibido no es válido.')
  return datos
}
export async function abrirAlbum(id: string, signal: AbortSignal): Promise<ContenidoAlbum> {
  const datos = await leer(await peticionApi(`/api/albumes/${encodeURIComponent(id)}`,{ signal }))
  if (!objeto(datos) || !esAlbum(datos.album) || !Array.isArray(datos.fotos) || !datos.fotos.every(esFoto)
    || !numero(datos.bytesUsados) || !objeto(datos.limites) || !Array.isArray(datos.limites.formatos)
    || !datos.limites.formatos.every(f => typeof f === 'string') || !numero(datos.limites.maxArchivoBytes)
    || !numero(datos.limites.maxFotosAlbum) || !numero(datos.limites.cuotaBytes) || !numero(datos.limites.maxPixeles))
    throw new Error('El álbum recibido no es válido.')
  return datos as unknown as ContenidoAlbum
}
export async function subirFoto(albumId: string, foto: File, signal: AbortSignal): Promise<Foto> {
  const cuerpo = new FormData(); cuerpo.append('foto',foto)
  const datos = await leer(await peticionApi(`/api/albumes/${encodeURIComponent(albumId)}/fotos`,{ method:'POST', body:cuerpo, signal }))
  if (!esFoto(datos) || datos.estado !== 'DISPONIBLE') throw new Error('La subida no está confirmada. Actualiza el álbum para comprobar su estado.')
  return datos
}
export async function eliminarAlbum(id: string, signal: AbortSignal): Promise<void> {
  const respuesta = await peticionApi(`/api/albumes/${encodeURIComponent(id)}`,{ method:'DELETE', signal })
  if (!respuesta.ok) await leer(respuesta)
}
export async function eliminarFoto(id: string, signal: AbortSignal): Promise<void> {
  const respuesta = await peticionApi(`/api/fotos/${encodeURIComponent(id)}`,{ method:'DELETE', signal })
  if (!respuesta.ok) await leer(respuesta)
}
export async function descargarFoto(foto: Foto, signal: AbortSignal): Promise<void> {
  const respuesta = await peticionApi(`/api/fotos/${encodeURIComponent(foto.id)}/descargar`,{ signal })
  if (!respuesta.ok) { await leer(respuesta); return }
  const archivo = await respuesta.blob()
  if (archivo.size !== foto.bytesOriginal || archivo.type !== foto.mime) throw new Error('No se ha recibido la foto completa. Reintenta la descarga.')
  if (signal.aborted) return
  const enlace = document.createElement('a'), url = URL.createObjectURL(archivo)
  enlace.href=url; enlace.download=foto.nombre; enlace.click()
  setTimeout(() => URL.revokeObjectURL(url),1000)
}


export type AccionLugar = { tipo: 'guardar'; lugar: NonNullable<Foto['lugar']> } | { tipo: 'quitar' }
export async function cambiarLugarFoto(id: string, accion: AccionLugar, signal: AbortSignal, revision = 0): Promise<Foto> {
  const lugar = accion.tipo === 'guardar' ? accion.lugar : null
  if (accion.tipo === 'guardar' && !lugar) throw new Error('Selecciona de nuevo el lugar antes de guardar.')
  const datos = await leer(await peticionApi('/api/fotos/' + encodeURIComponent(id) + '/lugar', {
    method: accion.tipo === 'guardar' ? 'PUT' : 'DELETE', signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    headers: { ...(lugar ? { 'Content-Type': 'application/json' } : {}), 'X-Revision-Lugar': String(revision) },
    body: lugar ? JSON.stringify(lugar) : undefined,
  }))
  if (!esFoto(datos) || datos.id !== id || datos.revisionLugar !== revision + 1
    || (lugar ? !datos.lugar || (lugar.id ? datos.lugar.id !== lugar.id
      : datos.lugar.nombre !== lugar.nombre.trim() || datos.lugar.direccion !== lugar.direccion?.trim()) : datos.lugar != null))
    throw new Error('No se ha podido confirmar el lugar. Actualiza el álbum.')
  return datos
}

const solicitudesExternas = new Map<string,string>()

export async function crearViajeExterno(entrada: { titulo: string; destino: string; fechaInicio: string | null; fechaFin: string | null }, signal: AbortSignal, usuarioId: string): Promise<Album> {
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(entrada))))).map(b => b.toString(16).padStart(2,'0')).join('')
  const clave = 'rute-creacion-externa-' + usuarioId + ':' + hash
  let solicitud = solicitudesExternas.get(clave)
  if (!solicitud) {
    try { solicitud = sessionStorage.getItem(clave) ?? undefined } catch { /* Se conserva en memoria cuando el almacenamiento está bloqueado. */ }
    solicitud ??= crypto.randomUUID()
    solicitudesExternas.set(clave,solicitud)
    try { sessionStorage.setItem(clave,solicitud) } catch { /* La creación sigue disponible sin almacenamiento persistente. */ }
  }
  signal.throwIfAborted()
  const datos = await leer(await peticionApi('/api/albumes/externos', {
    method: 'POST', signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]), headers: { 'Content-Type': 'application/json', 'Idempotency-Key': solicitud }, body: JSON.stringify(entrada),
  }))
  if (!esAlbum(datos) || datos.viajeTitulo !== entrada.titulo.trim() || datos.destino !== entrada.destino.trim()) throw new Error('No se pudo confirmar el viaje. Actualiza los álbumes antes de reintentar.')
  solicitudesExternas.delete(clave)
  try { sessionStorage.removeItem(clave) } catch { /* La respuesta ya está confirmada. */ }
  return datos
}

export interface RecuerdoLugar {
  lugarId: string; nombre: string; direccion: string | null; albumId: string; viajeTitulo: string; foto: Foto
}
export async function listarRecuerdosLugar(signal: AbortSignal, texto = '', despues?: string): Promise<RecuerdoLugar[]> {
  const datos = await leer(await peticionApi('/api/recuerdos/lugares?'+new URLSearchParams({ texto, ...(despues ? { despues } : {}) }), { signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]) }))
  if (!Array.isArray(datos) || !datos.every(d => objeto(d) && typeof d.lugarId === 'string'
    && typeof d.nombre === 'string' && (d.direccion === null || typeof d.direccion === 'string')
    && esId(d.albumId) && typeof d.viajeTitulo === 'string' && esFoto(d.foto)))
    throw new Error('No se pudieron consultar los recuerdos por lugar.')
  return datos
}

export async function lugaresDeFotos(signal: AbortSignal, texto = '', despues?: string): Promise<NonNullable<Foto['lugar']>[]> {
  const datos = await leer(await peticionApi('/api/recuerdos/lugares/catalogo?'+new URLSearchParams({ texto, ...(despues ? { despues } : {}) }), { signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]) }))
  if (!Array.isArray(datos) || !datos.every(l => objeto(l) && typeof l.id === 'string' && typeof l.nombre === 'string'
    && (l.direccion === null || typeof l.direccion === 'string'))) throw new Error('No se pudieron consultar tus lugares.')
  return datos
}

export async function consultarFoto(id: string, signal: AbortSignal): Promise<Foto> {
  const datos = await leer(await peticionApi('/api/fotos/'+encodeURIComponent(id), { signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]) }))
  if (!esFoto(datos) || datos.id !== id) throw new Error('No se pudo comprobar el estado de la foto.')
  return datos
}
