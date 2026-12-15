import { useEffect, useState } from 'react'
import { listarRecuerdosLugar, urlMiniatura } from '../recuerdos'
import type { RecuerdoLugar } from '../recuerdos'

export function RecuerdosPorLugar({ onAlbum }: { onAlbum: (id: string) => void }) {
  const [recuerdos, setRecuerdos] = useState<RecuerdoLugar[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [consulta, setConsulta] = useState(0)
  const [busqueda, setBusqueda] = useState('')
  useEffect(() => {
    const control = new AbortController()
    setCargando(true); setError(''); setRecuerdos([])
    listarRecuerdosLugar(control.signal).then(datos => { if (!control.signal.aborted) setRecuerdos(datos) })
      .catch(e => { if (!control.signal.aborted) setError(e instanceof Error ? e.message : 'No se pudieron cargar los recuerdos.') })
      .finally(() => { if (!control.signal.aborted) setCargando(false) })
    return () => control.abort()
  }, [consulta])
  const grupos = new Map<string, RecuerdoLugar[]>()
  const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim()
  for (const recuerdo of recuerdos) {
    if (!normalizar(recuerdo.nombre + ' ' + (recuerdo.direccion ?? '')).includes(normalizar(busqueda))) continue
    const grupo = grupos.get(recuerdo.lugarId) ?? []
    grupo.push(recuerdo); grupos.set(recuerdo.lugarId, grupo)
  }
  return <section aria-label="Recuerdos por lugar">
    <label className="recuerdos-busqueda">Buscar lugar<input type="search" value={busqueda} onChange={e => setBusqueda(e.target.value)} /></label>
    <button className="boton" disabled={cargando} onClick={() => setConsulta(v => v + 1)}>Actualizar lugares</button>
    {cargando ? <p role="status">Cargando recuerdos por lugar…</p> : error ? <p role="alert">{error}</p> : grupos.size === 0
      ? <p>{recuerdos.length ? 'No hay lugares que coincidan con la búsqueda.' : 'Todavía no tienes fotos asociadas a lugares. Puedes añadirles un lugar desde su álbum.'}</p>
      : Array.from(grupos, ([id, fotos]) => <section key={id}><h2>{fotos[0].nombre}</h2><p>{fotos[0].direccion}</p>
        <ul className="recuerdos-galeria">{fotos.map(r => <li key={r.foto.id}>
          <img src={urlMiniatura(r.foto.id)} alt={r.foto.nombre} loading="lazy" style={{ width: '100%', maxHeight: '18rem', objectFit: 'contain' }} />
          <p>{r.foto.nombre}</p><p>Viaje: {r.viajeTitulo}</p>
          <button className="boton" onClick={() => onAlbum(r.albumId)}>Abrir álbum de origen</button>
        </li>)}</ul></section>)}
    <p>Las fotos sin lugar siguen disponibles en sus álbumes.</p>
  </section>
}
