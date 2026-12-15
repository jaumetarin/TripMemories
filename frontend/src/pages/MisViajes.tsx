import { useEffect, useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import {
  activarVersionViaje,
  actualizarTitulo,
  ErrorViaje,
  listarViajes,
  obtenerViaje,
} from '../viajes'
import type {
  ResumenVersionItinerario,
  ResumenViaje,
  ViajeGuardado,
} from '../viajes'
import { DetalleViaje } from '../components/DetalleViaje'
import { EditorActividades } from '../components/EditorActividades'
import { VarianteRelajada } from '../components/VarianteRelajada'
import { VarianteMenosDesplazamientos } from '../components/VarianteMenosDesplazamientos'
import { useConfirmacion } from '../components/useConfirmacion'
import { Aviso } from '../components/Aviso'
import { ListaViajes } from '../components/ListaViajes'
import { EliminarViaje } from '../components/EliminarViaje'
import './MisViajes.css'

type Props = { onCrear: () => void; onEditar: (viaje: ViajeGuardado) => void; onVerAlbum: (viajeId: string) => void }
export function MisViajes({ onCrear, onEditar, onVerAlbum }: Props) {
  const confirmacion = useConfirmacion()
  const [lista, setLista] = useState<ResumenViaje[]>([])
  const [cargando, setCargando] = useState(true)
  const [reintento, setReintento] = useState(0)
  const [viaje, setViaje] = useState<ViajeGuardado | null>(null)
  const [titulo, setTitulo] = useState('')
  const [abriendo, setAbriendo] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [editandoActividades, setEditandoActividades] = useState(false)
  const [relajando, setRelajando] = useState(false)
  const [acortando, setAcortando] = useState(false)
  const [eliminando, setEliminando] = useState<ResumenViaje | null>(null)
  const peticion = useRef<AbortController | null>(null)
  const cabecera = useRef<HTMLHeadingElement>(null)
  const errores = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const controlador = new AbortController()
    listarViajes(controlador.signal).then(datos => {
      if (controlador.signal.aborted) return
      setLista(datos)
      setViaje(actual => actual && !datos.some(v => v.id === actual.resumen.id && !v.eliminandoRecuerdos) ? null : actual)
    })
      .catch(fallo => { if (!controlador.signal.aborted) setError(fallo instanceof Error ? fallo.message : 'No se puede consultar Mis viajes.') })
      .finally(() => { if (!controlador.signal.aborted) setCargando(false) })
    return () => controlador.abort()
  }, [reintento])
  useEffect(() => () => peticion.current?.abort(), [])
  const viajeId = viaje?.resumen.id
  useEffect(() => { if (viajeId) { cabecera.current?.focus(); window.scrollTo({ top: 0, behavior: 'instant' }) } }, [viajeId])
  useEffect(() => { if (error) errores.current?.focus() }, [error])

  const tituloPendiente = !!viaje && titulo.trim() !== viaje.resumen.titulo
  useEffect(() => {
    if (editandoActividades || relajando || acortando) return
    const pendiente = tituloPendiente || guardando
    window.dispatchEvent(new CustomEvent('rute-edicion-pendiente', { detail: pendiente }))
    const proteger = (evento: BeforeUnloadEvent) => { if (pendiente) { evento.preventDefault(); evento.returnValue = '' } }
    window.addEventListener('beforeunload', proteger)
    return () => { window.removeEventListener('beforeunload', proteger); window.dispatchEvent(new CustomEvent('rute-edicion-pendiente', { detail: false })) }
  }, [tituloPendiente, guardando, editandoActividades, relajando, acortando])
  async function volverConAviso() {
    if (!tituloPendiente || await confirmacion.pedir({ titulo: '¿Salir sin guardar el título?', mensaje: 'Se conservará el título que tenía el viaje antes de este cambio.', accion: 'Descartar título', destructiva: true })) volver()
  }

  async function abrir(id: string) {
    if (guardando) return
    peticion.current?.abort()
    const controlador = new AbortController(); peticion.current = controlador
    setAbriendo(id); setError(''); setMensaje('')
    try {
      const datos = await obtenerViaje(id, controlador.signal)
      if (controlador.signal.aborted) return
      setViaje(datos); setTitulo(datos.resumen.titulo)
    } catch (fallo) { if (!controlador.signal.aborted) setError(fallo instanceof Error ? fallo.message : 'No se ha podido abrir el viaje.') }
    finally { if (peticion.current === controlador) { peticion.current = null; setAbriendo(null) } }
  }
  async function guardarNombre(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!viaje || peticion.current || titulo.trim() === viaje.resumen.titulo) return
    const controlador = new AbortController(); peticion.current = controlador
    setGuardando(true); setError(''); setMensaje('')
    try {
      const actualizado = await actualizarTitulo(viaje.resumen, titulo.trim(), controlador.signal)
      if (controlador.signal.aborted) return
      setViaje(actual => actual ? { ...actual, resumen: { ...actual.resumen, titulo: titulo.trim(), revision: actualizado.revision } } : actual)
      setTitulo(titulo.trim()); setMensaje('Título guardado.')
      try {
        const recargado = await obtenerViaje(actualizado.id, controlador.signal)
        if (!controlador.signal.aborted) { setViaje(recargado); setTitulo(recargado.resumen.titulo) }
      } catch { if (!controlador.signal.aborted) setMensaje('El guardado está confirmado. No se ha podido recargar la vista; puedes volver al listado.') }
    } catch (fallo) { if (!controlador.signal.aborted) setError(fallo instanceof Error && fallo.name === 'Error' ? fallo.message
      : 'No hemos podido confirmar la actualización. Tus cambios siguen aquí. Consulta la versión guardada antes de reintentar.') }
    finally { peticion.current = null; if (!controlador.signal.aborted) setGuardando(false) }
  }
  async function activarVersion(
    version: ResumenVersionItinerario
  ): Promise<boolean> {
    if (!viaje || peticion.current || guardando
      || tituloPendiente || version.actual) return false

    const controlador = new AbortController()
    peticion.current = controlador

    setGuardando(true)
    setError('')
    setMensaje('')

    let confirmada = false

    try {
      const actualizado = await activarVersionViaje(
        viaje.resumen,
        version.id,
        controlador.signal
      )

      if (controlador.signal.aborted) return false

      confirmada = true

      const recargado = await obtenerViaje(
        actualizado.id,
        controlador.signal
      )

      if (controlador.signal.aborted) return false

      if (recargado.resumen.id !== actualizado.id
        || recargado.resumen.revision < actualizado.revision) {
        throw new Error('No se ha recibido el estado actualizado del viaje.')
      }

      setViaje(recargado)
      setTitulo(recargado.resumen.titulo)
      setLista(actual => actual.map(elemento =>
        elemento.id === recargado.resumen.id
          ? recargado.resumen
          : elemento
      ))
      setMensaje(`Versión ${version.version} activada.`)

      return true
    } catch (fallo) {
      if (controlador.signal.aborted) return false

      setViaje(null)
      recargarListado()

      const detalle = fallo instanceof ErrorViaje
        && fallo.codigo === 'REVISION_DESACTUALIZADA'
        ? 'El viaje ha cambiado desde que lo abriste.'
        : fallo instanceof ErrorViaje
          ? fallo.message
          : 'No hemos podido confirmar la activación.'

      setError(confirmada
        ? 'La activación está confirmada, pero no hemos podido cargar el viaje actualizado. Ábrelo de nuevo desde Mis viajes.'
        : `${detalle} Consulta el estado actualizado en Mis viajes antes de reintentar.`)

      return false
    } finally {
      if (peticion.current === controlador) {
        peticion.current = null
        if (!controlador.signal.aborted) setGuardando(false)
      }
    }
  }

  function recargarListado() { setCargando(true); setError(''); setReintento(v => v + 1) }
  function volver() { peticion.current?.abort(); peticion.current = null; setViaje(null); setAbriendo(null); setMensaje(''); recargarListado(); requestAnimationFrame(() => cabecera.current?.focus({ preventScroll: true })) }
  function viajeEliminado(recuerdos: boolean) {
    const id = eliminando?.id
    setEliminando(null); setViaje(null); setLista(actual => actual.filter(v => v.id !== id))
    recargarListado()
    setMensaje(recuerdos ? 'Viaje, álbum y fotos eliminados.' : 'Viaje eliminado. Si tenía fotos, su álbum sigue disponible en Mis recuerdos.')
    requestAnimationFrame(() => cabecera.current?.focus({ preventScroll: true }))
  }
  if (viaje && relajando) return <VarianteRelajada viaje={viaje}
    onCerrar={() => setRelajando(false)}
    onGuardado={() => { setRelajando(false); volver(); setMensaje('Versión más relajada guardada. La anterior sigue en el historial de versiones.') }} />
  if (viaje && acortando) return <VarianteMenosDesplazamientos viaje={viaje}
    onCerrar={() => setAcortando(false)}
    onGuardado={() => { setAcortando(false); volver(); setMensaje('Versión con menos desplazamientos guardada. La anterior sigue en el historial de versiones.') }} />
  if (viaje && editandoActividades) return <EditorActividades viaje={viaje}
    onCerrar={() => setEditandoActividades(false)}
    onGuardado={() => { setEditandoActividades(false); volver(); setMensaje('Cambios guardados. Ya puedes abrir el viaje actualizado.') }} />
  return <section className={`mis-viajes${viaje ? ' mis-viajes-detalle' : ' mis-viajes-lista-pagina'}`} aria-labelledby="mis-viajes-titulo">
    {confirmacion.dialogo}
    {viaje && <p className="antetitulo">MIS VIAJES · DETALLE</p>}
    <h1 id="mis-viajes-titulo" ref={cabecera} tabIndex={-1}>{viaje ? viaje.resumen.titulo : 'Mis viajes'}</h1>
    {error && <Aviso tipo="error" ref={errores}>{error}</Aviso>}
    {mensaje && <Aviso tipo={mensaje.includes('No se ha podido recargar') ? 'informacion' : 'confirmacion'} onCerrar={() => setMensaje('')}>{mensaje}</Aviso>}
    {viaje ? <DetalleViaje key={viaje.resumen.id} viaje={viaje} titulo={titulo} ocupado={guardando || !!abriendo} guardando={guardando}
      onTitulo={setTitulo} onGuardarTitulo={guardarNombre} onVolver={() => void volverConAviso()} onAlbum={() => onVerAlbum(viaje.resumen.id)}
      onConfiguracion={() => onEditar({ ...viaje, resumen: { ...viaje.resumen, titulo: titulo.trim() || viaje.resumen.titulo } })}
      onActividades={() => setEditandoActividades(true)} onRelajar={() => setRelajando(true)} onMenosDesplazamientos={() => setAcortando(true)} onEliminar={() => setEliminando(viaje.resumen)}
      onActivarVersion={activarVersion}
      onRecargar={() => void abrir(viaje.resumen.id)} /> : <ListaViajes viajes={lista} cargando={cargando} error={!!error} abriendo={abriendo}
      onCrear={onCrear} onActualizar={recargarListado} onAbrir={id => void abrir(id)} onAlbum={onVerAlbum} onEliminar={setEliminando} />}
    {eliminando && <EliminarViaje key={eliminando.id} viaje={eliminando} onCancelar={() => { setEliminando(null); recargarListado() }} onEliminado={viajeEliminado} />}
  </section>
}
