import { useEffect, useRef, useState } from 'react'
import type { ViajeGuardado } from '../viajes'
import type { VarianteDesplazamientos as Variante } from '../edicion'
import { guardarEdicion, solicitarMenosDesplazamientos } from '../edicion'
import ItinerarioPorDias from './ItinerarioPorDias'
import { Aviso } from './Aviso'
import '../pages/ResultadoItinerario.css'
import './DetalleViaje.css'
import './VarianteRelajada.css'

type Props = { viaje: ViajeGuardado; onCerrar: () => void; onGuardado: () => void }
const formatoCorto = (fecha: string) => fecha.split('-').reverse().slice(0, 2).join('/')
function distancia(metros: number) {
  return metros < 1000 ? `${Math.round(metros)} m` : `${(metros / 1000).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
}

/** UT38: muestra la variante con menos desplazamientos junto al original y solo la guarda si el usuario la confirma. */
export function VarianteMenosDesplazamientos({ viaje, onCerrar, onGuardado }: Props) {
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
    solicitarMenosDesplazamientos(viaje.resumen.id, viaje.resumen.revision, controlador.signal)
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
  const avisos = (propuesta?.propuesta.incidencias ?? []).filter(i => i.nivel === 'AVISO')
  // Un solo aviso agrupado y sin duplicados para los horarios sin confirmar; el resto, sin repetir.
  const horarios = [...new Set(avisos.filter(a => a.codigo === 'HORARIO_NO_CONFIRMADO')
    .map(a => /«(.+?)»/.exec(a.mensaje)?.[1] ?? a.mensaje))]
  const otrosAvisos = [...new Set(avisos.filter(a => a.codigo !== 'HORARIO_NO_CONFIRMADO').map(a => a.mensaje))]
  const cambiados = variante?.dias.filter(d => d.ordenCambiado).length ?? 0
  const obligatorios = variante?.obligatoriosConservados ?? []
  // Solo se anuncia una reducción si la variante es viable y realmente recorre menos que el original.
  const reduce = !!variante?.viable && variante.metrosVariante !== null && variante.metrosVariante < variante.metrosOriginal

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

  return <section className="resultado-itinerario detalle-viaje variante-relajada variante-desplazamientos"
    aria-labelledby="variante-desplazamientos-titulo" aria-busy={cargando || guardando}>
    <button className="detalle-volver" type="button" disabled={guardando} onClick={onCerrar}>← Volver al viaje</button>
    <h1 id="variante-desplazamientos-titulo" ref={titulo} tabIndex={-1}>Versión con menos desplazamientos</h1>
    <p>Las visitas se reordenan por cercanía dentro de cada día. Tu itinerario actual no cambia hasta que guardes.</p>

    {cargando && <p role="status">Buscando un recorrido más corto…</p>}
    {error && <Aviso tipo="error">{error}</Aviso>}
    {error && !variante && <button className="boton boton-secundario" type="button" onClick={() => setReintento(v => v + 1)}>Reintentar</button>}

    {variante && !reduce && <>
      <Aviso tipo="informacion">{variante.explicacion}</Aviso>
      <p>Recorrido actual: <strong>{distancia(variante.metrosOriginal)}</strong> a pie.</p>
      {variante.motivos.length > 0 && <ul className="variante-lista">{variante.motivos.map(m => <li key={m}>{m}</li>)}</ul>}
      <button className="boton boton-acento" type="button" onClick={onCerrar}>Mantener el original</button>
    </>}

    {reduce && propuesta && variante.metrosVariante !== null && <>
      <ul className="variante-resumen" aria-label="Resumen de la versión con menos desplazamientos">
        <li><strong>{distancia(variante.metrosOriginal)}</strong> recorrido actual</li>
        <li><strong>{distancia(variante.metrosVariante)}</strong> con la nueva versión</li>
        <li><strong>−{distancia(variante.ahorroMetros ?? 0)}</strong> {variante.ahorroPorcentaje !== null ? `(${variante.ahorroPorcentaje} % menos)` : 'menos'}</li>
        <li><strong>{obligatorios.length}</strong> {obligatorios.length === 1 ? 'obligatorio conservado' : 'obligatorios conservados'}</li>
      </ul>
      <p className="variante-nota">Se reordenan {cambiados === 1 ? '1 día' : `${cambiados} días`} respetando horarios y obligatorios. El original queda en el historial de versiones.</p>

      {avisos.length > 0 && <div className="variante-avisos">
        {horarios.length > 0 && <details>
          <summary>{horarios.length === 1 ? '1 sitio tiene el horario sin confirmar' : `${horarios.length} sitios tienen el horario sin confirmar`}. Revísalos antes de ir.</summary>
          <ul className="variante-lista">{horarios.map(n => <li key={n}>{n}</li>)}</ul>
        </details>}
        {otrosAvisos.length > 0 && <ul className="variante-lista">{otrosAvisos.map(m => <li key={m}>{m}</li>)}</ul>}
        <label><input type="checkbox" checked={aceptarAvisos} onChange={e => setAceptarAvisos(e.target.checked)} disabled={guardando} /> He revisado los avisos</label>
      </div>}

      <div className="variante-acciones">
        <button className="boton boton-acento" type="button" disabled={guardando || !propuesta.propuesta.puedeGuardar || avisos.length > 0 && !aceptarAvisos}
          onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar como variante'}</button>
        <button className="boton boton-secundario" type="button" disabled={guardando} onClick={onCerrar}>Mantener el original</button>
      </div>

      {variante.motivos.length > 0 && <details className="variante-comparacion variante-sin-cambios">
        <summary>{variante.motivos.length === 1 ? '1 día mantiene su orden' : `${variante.motivos.length} días mantienen su orden`}</summary>
        <ul className="variante-lista">{variante.motivos.map(m => <li key={m}>{m}</li>)}</ul>
      </details>}

      <details className="variante-comparacion">
        <summary>Comparación por día</summary>
        <div className="variante-tabla-contenedor">
          <table className="variante-tabla">
            <thead><tr><th scope="col">Día</th><th scope="col">Recorrido</th><th scope="col">Orden de las visitas</th></tr></thead>
            <tbody>{variante.dias.map(d => <tr key={d.fecha}>
              <th scope="row">{formatoCorto(d.fecha)}</th>
              <td>{d.ordenCambiado ? `${distancia(d.metrosOriginal)} → ${distancia(d.metrosVariante)}` : distancia(d.metrosOriginal)}</td>
              <td>{d.ordenCambiado ? d.ordenVariante.join(' → ') : 'Sin cambios'}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </details>

      <nav className="resultado-vistas" aria-label="Comparar versiones">
        <button type="button" aria-current={vista === 'variante' ? 'page' : undefined} onClick={() => setVista('variante')}>Menos desplazamientos</button>
        <button type="button" aria-current={vista === 'original' ? 'page' : undefined} onClick={() => setVista('original')}>Original</button>
      </nav>
      {vista === 'variante'
        ? <ItinerarioPorDias key="variante" estiloRute itinerario={propuesta.propuesta.itinerario} configuracion={viaje.configuracion} />
        : <ItinerarioPorDias key="original" estiloRute itinerario={viaje.itinerario} configuracion={viaje.configuracion}
            origenTrazados={{ tipo: 'viaje', id: viaje.resumen.id, revision: viaje.resumen.revision }} />}
    </>}
  </section>
}
