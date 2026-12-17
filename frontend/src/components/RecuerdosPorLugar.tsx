import { Aviso } from './Aviso'
import { useEffect, useRef, useState } from 'react'
import { listarRecuerdosLugar, urlMiniatura } from '../recuerdos'
import type { RecuerdoLugar } from '../recuerdos'

function Miniatura({ recuerdo, revision }: { recuerdo: RecuerdoLugar; revision: number }) {
  const [fallida, setFallida] = useState(false)
  return fallida ? <span className="recuerdo-sin-imagen" role="status">No se pudo cargar la miniatura. Pulsa «Actualizar lugares» para reintentar.</span>
    : <img src={urlMiniatura(recuerdo.foto.id)+'?revision='+revision} alt={recuerdo.foto.nombre} loading="lazy"
      onError={() => setFallida(true)} />
}
export function RecuerdosPorLugar({ onAlbum, activo = true }: { onAlbum: (id: string, fotoId: string) => void; activo?: boolean }) {
  const [recuerdos, setRecuerdos] = useState<RecuerdoLugar[]>([])
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [solicitud, setSolicitud] = useState<{ texto: string; cursor?: string; revision: number }>({ texto: '', revision: 0 })
  const [hayMas, setHayMas] = useState(false)
  const ventana = useRef(0)
  const ultimaSolicitud = useRef<typeof solicitud | null>(null)
  const posicion = useRef<{ y: number; fotoId: string } | null>(null)
  const tarjetas = useRef(new Map<string, HTMLButtonElement>())
  useEffect(() => {
    if (busqueda.trim() === solicitud.texto) return
    const temporizador = window.setTimeout(() => {
      ventana.current = 0; posicion.current = null; setRecuerdos([])
      setSolicitud(actual => ({ texto: busqueda.trim(), revision: actual.revision + 1 }))
    },300)
    return () => window.clearTimeout(temporizador)
  }, [busqueda,solicitud.texto])
  useEffect(() => {
    if (!activo) return
    const control = new AbortController()
    const nueva = ultimaSolicitud.current !== solicitud
    ultimaSolicitud.current = solicitud
    const ampliar = nueva && solicitud.cursor !== undefined
    const objetivo = ampliar ? 40 : Math.max(40,ventana.current)
    async function cargar() {
      setCargando(true); setError('')
      try {
        const datos: RecuerdoLugar[] = []
        let cursor = ampliar ? solicitud.cursor : undefined
        let quedan = false
        do {
          const pagina = await listarRecuerdosLugar(control.signal,solicitud.texto,cursor)
          if (control.signal.aborted) return
          datos.push(...pagina); quedan = pagina.length === 40
          cursor = pagina.at(-1)?.foto.id
        } while (quedan && datos.length < objetivo)
        setHayMas(quedan)
        setRecuerdos(actual => {
          const completos = ampliar ? [...actual,...datos.filter(d => !actual.some(r => r.foto.id === d.foto.id))] : datos
          ventana.current = completos.length
          return completos
        })
        if (!nueva && posicion.current) requestAnimationFrame(() => {
          if (control.signal.aborted || !posicion.current) return
          tarjetas.current.get(posicion.current.fotoId)?.focus({ preventScroll: true })
          window.scrollTo(0,posicion.current.y)
        })
      } catch (e) { if (!control.signal.aborted) setError(e instanceof Error ? e.message : 'No se pudieron cargar los recuerdos.') }
      finally { if (!control.signal.aborted) setCargando(false) }
    }
    void cargar()
    return () => control.abort()
  }, [solicitud,activo])
  function abrir(recuerdo: RecuerdoLugar) {
    posicion.current = { y: window.scrollY, fotoId: recuerdo.foto.id }
    onAlbum(recuerdo.albumId,recuerdo.foto.id)
  }
  const grupos = new Map<string, RecuerdoLugar[]>()
  for (const recuerdo of recuerdos) {
    const grupo = grupos.get(recuerdo.lugarId) ?? []
    grupo.push(recuerdo); grupos.set(recuerdo.lugarId, grupo)
  }
  return <div className="recuerdos-lugares">
    <div className="recuerdos-lugares-controles">
      <label className="recuerdos-busqueda">Buscar lugar<input type="search" maxLength={200} value={busqueda} onChange={e => setBusqueda(e.target.value)} /></label>
      <button className="boton boton-secundario" type="button" disabled={cargando} onClick={() => {
        ventana.current = 0; setRecuerdos([]); setSolicitud(actual => ({ texto: actual.texto, revision: actual.revision + 1 }))
      }}>Actualizar lugares</button>
    </div>
    {error && <Aviso tipo="error">{error}</Aviso>}
    {cargando && <p role="status">Cargando recuerdos por lugar…</p>}
    {!cargando && !error && grupos.size === 0 && <p>{solicitud.texto ? 'No hay lugares que coincidan con la búsqueda.' : 'Todavía no tienes fotos asociadas a lugares. Puedes añadirles un lugar desde su álbum.'}</p>}
    {Array.from(grupos, ([id, fotos]) => <section className="recuerdos-lugar-grupo" key={id}>
      <h2>{fotos[0].nombre}</h2>
      {fotos[0].direccion && <p className="recuerdos-lugar-direccion">{fotos[0].direccion}</p>}
      <ul className="recuerdos-galeria">{fotos.map(r => <li className="recuerdos-lugar-foto" key={r.foto.id}>
        <button className="foto-miniatura" type="button" ref={elemento => { if (elemento) tarjetas.current.set(r.foto.id,elemento); else tarjetas.current.delete(r.foto.id) }}
          onClick={() => abrir(r)} aria-label={'Abrir foto '+r.foto.nombre+' de '+r.viajeTitulo}>
          <Miniatura key={r.foto.id+':'+solicitud.revision} recuerdo={r} revision={solicitud.revision} /><span>{r.foto.nombre}</span>
        </button>
        <div className="recuerdos-lugar-detalle">
          <p>Viaje: {r.viajeTitulo}</p>
          <button className="boton boton-secundario" type="button" onClick={() => abrir(r)}>Abrir álbum de origen</button>
        </div>
      </li>)}</ul>
    </section>)}
    {hayMas && <button className="boton" type="button" disabled={cargando} onClick={() => setSolicitud(actual => error
      ? { ...actual, revision: actual.revision + 1 }
      : { ...actual, cursor: recuerdos.at(-1)?.foto.id, revision: actual.revision + 1 })}>{error ? 'Reintentar página' : 'Cargar más fotos'}</button>}
    <p>Las fotos sin lugar siguen disponibles en sus álbumes.</p>
  </div>
}
