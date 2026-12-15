import { Component, lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { consultarEnlace, EnlaceNoDisponible } from '../compartidos'
import type { BloqueCompartido, ItinerarioCompartido as Plan } from '../compartidos'
import './ItinerarioCompartido.css'

const MapaCompartido = lazy(() => import('../components/MapaCompartido'))
class MapaProtegido extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false }
  static getDerivedStateFromError() { return { error: true } }
  render() { return this.state.error ? <p role="status">No se ha podido mostrar el mapa. Todas las actividades siguen disponibles en la lista.</p> : this.props.children }
}
const tipos: Record<BloqueCompartido['tipo'], string> = { VISITA: 'Visita', COMIDA: 'Comida', TRASLADO: 'Traslado', DESCANSO: 'Descanso', MARGEN: 'Tiempo de margen', TIEMPO_LIBRE: 'Tiempo libre' }
export function ItinerarioCompartido({ token }: { token: string }) {
  const [plan, setPlan] = useState<Plan | null>(null)
  const [error, setError] = useState('')
  const [noDisponible, setNoDisponible] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [consulta, setConsulta] = useState(0)
  const [dia, setDia] = useState(0)
  const [seleccion, setSeleccion] = useState<number | null>(null)
  const mapa = useRef<HTMLElement>(null)
  const tarjetas = useRef(new Map<number, HTMLLIElement>())
  useEffect(() => {
    const metas = ['robots', 'referrer'].map(nombre => {
      let meta = document.querySelector<HTMLMetaElement>(`meta[name="${nombre}"]`)
      const creada = !meta
      if (!meta) { meta = document.createElement('meta'); meta.name = nombre; document.head.append(meta) }
      const previo = meta.content; meta.content = nombre === 'robots' ? 'noindex, nofollow, noarchive' : 'no-referrer'
      return () => { if (creada) meta.remove(); else meta.content = previo }
    })
    return () => metas.forEach(restaurar => restaurar())
  }, [])
  useEffect(() => {
    const actualizar = () => { setPlan(null); setError(''); setNoDisponible(false); setCargando(true); setConsulta(v => v + 1) }
    const visible = () => { if (document.visibilityState === 'visible') actualizar() }
    const restaurada = (e: PageTransitionEvent) => { if (e.persisted) actualizar() }
    window.addEventListener('focus', actualizar); window.addEventListener('pageshow', restaurada); document.addEventListener('visibilitychange', visible)
    return () => { window.removeEventListener('focus', actualizar); window.removeEventListener('pageshow', restaurada); document.removeEventListener('visibilitychange', visible) }
  }, [])
  useEffect(() => {
    const abortar = new AbortController()
    consultarEnlace(token, abortar.signal).then(datos => {
      if (!abortar.signal.aborted) { setPlan(datos); setDia(actual => Math.min(actual, datos.dias.length - 1)) }
    }).catch(e => {
      if (!abortar.signal.aborted) {
        setNoDisponible(e instanceof EnlaceNoDisponible)
        setError(e instanceof Error && e.name === 'Error' ? e.message : 'No hemos podido consultar el itinerario. Comprueba tu conexión y vuelve a intentarlo.')
      }
    }).finally(() => { if (!abortar.signal.aborted) setCargando(false) })
    return () => abortar.abort()
  }, [token, consulta])
  const actual = plan?.dias[dia]
  const lugares = useMemo(() => (actual?.bloques ?? []).flatMap((b, indice) => b.lugar?.latitud != null && b.lugar.longitud != null ? [{ indice, lugar: b.lugar }] : []), [actual])
  const fecha = (v: string) => v.split('-').reverse().join('/')
  return <div className="compartido-publico">
    <header className="compartido-cabecera"><a href={window.location.pathname}>Rute</a><span>Itinerario compartido · Solo lectura</span></header>
    <main className="compartido-contenido">
      <h1>{plan ? `${plan.destino} · Versión ${plan.version}` : 'Itinerario compartido'}</h1>
      <p>Una copia del viaje compartida por su propietario. No incluye fotos, datos privados ni el alojamiento.</p>
      {cargando && <p role="status">Consultando itinerario…</p>}
      {error && <div role="alert"><h2>{noDisponible ? 'Este enlace no está disponible' : 'No se ha podido cargar el itinerario'}</h2><p>{error}</p></div>}
      <button className="boton boton-secundario" disabled={cargando} onClick={() => { setPlan(null); setError(''); setNoDisponible(false); setCargando(true); setConsulta(v => v + 1) }}>Actualizar consulta</button>
      {plan && actual && <>
        <nav className="compartido-dias" aria-label="Días del itinerario">{plan.dias.map((d, indice) => <button key={d.fecha} aria-current={dia === indice ? 'page' : undefined}
          onClick={() => { setDia(indice); setSeleccion(null) }}>Día {indice + 1} · {fecha(d.fecha)}</button>)}</nav>
        <div className="compartido-columnas">
          <section aria-label="Actividades del día"><h2>Plan del {fecha(actual.fecha)}</h2>
            {actual.bloques.length === 0 && <p>No hay actividades programadas para este día.</p>}
            <ol className="compartido-lista">{actual.bloques.map((b, indice) => <li key={indice} ref={elemento => { if (elemento) tarjetas.current.set(indice, elemento); else tarjetas.current.delete(indice) }}
              tabIndex={-1} className={seleccion === indice ? 'compartido-seleccionado' : ''}>
              <span className="compartido-hora">{b.inicio.slice(11, 16)} – {b.fin.slice(11, 16)}</span>
              <h3>{b.lugar?.nombre ?? tipos[b.tipo]}</h3>
              {b.lugar?.direccion && <p>{b.lugar.direccion}</p>}
              {b.pendienteConfirmacion && <p>Confirma el horario y la disponibilidad antes de ir.</p>}
              {b.lugar?.latitud != null && b.lugar.longitud != null && <button className="boton boton-secundario" onClick={() => { setSeleccion(indice); mapa.current?.focus(); mapa.current?.scrollIntoView({ block: 'nearest' }) }}>Ver en el mapa</button>}
            </li>)}</ol>
          </section>
          <aside ref={mapa} tabIndex={-1} aria-label="Mapa del día"><h2>Lugares del día</h2><p>Solo visitas y restaurantes. No se muestran alojamiento ni trazados privados.</p>
            <MapaProtegido key={dia}><Suspense fallback={<p role="status">Cargando mapa…</p>}><MapaCompartido lugares={lugares} seleccion={seleccion} onSeleccion={indice => {
              setSeleccion(indice); tarjetas.current.get(indice)?.focus({ preventScroll: true }); tarjetas.current.get(indice)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
            }} /></Suspense></MapaProtegido>
          </aside>
        </div>
      </>}
    </main>
  </div>
}
