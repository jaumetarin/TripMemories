import { useCallback, useEffect, useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import { ErrorObligatoriosPendientes } from '../api'
import { confirmarConfiguracion, generarItinerario, obtenerConsumoGeneracion, obtenerCatalogoPreferencias, obtenerOpcionesGastoDistancia, validarFechaHora, revisarSeleccionLugares } from '../api'
import type { Alojamiento, CategoriaPreferencia, ConfiguracionItinerario, ConsumoGeneracion, Destino, FechaHora, ItinerarioGenerado, OpcionesGastoDistancia, Preferencias, RitmoDiario, SeleccionLugar } from '../api'
import { AlojamientoHorarios } from './AlojamientoHorarios'
import { CandidatosLugares } from '../components/CandidatosLugares'
import ItinerarioPorDias from '../components/ItinerarioPorDias'
import { PreferenciasGasto } from './PreferenciasGasto'
import { RevisarPlan } from './RevisarPlan'
import { ElegirLugares } from './ElegirLugares'
import type { CampoPlan } from './RevisarPlan'
import './ResultadoItinerario.css'
import { GuardarViaje } from '../components/GuardarViaje'
import type { EstadoSalidaResultado } from '../components/GuardarViaje'
import { useConfirmacion } from '../components/useConfirmacion'
import type { DestinoGuardado, ViajeGuardado } from '../viajes'
import './CrearItinerario.css'
import { DestinoFechas } from './DestinoFechas'

type CrearItinerarioProps = {
  onVolver: () => void
  onVerViajes: () => void
  viajeInicial?: ViajeGuardado
}

const etapas = ['Destino y fechas', 'Alojamiento', 'Actividades', 'Lugares', 'Itinerario']

// Unimos los campos sin convertirlos a UTC: son horas locales del destino.
function unirFechaHora(fecha: string, hora: string): string | null {
  return fecha && hora ? `${fecha}T${hora}` : null
}
function obtenerFechaActual(): string {
  const ahora = new Date()
  const anio = ahora.getFullYear()
  const mes = String(ahora.getMonth() + 1).padStart(2, '0')
  const dia = String(ahora.getDate()).padStart(2, '0')

  return `${anio}-${mes}-${dia}`
}

const selectoresEdicion: Record<CampoPlan, string> = {
  destino: '#editar-destino input[role="combobox"]',
  fechas: '#fecha-llegada',
  horarios: '#hora-llegada',
  alojamiento: '#alojamiento',
  intereses: '#editar-intereses',
  exclusiones: '#editar-exclusiones',
  gasto: '#editar-gasto',
  distancia: '#distancia-actividades',
  ritmo: '#editar-ritmo',
  lugares: '#buscar-lugar',
}

export function CrearItinerario({ onVolver, onVerViajes, viajeInicial }: CrearItinerarioProps) {
  const confirmacion = useConfirmacion()
  const contenedor = useRef<HTMLElement>(null)
  const [estadoSalidaResultado, setEstadoSalidaResultado] = useState<EstadoSalidaResultado>({ pendiente: false, guardando: false })
  const inicial = viajeInicial?.configuracion
  const [destinoGuardado, setDestinoGuardado] = useState<DestinoGuardado | undefined>(viajeInicial
    ? { id: viajeInicial.resumen.id, revision: viajeInicial.resumen.revision, titulo: viajeInicial.resumen.titulo } : undefined)
  const [destinoSeleccionado, setDestinoSeleccionado] = useState<Destino | null>(inicial?.destino ?? null)
  const [fechaLlegada, setFechaLlegada] = useState(inicial?.disponibilidad.llegada.slice(0, 10) ?? '')
  const [horaLlegada, setHoraLlegada] = useState(inicial?.disponibilidad.llegada.slice(11, 16) ?? '10:00')
  const [fechaSalida, setFechaSalida] = useState(inicial?.disponibilidad.salida.slice(0, 10) ?? '')
  const [horaSalida, setHoraSalida] = useState(inicial?.disponibilidad.salida.slice(11, 16) ?? '18:00')
  const [sinAlojamiento, setSinAlojamiento] = useState(false)
  const [alojamiento, setAlojamiento] = useState(inicial?.alojamiento ?? '')
  const [alojamientoLocalizado, setAlojamientoLocalizado] =
    useState<Alojamiento | null>(inicial?.alojamientoLocalizado ?? null)
  const [disponibilidad, setDisponibilidad] = useState<FechaHora | null>(inicial?.disponibilidad ?? null)
  const [paso, setPaso] = useState<'destino' | 'alojamiento' | 'preferencias' | 'lugares' | 'resumen' | 'resultado'>('destino')
  const [selecciones, setSelecciones] = useState<SeleccionLugar[]>(inicial?.selecciones ?? [])
  const [avisosSeleccion, setAvisosSeleccion] = useState<string[]>([])
  const [errorSeleccion, setErrorSeleccion] = useState('')
  const [revisandoSeleccion, setRevisandoSeleccion] = useState(false)
  const revisionSeleccion = useRef<AbortController | null>(null)
  const [preferencias, setPreferencias] = useState<Preferencias>(inicial?.preferencias ?? {
    intereses: [], categoriasExcluidas: [], subcategoriasExcluidas: [],
    nivelGasto: null, distanciaKm: null,
  })
  const [ritmo, setRitmo] = useState<RitmoDiario>(inicial?.ritmo ?? {
    comidaInicio: '13:00', comidaFin: '15:00',
    descansoCadaMinutos: 120, descansoDuracionMinutos: 15, margenMinutos: 10,
  })
  const [catalogo, setCatalogo] = useState<CategoriaPreferencia[]>([])
  const [opcionesGastoDistancia, setOpcionesGastoDistancia] = useState<OpcionesGastoDistancia | null>(null)
  const [cargandoCatalogo, setCargandoCatalogo] = useState(true)
  const [errorCatalogo, setErrorCatalogo] = useState('')
  const [reintentoCatalogo, setReintentoCatalogo] = useState(0)
  const [errorDisponibilidad, setErrorDisponibilidad] = useState('')
  const [errorDestino, setErrorDestino] = useState('')
  const [errorAlojamiento, setErrorAlojamiento] = useState('')
  const [validando, setValidando] = useState(false)
  const [editandoResumen, setEditandoResumen] = useState(false)
  const [configuracionConfirmada, setConfiguracionConfirmada] = useState<ConfiguracionItinerario | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const [errorConfirmacion, setErrorConfirmacion] = useState('')
  const [itinerario, setItinerario] = useState<ItinerarioGenerado | null>(null)
  const [vistaResultado, setVistaResultado] = useState<'plan' | 'candidatos'>('plan')
  const [generando, setGenerando] = useState(false)
  const [errorGeneracion, setErrorGeneracion] = useState('')
  const [problemasObligatorios, setProblemasObligatorios] = useState<string[]>([])
  const [consumo, setConsumo] = useState<ConsumoGeneracion | null>(null)
  const [cargandoConsumo, setCargandoConsumo] = useState(true)
  const [errorConsumo, setErrorConsumo] = useState('')
  const [reintentoConsumo, setReintentoConsumo] = useState(0)
  const [resultadoReutilizado, setResultadoReutilizado] = useState(false)
  const [generacionId, setGeneracionId] = useState<string | null>(null)
  const [resultadoGuardado, setResultadoGuardado] = useState<DestinoGuardado | null>(null)
  const [guardadoPendiente, setGuardadoPendiente] = useState(true)
  const peticion = useRef<AbortController | null>(null)
  const peticionConfirmacion = useRef<AbortController | null>(null)
  const peticionGeneracion = useRef<AbortController | null>(null)
  const campoEdicion = useRef<CampoPlan | null>(null)
  const titulo = useRef<HTMLHeadingElement>(null)

  useEffect(() => () => {
    peticion.current?.abort()
    peticionConfirmacion.current?.abort()
    peticionGeneracion.current?.abort()
    revisionSeleccion.current?.abort()
  }, [])

  useEffect(() => {
    if (paso !== 'resumen') return
    const controlador = new AbortController()
    obtenerConsumoGeneracion(controlador.signal).then(datos => {
      if (!controlador.signal.aborted) setConsumo(datos)
    }).catch(error => {
      if (controlador.signal.aborted) return
      setConsumo(null)
      setErrorConsumo(error instanceof Error ? error.message : 'No se puede consultar la disponibilidad.')
    }).finally(() => {
      if (!controlador.signal.aborted) setCargandoConsumo(false)
    })
    return () => controlador.abort()
  }, [paso, reintentoConsumo])

  function actualizarConsumo() {
    setCargandoConsumo(true)
    setErrorConsumo('')
    setReintentoConsumo(valor => valor + 1)
  }

  function mostrarResumen() {
    actualizarConsumo()
    setPaso('resumen')
  }

  useEffect(() => {
    const controlador = new AbortController()
    let vigente = true
    Promise.all([obtenerCatalogoPreferencias(controlador.signal), obtenerOpcionesGastoDistancia(controlador.signal)])
      .then(([categorias, opciones]) => {
        if (!vigente) return
        setCatalogo(categorias)
        setOpcionesGastoDistancia(opciones)
        // Los valores iniciales vienen del backend; un reintento nunca borra lo editado.
        setPreferencias(actuales => ({
          ...actuales,
          nivelGasto: actuales.nivelGasto ?? opciones.nivelGastoInicial,
          distanciaKm: actuales.distanciaKm ?? opciones.distanciaInicialKm,
        }))
      })
      .catch(error => {
        if (!vigente) return
        setErrorCatalogo(error instanceof Error && error.name === 'Error'
          ? error.message : 'No hemos podido cargar las opciones. Vuelve a intentarlo.')
      })
      .finally(() => { if (vigente) setCargandoCatalogo(false) })
    return () => { vigente = false; controlador.abort() }
  }, [reintentoCatalogo])

  useEffect(() => {
    if (campoEdicion.current && paso !== 'resumen') {
      const selector = selectoresEdicion[campoEdicion.current]
      campoEdicion.current = null
      const enfocar = () => {
        const campo = contenedor.current?.querySelector<HTMLElement>(selector)
        campo?.focus()
        return !!campo
      }
      if (enfocar()) return
      titulo.current?.focus()
      const observador = new MutationObserver(() => { if (enfocar()) observador.disconnect() })
      if (contenedor.current) observador.observe(contenedor.current, { childList: true, subtree: true })
      return () => observador.disconnect()
    } else if (paso === 'alojamiento' || paso === 'destino' || paso === 'resumen' || paso === 'preferencias' || paso === 'lugares' || paso === 'resultado') {
      titulo.current?.focus()
    }
  }, [paso])

  async function continuarDestino() {
    if (peticion.current) return
    setErrorDestino(destinoSeleccionado ? '' : 'Selecciona un destino de la lista de sugerencias.')
    setErrorDisponibilidad('')
    if (!destinoSeleccionado) return
    if (!fechaLlegada || !fechaSalida) { setErrorDisponibilidad('Introduce las fechas de inicio y fin.'); return }
    if (fechaLlegada < obtenerFechaActual()) { setErrorDisponibilidad('La fecha de llegada debe ser hoy o un día posterior.'); return }
    const controlador = new AbortController()
    peticion.current = controlador; setValidando(true)
    try {
      await validarFechaHora(`${fechaLlegada}T00:00`, `${fechaSalida}T23:59`, controlador.signal)
      if (!controlador.signal.aborted) setPaso('alojamiento')
    } catch (error) {
      if (!controlador.signal.aborted) setErrorDisponibilidad(error instanceof Error ? error.message : 'No hemos podido comprobar las fechas. Vuelve a intentarlo.')
    } finally { peticion.current = null; if (!controlador.signal.aborted) setValidando(false) }
  }

  async function continuar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (peticion.current) return

    setErrorDisponibilidad('')
    setErrorDestino(destinoSeleccionado ? '' : 'Selecciona un destino de la lista de sugerencias.')
    setErrorAlojamiento('')
    if (fechaLlegada && fechaLlegada < obtenerFechaActual()) {
      setErrorDisponibilidad(
        'La fecha de llegada debe ser hoy o un día posterior.'
      )
      return
    }

    if (alojamiento.trim() && alojamientoLocalizado === null) {
      setErrorAlojamiento(
        'Selecciona un alojamiento de las sugerencias o deja el campo vacío.'
      )
      return
    }
    const controlador = new AbortController()
    peticion.current = controlador
    setValidando(true)

    try {
      // El backend compara las fechas y horas y calcula la duración inclusiva.
      const resultado = await validarFechaHora(
        unirFechaHora(fechaLlegada, horaLlegada),
        unirFechaHora(fechaSalida, horaSalida),
        controlador.signal
      )
      if (!controlador.signal.aborted && destinoSeleccionado) {
        setDisponibilidad(resultado)
        if (configuracionActual && selecciones.length) {
          const revisada = await revisarSeleccionLugares({ ...configuracionActual,
            destino: destinoSeleccionado, disponibilidad: resultado }, controlador.signal)
          actualizarSeleccion(revisada.selecciones, revisada.avisos)
        }
        if (controlador.signal.aborted) return
        if (editandoResumen) mostrarResumen()
        else setPaso('preferencias')
        setEditandoResumen(false)
      }
    } catch (error) {
      if (controlador.signal.aborted) return
      let mensaje = 'No hemos podido conectar. Vuelve a intentarlo.'
      if (error instanceof Error && error.name === 'TimeoutError') {
        mensaje = 'La validación está tardando demasiado. Vuelve a intentarlo.'
      } else if (error instanceof Error && error.name === 'Error') {
        mensaje = error.message
      }
      setErrorDisponibilidad(mensaje)
    } finally {
      peticion.current = null
      if (!controlador.signal.aborted) setValidando(false)
    }
  }

  function editarDisponibilidad() {
    setPaso('alojamiento')
    window.requestAnimationFrame(() => document.querySelector<HTMLInputElement>('#hora-llegada')?.focus())
  }

  function reintentarCatalogo() {
    setCargandoCatalogo(true)
    setErrorCatalogo('')
    setReintentoCatalogo(valor => valor + 1)
  }

  async function editarApartado(campo: CampoPlan) {
    if (peticionConfirmacion.current || peticionGeneracion.current || estadoSalidaResultado.guardando) return
    if (estadoSalidaResultado.pendiente && !await confirmacion.pedir({
      titulo: '¿Descartar el título pendiente?',
      mensaje: 'Editar la configuración descartará el resultado actual y su título pendiente. El viaje guardado se conservará.',
      accion: 'Descartar título y editar', destructiva: true,
    })) return
    setConfiguracionConfirmada(null)
    setItinerario(null)
    setGeneracionId(null)
    setErrorConfirmacion('')
    setErrorGeneracion('')
    setEditandoResumen(true)
    setProblemasObligatorios([])
    campoEdicion.current = campo
    const esDisponibilidad = ['destino', 'fechas', 'horarios', 'alojamiento'].includes(campo)
    setPaso(campo === 'lugares' ? 'lugares' : esDisponibilidad ? (campo === 'horarios' || campo === 'alojamiento' ? 'alojamiento' : 'destino') : 'preferencias')
  }

  const configuracionActual: ConfiguracionItinerario | null = destinoSeleccionado && disponibilidad ? {
    destino: destinoSeleccionado,
    disponibilidad,
    alojamiento,
    alojamientoLocalizado,
    preferencias: {
      intereses: preferencias.intereses,
      categoriasExcluidas: preferencias.categoriasExcluidas,
      subcategoriasExcluidas: preferencias.subcategoriasExcluidas,
      nivelGasto: preferencias.nivelGasto,
      distanciaKm: preferencias.distanciaKm,
    },
    ritmo,
    selecciones,
  } : null

  const actualizarSeleccion = useCallback((actuales: SeleccionLugar[], avisos: string[]) => {
    setSelecciones(anteriores => JSON.stringify(anteriores) === JSON.stringify(actuales) ? anteriores : actuales)
    setAvisosSeleccion(actual => JSON.stringify(actual) === JSON.stringify(avisos) ? actual : avisos)
    setConfiguracionConfirmada(null)
    setItinerario(null)
    setGeneracionId(null)
    setErrorConfirmacion('')
    setErrorGeneracion('')
    setProblemasObligatorios([])
  }, [])

  async function continuarPreferencias(confirmadas: Preferencias) {
    if (!configuracionActual || revisionSeleccion.current) return
    const controlador = new AbortController()
    revisionSeleccion.current = controlador
    setRevisandoSeleccion(true)
    setErrorSeleccion('')
    try {
      const nuevas = { ...preferencias, ...confirmadas }
      const revisada = await revisarSeleccionLugares({ ...configuracionActual, preferencias: nuevas }, controlador.signal)
      if (controlador.signal.aborted) return
      setPreferencias(nuevas)
      actualizarSeleccion(revisada.selecciones, revisada.avisos)
      setEditandoResumen(false)
      setPaso('lugares')
    } catch (error) {
      if (!controlador.signal.aborted) setErrorSeleccion(error instanceof Error ? error.message : 'No se pueden revisar las selecciones. Vuelve a intentarlo.')
    } finally {
      revisionSeleccion.current = null
      if (!controlador.signal.aborted) setRevisandoSeleccion(false)
    }
  }

  async function confirmarPlan() {
    if (!configuracionActual || peticionConfirmacion.current || configuracionConfirmada) return
    // La petición usa una copia de todos los datos visibles, nunca un borrador anterior.
    const enviada = structuredClone(configuracionActual)
    const controlador = new AbortController()
    peticionConfirmacion.current = controlador
    setConfirmando(true)
    setErrorConfirmacion('')
    try {
      const confirmada = await confirmarConfiguracion(enviada, controlador.signal)
      if (controlador.signal.aborted || peticionConfirmacion.current !== controlador) return
      setConfiguracionConfirmada(confirmada)
      setDestinoSeleccionado(confirmada.destino)
      setDisponibilidad(confirmada.disponibilidad)
      setFechaLlegada(confirmada.disponibilidad.llegada.split('T')[0])
      setHoraLlegada(confirmada.disponibilidad.llegada.split('T')[1].slice(0, 5))
      setFechaSalida(confirmada.disponibilidad.salida.split('T')[0])
      setHoraSalida(confirmada.disponibilidad.salida.split('T')[1].slice(0, 5))
      setAlojamiento(confirmada.alojamiento)
      setAlojamientoLocalizado(confirmada.alojamientoLocalizado)
      setPreferencias(confirmada.preferencias)
      setSelecciones(confirmada.selecciones)
      setRitmo({
        ...confirmada.ritmo,
        comidaInicio: confirmada.ritmo.comidaInicio.slice(0, 5),
        comidaFin: confirmada.ritmo.comidaFin.slice(0, 5),
      })
    } catch (error) {
      if (controlador.signal.aborted) return
      setErrorConfirmacion(error instanceof Error && error.name === 'TimeoutError'
        ? 'La confirmación está tardando demasiado. Revisa la conexión y vuelve a intentarlo.'
        : error instanceof Error && error.name === 'Error' ? error.message
        : 'No hemos podido confirmar el viaje. Tus datos se conservan; vuelve a intentarlo.')
    } finally {
      if (peticionConfirmacion.current === controlador) {
        peticionConfirmacion.current = null
        if (!controlador.signal.aborted) setConfirmando(false)
      }
    }
  }

  async function generarPlan() {
    if (!configuracionConfirmada || peticionGeneracion.current || problemasObligatorios.length) return
    if (itinerario) {
      setPaso('resultado')
      return
    }
    if (cargandoConsumo || !consumo || consumo.enCurso) return
    const controlador = new AbortController()
    peticionGeneracion.current = controlador
    setGenerando(true)
    setErrorGeneracion('')
    try {
      const generado = await generarItinerario(configuracionConfirmada, controlador.signal)
      if (controlador.signal.aborted || peticionGeneracion.current !== controlador) return
      setItinerario(generado.itinerario)
      setGeneracionId(generado.generacionId)
      setResultadoGuardado(null)
      setGuardadoPendiente(true)
      setResultadoReutilizado(generado.reutilizado)
      setVistaResultado('plan')
      setPaso('resultado')
    } catch (error) {
      if (controlador.signal.aborted) return
      if (error instanceof ErrorObligatoriosPendientes) setProblemasObligatorios(error.problemas)
      setErrorGeneracion(error instanceof Error && error.name === 'TimeoutError'
        ? 'La generación ha tardado demasiado. Tus datos siguen confirmados; vuelve a intentarlo.'
        : error instanceof Error && error.name === 'Error' ? error.message
        : 'No hemos podido generar el itinerario. Tus datos siguen confirmados; vuelve a intentarlo.')
    } finally {
      if (peticionGeneracion.current === controlador) {
        peticionGeneracion.current = null
        if (!controlador.signal.aborted) setGenerando(false)
        if (!controlador.signal.aborted) actualizarConsumo()
      }
    }
  }

  const indiceActual = paso === 'destino' ? 0 : paso === 'alojamiento' ? 1 : paso === 'preferencias' ? 2 : paso === 'lugares' ? 3 : 4
  const idsProgramados = new Set(itinerario?.dias.flatMap(dia => dia.bloques
    .filter(bloque => bloque.tipo === 'VISITA' && bloque.candidato !== null)
    .map(bloque => bloque.candidato!.lugar.id)) ?? [])

  return (
    <section ref={contenedor} className={`crear-viaje${(paso === 'destino' || paso === 'alojamiento' || paso === 'preferencias' || paso === 'lugares' || paso === 'resumen') ? ' crear-viaje-configuracion' : ''}${paso === 'preferencias' ? ' crear-viaje-preferencias' : paso === 'lugares' ? ' crear-viaje-lugares' : paso === 'resumen' ? ' crear-viaje-revision' : paso === 'resultado' ? ' crear-viaje-resultado' : ''}`} aria-labelledby="crear-titulo">
      {confirmacion.dialogo}
      <button className="boton-volver" type="button" onClick={onVolver} disabled={confirmando || generando}>← {viajeInicial ? 'Volver a Mis viajes' : 'Volver al inicio'}</button>
      {viajeInicial && <p className="resultado-nota">Estás preparando cambios para «{viajeInicial.resumen.titulo}». El viaje guardado no cambiará hasta que pulses Guardar cambios en el resultado.</p>}
      <nav className="acompanamiento" aria-label="Etapas del itinerario" hidden={generando || paso === 'resultado'}>
        <ol className="pasos">
          {etapas.map((etapa, indice) => {
            const completado = indice < indiceActual
            const actual = indice === indiceActual
            return <li key={etapa} aria-current={actual ? 'step' : undefined} data-completado={completado || undefined}>
              <span aria-hidden="true">{completado ? '✓' : indice + 1}</span><strong>{etapa}{completado && <span className="solo-lectores">, completado</span>}</strong>
            </li>
          })}
        </ol>
      </nav>
      {(paso === 'lugares' || paso === 'resultado') && <div className="crear-intro">
        <p className="antetitulo">{`PASO ${indiceActual + 1} DE ${etapas.length}`}</p>
        <h1 ref={titulo} tabIndex={-1} id="crear-titulo">{paso === 'lugares' ? 'Elegir lugares' : 'Tu ruta está creada'}</h1>
        <p className="subtitulo">{paso === 'lugares' ? 'Busca lugares y decide cuáles quieres visitar, priorizar o evitar.' : `Una propuesta para descubrir ${configuracionConfirmada?.destino.nombre ?? 'tu destino'} a tu ritmo.`}</p>
      </div>}
      {avisosSeleccion.length > 0 && <div className="mapa-aviso" role="status">{avisosSeleccion.map(aviso => <p key={aviso}>{aviso}</p>)}
        <button type="button" onClick={() => setAvisosSeleccion([])}>Entendido</button></div>}
      {errorSeleccion && <p className="error-viaje" role="alert">{errorSeleccion}</p>}
      {revisandoSeleccion && <p role="status">Comprobando que tus lugares siguen siendo compatibles…</p>}
      {paso === 'destino' && <DestinoFechas destino={destinoSeleccionado} fechaLlegada={fechaLlegada} fechaSalida={fechaSalida}
        fechaMinima={obtenerFechaActual()} ocupado={validando} error={errorDisponibilidad} errorDestino={errorDestino}
        onDestino={destino => {
          if (destino?.id !== destinoSeleccionado?.id) { setAlojamiento(''); setAlojamientoLocalizado(null); setErrorAlojamiento(''); setSinAlojamiento(false) }
          setDestinoSeleccionado(destino); setErrorDestino('')
        }} onLlegada={fecha => { setFechaLlegada(fecha); setErrorDisponibilidad('') }}
        onSalida={fecha => { setFechaSalida(fecha); setErrorDisponibilidad('') }}
        onVolver={onVolver} onContinuar={continuarDestino} />}
      {paso === 'alojamiento' && <AlojamientoHorarios destino={destinoSeleccionado} fechaLlegada={fechaLlegada} fechaSalida={fechaSalida}
        horaLlegada={horaLlegada} horaSalida={horaSalida} alojamiento={alojamiento} localizado={alojamientoLocalizado}
        sinAlojamiento={sinAlojamiento} ocupado={validando} editando={editandoResumen}
        errores={[errorDestino, errorAlojamiento, errorDisponibilidad]}
        onHoraLlegada={hora => { setHoraLlegada(hora); setErrorDisponibilidad('') }}
        onHoraSalida={hora => { setHoraSalida(hora); setErrorDisponibilidad('') }}
        onAlojamiento={(texto, seleccionado) => { setAlojamiento(texto); setAlojamientoLocalizado(seleccionado); setErrorAlojamiento('') }}
        onSinAlojamiento={sin => {
          setSinAlojamiento(sin)
          if (sin) { setAlojamiento(''); setAlojamientoLocalizado(null); setErrorAlojamiento('') }
        }} onAtras={() => { setErrorDisponibilidad(''); setErrorAlojamiento(''); setPaso('destino') }} onContinuar={continuar} />}
      {paso === 'resumen' && configuracionActual && (
        <RevisarPlan configuracion={configuracionConfirmada ?? configuracionActual}
          confirmada={configuracionConfirmada !== null} confirmando={confirmando} errorConfirmacion={errorConfirmacion}
          generando={generando} errorGeneracion={errorGeneracion} itinerarioDisponible={itinerario !== null}
          problemasObligatorios={problemasObligatorios}
          consumo={consumo} cargandoConsumo={cargandoConsumo} errorConsumo={errorConsumo}
          onActualizarConsumo={actualizarConsumo}
          catalogo={catalogo} opcionesGastoDistancia={opcionesGastoDistancia}
          onEditar={editarApartado} onAtras={() => editarApartado('lugares')} onConfirmar={confirmarPlan}
          onGenerar={generarPlan} />
      )}
      {itinerario && configuracionConfirmada && (
        <div className="resultado-itinerario" hidden={paso !== 'resultado'}>
          <button className="boton-volver" type="button" disabled={estadoSalidaResultado.guardando} onClick={mostrarResumen}>← Volver al resumen</button>
          {resultadoReutilizado && <p className="resultado-nota" role="status">Itinerario recuperado sin consumir una generación.</p>}
          <p className="resultado-estado-guardado" role="status">{resultadoGuardado && !guardadoPendiente
            ? 'Ruta guardada en Mis viajes.'
            : destinoGuardado ? 'Cambios sin guardar. El viaje anterior se conserva hasta que guardes esta ruta.'
              : 'Ruta sin guardar. Guárdala para encontrarla después en Mis viajes.'}</p>
          <details className="resultado-guardar"><summary>{destinoGuardado ? 'Guardar cambios del viaje' : 'Guardar ruta'}</summary>
          <GuardarViaje key={generacionId ?? 'sin-identificador'} generacionId={generacionId}
            tituloInicial={destinoGuardado?.titulo ?? `Viaje a ${configuracionConfirmada.destino.nombre}`}
            destino={destinoGuardado} onEstadoSalida={setEstadoSalidaResultado} onPendiente={setGuardadoPendiente} onGuardado={guardado => { setDestinoGuardado(guardado); setResultadoGuardado(guardado) }}
            onVerViajes={onVerViajes} />
          </details>
          <nav className="resultado-vistas" aria-label="Vistas del resultado">
            <button type="button" aria-current={vistaResultado === 'plan' ? 'page' : undefined}
              onClick={() => setVistaResultado('plan')}>Itinerario por días</button>
            <button type="button" aria-current={vistaResultado === 'candidatos' ? 'page' : undefined}
              onClick={() => setVistaResultado('candidatos')}>Lugares considerados ({itinerario.candidatos.length})</button>
          </nav>
          <div hidden={vistaResultado !== 'plan'}>
          <ItinerarioPorDias estiloRute
            itinerario={itinerario}
            configuracion={configuracionConfirmada}
            origenTrazados={resultadoGuardado ? { tipo: 'viaje', id: resultadoGuardado.id, revision: resultadoGuardado.revision }
              : generacionId ? { tipo: 'generacion', id: generacionId } : undefined}
          />
          </div>
          {vistaResultado === 'candidatos' && <CandidatosLugares candidatos={itinerario.candidatos}
            fallback={itinerario.evaluacionFallback} programados={idsProgramados} />}
        </div>
      )}
      {paso === 'preferencias' && disponibilidad && destinoSeleccionado && (
        <PreferenciasGasto destino={destinoSeleccionado} disponibilidad={disponibilidad} alojamiento={alojamiento}
          catalogo={catalogo} cargandoCatalogo={cargandoCatalogo} errorCatalogo={errorCatalogo}
          opcionesGastoDistancia={opcionesGastoDistancia}
          onReintentarCatalogo={reintentarCatalogo}
          datos={preferencias} onCambiar={setPreferencias} ritmo={ritmo} onCambiarRitmo={setRitmo}
          onAtras={editarDisponibilidad}
          editandoResumen={editandoResumen}
          continuando={revisandoSeleccion}
          onContinuar={continuarPreferencias} />
      )}
      {paso === 'lugares' && configuracionActual && <ElegirLugares configuracion={configuracionActual}
        onActualizar={actualizarSeleccion} onAtras={() => { setEditandoResumen(false); setPaso('preferencias') }}
        onContinuar={() => { setEditandoResumen(false); mostrarResumen() }} />}
    </section>
  )
}
