import { useEffect, useRef, useState } from 'react'
import { crearEnlace, listarEnlaces, revocarEnlace, urlCompartida } from '../compartidos'
import type { EnlaceCompartido } from '../compartidos'
import { listarVersionesViaje } from '../viajes'
import type { ResumenVersionItinerario } from '../viajes'
import { Aviso } from './Aviso'
import { useConfirmacion } from './useConfirmacion'
import './CompartirViaje.css'

export function CompartirViaje({ viajeId, onVolver }: { viajeId: string; onVolver: () => void }) {
  const [versiones, setVersiones] = useState<ResumenVersionItinerario[]>([])
  const [enlaces, setEnlaces] = useState<EnlaceCompartido[]>([])
  const [seleccion, setSeleccion] = useState('')
  const [cargando, setCargando] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [consulta, setConsulta] = useState(0)
  const [ahora, setAhora] = useState(Date.now)
  const accion = useRef(false)
  const controlador = useRef<AbortController | null>(null)
  const confirmacion = useConfirmacion()
  useEffect(() => () => controlador.current?.abort(), [])
  useEffect(() => {
    const temporizador = window.setInterval(() => setAhora(Date.now()), 1000)
    return () => window.clearInterval(temporizador)
  }, [])
  useEffect(() => {
    const abortar = new AbortController()
    Promise.all([listarVersionesViaje(viajeId, abortar.signal), listarEnlaces(viajeId, abortar.signal)])
      .then(([versiones, enlaces]) => {
        if (abortar.signal.aborted) return
        setVersiones(versiones); setEnlaces(enlaces)
        setSeleccion(anterior => versiones.some(v => v.id === anterior) ? anterior : (versiones.find(v => v.actual)?.id ?? versiones[0]?.id ?? ''))
      }).catch(e => { if (!abortar.signal.aborted) setError(e instanceof Error ? e.message : 'No se han podido consultar los enlaces.') })
      .finally(() => { if (!abortar.signal.aborted) setCargando(false) })
    return () => abortar.abort()
  }, [viajeId, consulta])

  async function operar(enlace?: EnlaceCompartido) {
    if (accion.current || cargando || !seleccion) return
    accion.current = true
    try {
      if (enlace && !await confirmacion.pedir({ titulo: '¿Revocar este enlace?', mensaje: 'Dejará de permitir nuevas consultas. Tu viaje y sus versiones se conservarán.', accion: 'Revocar enlace', destructiva: true })) return
      setOcupado(true); setError(''); setMensaje('')
      const abortar = new AbortController(); controlador.current = abortar
      if (enlace) {
        await revocarEnlace(viajeId, enlace.id, abortar.signal)
        if (!abortar.signal.aborted) {
          setEnlaces(actuales => actuales.map(e => e.id === enlace.id ? { ...e, activo: false, ruta: null, revocadoEn: new Date().toISOString() } : e))
          setMensaje('Enlace revocado. Tu viaje sigue disponible en tu cuenta.')
        }
      } else {
        const nuevo = await crearEnlace(viajeId, seleccion, abortar.signal)
        if (!abortar.signal.aborted) {
          setEnlaces(actuales => [nuevo, ...actuales.filter(e => e.id !== nuevo.id)])
          setMensaje('Enlace preparado. Puedes copiarlo y enviarlo.')
        }
      }
    } catch (e) {
      if (!controlador.current?.signal.aborted) setError(e instanceof Error ? e.message : 'No se ha confirmado la operación. Actualiza el listado.')
    } finally { accion.current = false; if (!controlador.current?.signal.aborted) setOcupado(false) }
  }
  async function copiar(ruta: string) {
    try { await navigator.clipboard.writeText(urlCompartida(ruta)); setMensaje('Enlace copiado.'); setError('') }
    catch { setError('No se ha podido copiar. Selecciona la dirección del enlace y cópiala manualmente.') }
  }
  const fecha = (v: string) => new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(v))
  return <section className="compartir-viaje" aria-labelledby="compartir-titulo">
    {confirmacion.dialogo}
    <button className="boton boton-secundario" disabled={ocupado} onClick={onVolver}>← Volver al viaje</button>
    <h2 id="compartir-titulo">Compartir itinerario</h2>
    <p>Comparte una versión de tu viaje durante 30 días. Quien tenga el enlace podrá consultar sus días, visitas y mapa, sin editarlo.</p>
    <div className="compartir-privacidad"><strong>Tu información privada se queda contigo.</strong>
      <p>No se comparten fotos, álbumes, datos de cuenta, alojamiento ni trayectos que permitan localizarlo. Los cambios posteriores del viaje no modificarán esta copia.</p></div>
    {error && <Aviso tipo="error">{error}</Aviso>}
    {mensaje && <p role="status">{mensaje}</p>}
    {cargando ? <p role="status">Consultando versiones y enlaces…</p> : <>
      <label htmlFor="version-compartida">Versión que quieres compartir</label>
      <select id="version-compartida" value={seleccion} onChange={e => setSeleccion(e.target.value)} disabled={ocupado}>
        {versiones.map(v => <option key={v.id} value={v.id}>Versión {v.version}{v.actual ? ' · Actual' : ''}{v.etiqueta ? ` · ${v.etiqueta}` : ''}</option>)}
      </select>
      <div className="compartir-acciones"><button className="boton boton-acento" disabled={ocupado || !seleccion} onClick={() => void operar()}>{ocupado ? 'Procesando…' : 'Crear o consultar enlace'}</button>
        <button className="boton boton-secundario" disabled={ocupado} onClick={() => { setMensaje(''); setError(''); setCargando(true); setConsulta(v => v + 1) }}>Actualizar enlaces</button></div>
      <h3>Enlaces de este viaje</h3>
      {enlaces.length === 0 && <p>Todavía no has compartido ninguna versión.</p>}
      <ul className="compartir-enlaces">{enlaces.map(e => {
        const caducado = Date.parse(e.caducaEn) <= ahora
        const activo = e.activo && !caducado
        return <li key={e.id}>
          <strong>Versión {e.version}</strong> <span>{caducado ? 'Caducado' : e.revocadoEn ? 'Revocado' : 'Activo'}</span>
          <p>Creado: {fecha(e.creadoEn)} · Caduca: {fecha(e.caducaEn)}</p>
          {activo && e.ruta && <>
            <label htmlFor={'enlace-' + e.id}>Dirección para compartir la versión {e.version}</label>
            <input id={'enlace-' + e.id} value={urlCompartida(e.ruta)} readOnly onFocus={evento => evento.currentTarget.select()} />
            <div className="compartir-acciones"><button className="boton boton-secundario" onClick={() => void copiar(e.ruta!)}>Copiar enlace</button>
              <a className="boton boton-secundario" href={urlCompartida(e.ruta)} target="_blank" rel="noopener noreferrer">Abrir vista pública</a>
              <button className="boton boton-secundario" disabled={ocupado} onClick={() => void operar(e)}>Revocar enlace</button></div>
          </>}
        </li>
      })}</ul>
    </>}
  </section>
}
