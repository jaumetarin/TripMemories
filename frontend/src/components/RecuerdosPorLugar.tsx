import { useEffect, useState } from 'react'
import { listarRecuerdosLugar, urlMiniatura } from '../recuerdos'
import type { RecuerdoLugar } from '../recuerdos'

function Miniatura({ recuerdo, revision }: { recuerdo: RecuerdoLugar; revision: number }) {
  const [fallida, setFallida] = useState(false)
  return fallida ? <p role="status">No se pudo cargar la miniatura. Pulsa «Actualizar lugares» para reintentar.</p>
    : <img src={urlMiniatura(recuerdo.foto.id)+'?revision='+revision} alt={recuerdo.foto.nombre} loading="lazy"
      onError={() => setFallida(true)} style={{ width: '100%', maxHeight: '18rem', objectFit: 'contain' }} />
}
export function RecuerdosPorLugar({ onAlbum, activo = true }: { onAlbum: (id: string, fotoId: string) => void; activo?: boolean }) {
  const [recuerdos, setRecuerdos] = useState<RecuerdoLugar[]>([])
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [consulta, setConsulta] = useState(0)
  const [busqueda, setBusqueda] = useState('')
  const [texto, setTexto] = useState('')
  const [pagina, setPagina] = useState(0)
  const [hayMas, setHayMas] = useState(false)
  useEffect(() => {
    if (activo) { setPagina(0); setRecuerdos([]); setConsulta(v => v + 1) }
  }, [activo])
  useEffect(() => {
    if (busqueda.trim() === texto) return
    const temporizador = window.setTimeout(() => { setTexto(busqueda.trim()); setPagina(0); setRecuerdos([]) },300)
    return () => window.clearTimeout(temporizador)
  }, [busqueda,texto])
  useEffect(() => {
    if (!activo) return
    const control = new AbortController()
    setCargando(true); setError('')
    listarRecuerdosLugar(control.signal,texto,pagina).then(datos => {
      if (control.signal.aborted) return
      setHayMas(datos.length === 40)
      setRecuerdos(actual => pagina === 0 ? datos : [...actual,...datos.filter(d => !actual.some(r => r.foto.id === d.foto.id))])
    }).catch(e => { if (!control.signal.aborted) setError(e instanceof Error ? e.message : 'No se pudieron cargar los recuerdos.') })
      .finally(() => { if (!control.signal.aborted) setCargando(false) })
    return () => control.abort()
  }, [consulta,texto,pagina,activo])
  const grupos = new Map<string, RecuerdoLugar[]>()
  for (const recuerdo of recuerdos) {
    const grupo = grupos.get(recuerdo.lugarId) ?? []
    grupo.push(recuerdo); grupos.set(recuerdo.lugarId, grupo)
  }
  return <section aria-label="Recuerdos por lugar">
    <label className="recuerdos-busqueda">Buscar lugar<input type="search" value={busqueda} onChange={e => setBusqueda(e.target.value)} /></label>
    <button className="boton" disabled={cargando} onClick={() => { setPagina(0); setRecuerdos([]); setConsulta(v => v + 1) }}>Actualizar lugares</button>
    {error && <p role="alert">{error}</p>}
    {cargando && <p role="status">Cargando recuerdos por lugar…</p>}
    {!cargando && !error && grupos.size === 0 && <p>{texto ? 'No hay lugares que coincidan con la búsqueda.' : 'Todavía no tienes fotos asociadas a lugares. Puedes añadirles un lugar desde su álbum.'}</p>}
    {Array.from(grupos, ([id, fotos]) => <section key={id}><h2>{fotos[0].nombre}</h2><p>{fotos[0].direccion}</p>
      <ul className="recuerdos-galeria">{fotos.map(r => <li key={r.foto.id}>
        <button className="foto-miniatura" onClick={() => onAlbum(r.albumId,r.foto.id)} aria-label={'Abrir foto '+r.foto.nombre+' de '+r.viajeTitulo}>
          <Miniatura key={r.foto.id+':'+consulta} recuerdo={r} revision={consulta} /><span>{r.foto.nombre}</span>
        </button>
        <p>Viaje: {r.viajeTitulo}</p>
        <button className="boton" onClick={() => onAlbum(r.albumId,r.foto.id)}>Abrir álbum de origen</button>
      </li>)}</ul></section>)}
    {hayMas && <button className="boton" disabled={cargando} onClick={() => error ? setConsulta(v => v + 1) : setPagina(v => v + 1)}>{error ? 'Reintentar página' : 'Cargar más fotos'}</button>}
    <p>Las fotos sin lugar siguen disponibles en sus álbumes.</p>
  </section>
}
