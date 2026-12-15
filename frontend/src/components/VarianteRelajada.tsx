import { useEffect, useRef, useState } from 'react'
import type { ViajeGuardado } from '../viajes'
import type { VarianteRelajada as Variante } from '../edicion'
import { guardarEdicion, solicitarVarianteRelajada } from '../edicion'
import ItinerarioPorDias from './ItinerarioPorDias'
import { Aviso } from './Aviso'
import '../pages/ResultadoItinerario.css'
import './DetalleViaje.css'
import './VarianteRelajada.css'

type Props = { viaje: ViajeGuardado; onCerrar: () => void; onGuardado: () => void }
const formatoCorto = (fecha: string) => fecha.split('-').reverse().slice(0, 2).join('/')
function duracion(minutos: number) {
  const horas = Math.floor(minutos / 60), resto = minutos % 60
  return horas === 0 ? `${resto} min` : resto === 0 ? `${horas} h` : `${horas} h ${resto} min`
}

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

  const retiradas = variante?.retiradas ?? []
  const preferidas = retiradas.filter(r => r.prioridad === 'PREFERIDO').length
  const visitasMenos = variante ? variante.dias.reduce((t, d) => t + d.visitasOriginal - d.visitasVariante, 0) : 0
  const descansoMas = variante ? variante.dias.reduce((t, d) => t + d.minutosDescansoVariante - d.minutosDescansoOriginal, 0) : 0
  const ritmoIgual = !!variante && variante.ritmoOriginal.margenMinutos === variante.ritmoVariante.margenMinutos
    && variante.ritmoOriginal.descansoDuracionMinutos === variante.ritmoVariante.descansoDuracionMinutos
  const horarios = avisos.filter(a => a.codigo === 'HORARIO_NO_CONFIRMADO')
  const otrosAvisos = avisos.filter(a => a.codigo !== 'HORARIO_NO_CONFIRMADO')
  const obligatorios = variante?.obligatoriosConservados ?? []

  return <section className="resultado-itinerario detalle-viaje variante-relajada" aria-labelledby="variante-relajada-titulo" aria-busy={cargando || guardando}>
    <button className="detalle-volver" type="button" disabled={guardando} onClick={onCerrar}>← Volver al viaje</button>
    <h1 id="variante-relajada-titulo" ref={titulo} tabIndex={-1}>Versión más relajada</h1>
    <p>Tu itinerario actual no cambia hasta que guardes.</p>

    {cargando && <p role="status">Preparando la versión más relajada…</p>}
    {error && <Aviso tipo="error">{error}</Aviso>}
    {error && !variante && <button className="boton boton-secundario" type="button" onClick={() => setReintento(v => v + 1)}>Reintentar</button>}

    {variante && !variante.viable && <>
      <Aviso tipo="informacion">No se puede crear una versión más relajada. Tu itinerario no ha cambiado.</Aviso>
      {variante.motivos.length > 0 && <ul className="variante-lista">{variante.motivos.map(m => <li key={m}>{m}</li>)}</ul>}
      <button className="boton boton-acento" type="button" onClick={onCerrar}>Volver al viaje</button>
    </>}

    {variante?.viable && propuesta && <>
      <ul className="variante-resumen" aria-label="Resumen de la versión más relajada">
        <li><strong>{visitasMenos}</strong> {visitasMenos === 1 ? 'visita menos' : 'visitas menos'}</li>
        <li><strong>+{duracion(descansoMas)}</strong> de descanso y tiempo libre</li>
        <li><strong>{obligatorios.length}</strong> {obligatorios.length === 1 ? 'obligatorio conservado' : 'obligatorios conservados'}</li>
      </ul>
      {preferidas > 0 && <p className="variante-nota">Se {preferidas === 1 ? 'retira 1 visita preferida' : `retiran ${preferidas} visitas preferidas`} porque ese día no había otras opcionales.</p>}
      {ritmoIgual && <p className="variante-nota">El margen y el descanso no se pudieron ampliar sin provocar conflictos; la mejora viene de retirar visitas.</p>}

      {avisos.length > 0 && <div className="variante-avisos">
        {horarios.length > 0 && <details>
          <summary>{horarios.length === 1 ? '1 lugar con horario sin confirmar' : `${horarios.length} lugares con horario sin confirmar`}</summary>
          <ul className="variante-lista">{horarios.map((a, i) => <li key={i}>{a.mensaje}</li>)}</ul>
        </details>}
        {otrosAvisos.length > 0 && <ul className="variante-lista">{otrosAvisos.map((a, i) => <li key={i}>{a.mensaje}</li>)}</ul>}
        <label><input type="checkbox" checked={aceptarAvisos} onChange={e => setAceptarAvisos(e.target.checked)} disabled={guardando} /> He revisado los avisos</label>
      </div>}

      <div className="variante-acciones">
        <button className="boton boton-acento" type="button" disabled={guardando || !propuesta.propuesta.puedeGuardar || avisos.length > 0 && !aceptarAvisos}
          onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar como nueva versión'}</button>
        <button className="boton boton-secundario" type="button" disabled={guardando} onClick={onCerrar}>Descartar</button>
      </div>

      <h2>Visitas retiradas</h2>
      <ul className="variante-retiradas">
        {retiradas.map(r => <li key={r.actividadId}>
          <span>{formatoCorto(r.dia)}</span> <strong>{r.nombre}</strong> <span>{duracion(r.minutosLiberados)}</span>
          {r.prioridad === 'PREFERIDO' && <span className="variante-etiqueta">Preferida</span>}
        </li>)}
      </ul>

      <details className="variante-comparacion">
        <summary>Ver comparación por día</summary>
        <div className="variante-tabla-contenedor">
          <table className="variante-tabla">
            <thead><tr><th scope="col">Día</th><th scope="col">Visitas</th><th scope="col">Descanso y tiempo libre</th></tr></thead>
            <tbody>{variante.dias.map(d => <tr key={d.fecha}>
              <th scope="row">{formatoCorto(d.fecha)}</th>
              <td>{d.visitasOriginal} → {d.visitasVariante}</td>
              <td>{duracion(d.minutosDescansoOriginal)} → {duracion(d.minutosDescansoVariante)}</td>
            </tr>)}</tbody>
          </table>
        </div>
        {!ritmoIgual && <p>Margen entre actividades: {variante.ritmoOriginal.margenMinutos} → {variante.ritmoVariante.margenMinutos} min · Descanso: {variante.ritmoOriginal.descansoDuracionMinutos} → {variante.ritmoVariante.descansoDuracionMinutos} min</p>}
      </details>

      <nav className="resultado-vistas" aria-label="Comparar versiones">
        <button type="button" aria-current={vista === 'variante' ? 'page' : undefined} onClick={() => setVista('variante')}>Versión más relajada</button>
        <button type="button" aria-current={vista === 'original' ? 'page' : undefined} onClick={() => setVista('original')}>Original</button>
      </nav>
      {vista === 'variante'
        ? <ItinerarioPorDias key="variante" estiloRute itinerario={propuesta.propuesta.itinerario} configuracion={viaje.configuracion} />
        : <ItinerarioPorDias key="original" estiloRute itinerario={viaje.itinerario} configuracion={viaje.configuracion}
            origenTrazados={{ tipo: 'viaje', id: viaje.resumen.id, revision: viaje.resumen.revision }} />}
    </>}
  </section>
}
