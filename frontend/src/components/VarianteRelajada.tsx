import { useEffect, useRef, useState } from 'react'
import type { ViajeGuardado } from '../viajes'
import type { VarianteRelajada as Variante, VisitaRetirada } from '../edicion'
import { guardarEdicion, solicitarVarianteRelajada } from '../edicion'
import ItinerarioPorDias from './ItinerarioPorDias'
import { Aviso } from './Aviso'
import '../pages/ResultadoItinerario.css'
import './DetalleViaje.css'
import './VarianteRelajada.css'

type Props = { viaje: ViajeGuardado; onCerrar: () => void; onGuardado: () => void }
const formatoFecha = (fecha: string) => fecha.split('-').reverse().join('/')
const prioridades: Record<string, string> = { PREFERIDO: 'Preferida', OBLIGATORIO: 'Obligatoria', EVITADO: 'Evitada' }
const prioridad = (r: VisitaRetirada) => r.prioridad ? prioridades[r.prioridad] : 'Sin prioridad'

/** UT37: muestra la variante más relajada junto al original y solo la guarda si el usuario la confirma. */
export function VarianteRelajada({ viaje, onCerrar, onGuardado }: Props) {
  const [variante, setVariante] = useState<Variante | null>(null)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [aceptarAvisos, setAceptarAvisos] = useState(false)
  const [vista, setVista] = useState<'variante' | 'original'>('variante')
  const [reintento, setReintento] = useState(0)
  const titulo = useRef<HTMLHeadingElement>(null)
  const peticion = useRef<AbortController | null>(null)

  useEffect(() => { titulo.current?.focus() }, [])
  useEffect(() => {
    const controlador = new AbortController()
    setCargando(true); setError(''); setVariante(null)
    solicitarVarianteRelajada(viaje.resumen.id, viaje.resumen.revision, controlador.signal)
      .then(datos => { if (!controlador.signal.aborted) setVariante(datos) })
      .catch(fallo => { if (!controlador.signal.aborted) setError(fallo instanceof Error ? fallo.message : 'No se pudo preparar la variante. El viaje guardado se conserva.') })
      .finally(() => { if (!controlador.signal.aborted) setCargando(false) })
    return () => controlador.abort()
  }, [viaje.resumen.id, viaje.resumen.revision, reintento])
  useEffect(() => () => peticion.current?.abort(), [])

  const pendiente = !!variante?.viable && !guardando
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('rute-edicion-pendiente', { detail: pendiente }))
    const proteger = (evento: BeforeUnloadEvent) => { if (pendiente) { evento.preventDefault(); evento.returnValue = '' } }
    window.addEventListener('beforeunload', proteger)
    return () => { window.removeEventListener('beforeunload', proteger); window.dispatchEvent(new CustomEvent('rute-edicion-pendiente', { detail: false })) }
  }, [pendiente])

  const propuesta = variante?.propuesta ?? null
  const incidencias = propuesta?.propuesta.incidencias ?? []
  const avisos = incidencias.filter(i => i.nivel === 'AVISO')

  async function guardar() {
    if (!propuesta) return
    const controlador = new AbortController()
    peticion.current = controlador
    setGuardando(true); setError('')
    try {
      await guardarEdicion(viaje.resumen.id, propuesta, aceptarAvisos, controlador.signal)
      if (!controlador.signal.aborted) { window.dispatchEvent(new CustomEvent('rute-edicion-pendiente', { detail: false })); onGuardado() }
    } catch (fallo) {
      if (!controlador.signal.aborted) setError(fallo instanceof Error ? fallo.message : 'No se pudo guardar la variante. El viaje original se conserva.')
    } finally {
      if (!controlador.signal.aborted) setGuardando(false)
    }
  }

  return <section className="resultado-itinerario detalle-viaje variante-relajada" aria-labelledby="variante-relajada-titulo" aria-busy={cargando || guardando}>
    <button className="detalle-volver" type="button" disabled={guardando} onClick={onCerrar}>← Volver al viaje</button>
    <p className="antetitulo">MIS VIAJES · MÁS RELAJADO</p>
    <h1 id="variante-relajada-titulo" ref={titulo} tabIndex={-1}>Variante relajada de «{viaje.resumen.titulo}»</h1>
    <p>Reducimos visitas opcionales y ampliamos descansos y márgenes con los datos que ya tienes guardados. Los obligatorios no se retiran y el original no cambia hasta que guardes.</p>

    {cargando && <p role="status">Preparando la variante relajada…</p>}
    {error && <Aviso tipo="error">{error}</Aviso>}
    {error && !variante && <button className="boton boton-secundario" type="button" onClick={() => setReintento(v => v + 1)}>Reintentar</button>}

    {variante && !variante.viable && <>
      <Aviso tipo="informacion">{variante.explicacion}</Aviso>
      {variante.motivos.length > 0 && <ul className="variante-motivos">{variante.motivos.map(m => <li key={m}>{m}</li>)}</ul>}
      {variante.obligatoriosConservados.length > 0 && <p><strong>Obligatorios que se mantienen:</strong> {variante.obligatoriosConservados.join(', ')}</p>}
      <button className="boton boton-acento" type="button" onClick={onCerrar}>Volver al viaje</button>
    </>}

    {variante?.viable && propuesta && <>
      <Aviso tipo="confirmacion">{variante.explicacion}</Aviso>

      <h2>Visitas retiradas</h2>
      <ul className="variante-retiradas">
        {variante.retiradas.map(r => <li key={r.actividadId} className={r.prioridad === 'PREFERIDO' ? 'variante-retirada-preferida' : undefined}>
          <strong>{r.nombre}</strong> · {formatoFecha(r.dia)} · <span className="variante-etiqueta">{prioridad(r)}</span> · libera {r.minutosLiberados} min
          <p>{r.motivo}</p>
        </li>)}
      </ul>
      <p><strong>Obligatorios conservados:</strong> {variante.obligatoriosConservados.length ? variante.obligatoriosConservados.join(', ') : 'este viaje no tiene visitas obligatorias'}.</p>

      <h2>Comparación con el original</h2>
      <div className="variante-tabla-contenedor">
        <table className="variante-tabla">
          <thead><tr><th scope="col">Día</th><th scope="col">Visitas (original → variante)</th><th scope="col">Descanso, márgenes y tiempo libre</th></tr></thead>
          <tbody>{variante.dias.map(d => <tr key={d.fecha}>
            <th scope="row">{formatoFecha(d.fecha)}</th>
            <td>{d.visitasOriginal} → {d.visitasVariante}</td>
            <td>{d.minutosDescansoOriginal} → {d.minutosDescansoVariante} min</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p>Margen entre actividades: {variante.ritmoOriginal.margenMinutos} → {variante.ritmoVariante.margenMinutos} min · Descanso: {variante.ritmoOriginal.descansoDuracionMinutos} → {variante.ritmoVariante.descansoDuracionMinutos} min</p>

      {avisos.length > 0 && <div className="variante-avisos">
        <h2>Avisos de la variante</h2>
        <ul>{avisos.map((a, i) => <li key={i}>{a.mensaje}</li>)}</ul>
        <label><input type="checkbox" checked={aceptarAvisos} onChange={e => setAceptarAvisos(e.target.checked)} disabled={guardando} /> He leído los avisos y quiero guardar la variante</label>
      </div>}

      <div className="variante-acciones">
        <button className="boton boton-acento" type="button" disabled={guardando || !propuesta.propuesta.puedeGuardar || avisos.length > 0 && !aceptarAvisos}
          onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar variante como nueva versión'}</button>
        <button className="boton boton-secundario" type="button" disabled={guardando} onClick={onCerrar}>Descartar</button>
      </div>
      <nav className="resultado-vistas" aria-label="Comparar versiones">
        <button type="button" aria-current={vista === 'variante' ? 'page' : undefined} onClick={() => setVista('variante')}>Variante relajada</button>
        <button type="button" aria-current={vista === 'original' ? 'page' : undefined} onClick={() => setVista('original')}>Original</button>
      </nav>
      {vista === 'variante'
        ? <ItinerarioPorDias key="variante" estiloRute itinerario={propuesta.propuesta.itinerario} configuracion={viaje.configuracion} />
        : <ItinerarioPorDias key="original" estiloRute itinerario={viaje.itinerario} configuracion={viaje.configuracion}
            origenTrazados={{ tipo: 'viaje', id: viaje.resumen.id, revision: viaje.resumen.revision }} />}

    </>}
  </section>
}
