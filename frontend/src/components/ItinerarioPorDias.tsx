import { FotoLocal } from './FotoLocal'
import { Component, lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { ItinerarioGenerado, BloqueItinerario, DiaItinerario, CandidatoEvaluado, OpcionComida, ConfiguracionItinerario, } from '../api'
import { horaLocal as hora, visitasDelDia } from './visitasItinerario'
import type { PuntoInicioMapa, VisitaMapa } from './visitasItinerario'
import type { OrigenTrazados } from '../trazados'
import './ItinerarioPorDias.css'
import { PortadaItinerario } from './PortadaItinerario'
import './RutaCompacta.css'

const MapaItinerario = lazy(() => import('./MapaItinerario'))

class MapaProtegido extends Component<{ children: ReactNode; onVerLista: () => void }, { error: boolean }> {
  state = { error: false }
  static getDerivedStateFromError() { return { error: true } }
  render() {
    return this.state.error ? <div className="itinerario-aviso" role="alert">
      <p>No se ha podido mostrar el mapa. Puedes consultar todas las visitas en la lista.</p>
      <button type="button" onClick={this.props.onVerLista}>Ver lista</button>
    </div> : this.props.children
  }
}

export interface EdicionItinerario {
  fecha: string | null
  onDia: (fecha: string) => void
  tarjeta: (bloque: BloqueItinerario, fecha: string) => ReactNode
  pieDia: (dia: DiaItinerario) => ReactNode
  resumenDia: (fecha: string) => string
  soltar: (bloque: BloqueItinerario, fecha: string, actividad: string) => void
}
interface Props {
  itinerario: ItinerarioGenerado
  configuracion: ConfiguracionItinerario
  edicion?: EdicionItinerario
  origenTrazados?: OrigenTrazados
  estiloRute?: boolean
}

const nombresTipo: Record<BloqueItinerario['tipo'], string> = {
  VISITA: 'Visita', TRASLADO: 'Traslado', TIEMPO_LIBRE: 'Tiempo libre',
  COMIDA: 'Comida', DESCANSO: 'Descanso', MARGEN: 'Margen',
}

function fechaLocal(fecha: string): string {
  const partes = fecha.split('-')
  return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : fecha
}

function enlaceSeguro(valor: string | null): string | null {
  if (!valor) return null
  try {
    const url = new URL(valor)
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

function Fuente({ valor, texto = 'Consultar fuente' }: { valor: string | null; texto?: string }) {
  const url = enlaceSeguro(valor)
  return url ? <a href={url} target="_blank" rel="noopener noreferrer">{texto}</a> : valor ? <span>{valor}</span> : null
}

function SobreLugar({ candidato }: { candidato: CandidatoEvaluado }) {
  const descripcion = candidato.descripcion?.trim()
  const fuente = enlaceSeguro(candidato.fuenteDescripcion ?? null)
  return <div className="visita-sobre">
    <h5>Sobre este lugar</h5>
    {descripcion && fuente ? <>
      <p>{descripcion}</p>
      <p className="visita-descripcion-fuente">Extracto de una fuente externa · <Fuente valor={fuente} texto="Consultar descripción" /></p>
    </> : <p className="visita-descripcion-ausente">Todavía no hay una descripción disponible de este lugar.</p>}
  </div>
}

function DetallesVisita({ candidato }: { candidato: CandidatoEvaluado }) {
  const coste: Record<CandidatoEvaluado['coste'], string> = {
    FREE: 'Gratis', LOW: 'Bajo', MEDIUM: 'Medio', HIGH: 'Alto', UNKNOWN: 'Desconocido',
  }
  const confianza: Record<CandidatoEvaluado['confianzaCoste'], string> = {
    CONFIRMED: 'Confirmado', ESTIMATED: 'Estimado', UNKNOWN: 'Sin confirmar',
  }
  const horario: Record<CandidatoEvaluado['estadoHorario'], string> = {
    VERIFIED: 'Verificado', PARTIAL: 'Parcial', UNVERIFIED: 'Sin verificar',
  }
  const precios = [candidato.precioMinimo, candidato.precioMaximo]
  const precio = precios[0] !== null && precios[1] !== null
    ? precios[0] === precios[1] ? `${precios[0]}` : `${precios[0]}–${precios[1]}`
    : precios[0] !== null ? `Desde ${precios[0]}` : precios[1] !== null ? `Hasta ${precios[1]}` : null
  const fuentes = candidato.fuentes.map(enlaceSeguro).filter((url): url is string => url !== null)
  return <details className="itinerario-detalles">
    <summary>Datos prácticos de la visita</summary>
    <div className="itinerario-detalles-contenido">
      <dl className="visita-datos">
        <div><dt>Duración estimada</dt><dd>≈ {candidato.duracionMinutos} min</dd></div>
        <div><dt>Afinidad con tus intereses</dt><dd>{candidato.afinidad}<small> / 100</small></dd></div>
        <div><dt>Coste</dt><dd>{coste[candidato.coste]}<small>{confianza[candidato.confianzaCoste]}</small></dd></div>
        {precio !== null && <div><dt>Precio disponible</dt><dd>{precio}{candidato.moneda ? ` ${candidato.moneda}` : ' (moneda no indicada)'}</dd></div>}
      </dl>
      <div className="visita-horario">
        <h5>Horario de apertura</h5>
        <p>{candidato.horario || 'No disponible'}</p>
        <span className={`visita-estado${candidato.estadoHorario === 'VERIFIED' ? ' visita-estado-verificado' : ''}`}>{horario[candidato.estadoHorario]}</span>
        {candidato.horarioFuente && <p className="visita-fuente">Fuente: <Fuente valor={candidato.horarioFuente} texto="Consultar horario" /></p>}
      </div>
      {candidato.motivo && <div className="visita-motivo"><h5>Por qué se propone</h5><p>{candidato.motivo}</p></div>}
      {candidato.informacion && <div className="visita-notas"><h5>Información adicional</h5><p>{candidato.informacion}</p></div>}
      <p className="visita-fuente">Evaluación: {candidato.origenEvaluacion === 'GEMINI' ? 'Gemini' : 'estimación local'}</p>
      {fuentes.length > 0 && <p className="visita-fuente">Fuentes: {fuentes.map((url, indice) => <span key={`${url}-${indice}`}>{indice > 0 && ' · '}<Fuente valor={url} texto={`Fuente ${indice + 1}`} /></span>)}</p>}
    </div>
  </details>
}

function Restaurante({ opcion }: { opcion: OpcionComida }) {
  return <div className="itinerario-restaurante"><strong>{opcion.nombre}</strong>
    {opcion.direccion && <p>{opcion.direccion}</p>}
    {opcion.distanciaMetros != null && opcion.duracionSegundos != null && <p className="comida-trayecto">
      Desde la ubicación anterior: {opcion.distanciaMetros < 1000 ? `${Math.round(opcion.distanciaMetros)} m`
        : `${(opcion.distanciaMetros / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} km`}
      {' · '}{Math.ceil(opcion.duracionSegundos / 60)} min a pie
    </p>}
    <p>Horario: {opcion.horario || 'Pendiente de confirmar'}</p>
    {opcion.horarioFuente && <p>Fuente del horario: <Fuente valor={opcion.horarioFuente} texto="Consultar fuente" /></p>}
  </div>
}

function Bloque({ bloque, nombres, visita, seleccionada, onSeleccionar, acciones, alSoltar, destinoFotos }: {
  bloque: BloqueItinerario
  nombres: ReadonlyMap<string, string>
  visita?: VisitaMapa
  seleccionada: boolean
  onSeleccionar: (clave: string) => void
  acciones?: ReactNode
  alSoltar?: (actividad: string) => void
  destinoFotos?: string
}) {
  const nombreFoto = (bloque.candidato?.lugar.nombre ?? bloque.restaurante?.nombre ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const foto = destinoFotos === 'valencia' ? nombreFoto.includes('museo de bellas artes') ? 'museo-bellas-artes' : /kios[kc]o.*pergola/.test(nombreFoto) ? 'kiosko-pergola' : null : null
  const origen = bloque.origenId ? nombres.get(bloque.origenId) : null
  const destino = bloque.destinoId ? nombres.get(bloque.destinoId) : null
  function informacion() { return <>
      {bloque.descripcion && bloque.tipo !== 'COMIDA' && <p>{bloque.descripcion}</p>}
      {bloque.condicionada && bloque.tipo !== 'COMIDA' && <p className="itinerario-condicion">Propuesta condicionada: confirma el horario o la disponibilidad antes de ir.</p>}
      {visita && bloque.candidato && (destinoFotos !== undefined ? <details className="resultado-sobre"><summary>Sobre este lugar</summary><SobreLugar candidato={bloque.candidato} /></details> : <SobreLugar candidato={bloque.candidato} />)}
      {bloque.tipo === 'TRASLADO' && <>
        <p>{origen && destino ? `De ${origen} a ${destino}` : 'Traslado a pie entre actividades'}</p>
        <p>{bloque.distanciaMetros !== null && <>{bloque.distanciaMetros < 1000
          ? `${Math.round(bloque.distanciaMetros)} m`
          : `${(bloque.distanciaMetros / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} km`}</>}
          {bloque.distanciaMetros !== null && bloque.duracionSegundos !== null && ' · '}
          {bloque.duracionSegundos !== null && <>{Math.ceil(bloque.duracionSegundos / 60)} min</>}
          {bloque.fuente && <> · Fuente: {bloque.fuente}</>}
          {bloque.distanciaMetros === null && bloque.duracionSegundos === null && !bloque.fuente && 'Datos del trayecto no disponibles'}</p>
      </>}
      {bloque.candidato && <DetallesVisita candidato={bloque.candidato} />}
      {bloque.tipo === 'COMIDA' && <div className="itinerario-comida">
        {bloque.restaurante ? <><p className="comida-recomendacion">Un sitio para comer</p><Restaurante opcion={bloque.restaurante} /></>
          : <p>Pausa para comer. Puedes elegir un restaurante por la zona.</p>}
        {bloque.restaurante && bloque.alternativasComida.length > 0 && <details><summary>Otras opciones cercanas ({Math.min(3, bloque.alternativasComida.length)})</summary><ul>{bloque.alternativasComida.slice(0, 3).map((opcion, indice) => <li key={`${opcion.id}-${indice}`}><Restaurante opcion={opcion} /></li>)}</ul>
          <p>Si eliges otra opción, revisa los tiempos de desplazamiento del plan.</p>
        </details>}
        {bloque.restaurante && <p className="comida-confirmacion">Sugerencia sin reserva. Confirma el horario y la disponibilidad antes de ir.</p>}
      </div>}
  </> }
  return <li onDragOver={evento => {
    if (alSoltar && evento.dataTransfer.types.includes('application/x-rute-visita')) { evento.preventDefault(); evento.dataTransfer.dropEffect = 'move' }
  }} onDrop={evento => {
    if (alSoltar && evento.dataTransfer.types.includes('application/x-rute-visita')) { evento.preventDefault(); alSoltar(evento.dataTransfer.getData('application/x-rute-visita')) }
  }} data-tipo={bloque.tipo} className={`itinerario-bloque${visita ? ' itinerario-visita' : ''}${seleccionada ? ' itinerario-visita-activa' : ''}`}>
    {foto && <FotoLocal className="resultado-foto-visita" src={`/images/revision/${foto}.png`} alt={bloque.candidato?.lugar.nombre ?? bloque.restaurante?.nombre ?? ''} loading="lazy" />}
    <div className="itinerario-horas"><time dateTime={bloque.inicio}>{hora(bloque.inicio)}</time><span aria-hidden="true"> – </span><time dateTime={bloque.fin}>{hora(bloque.fin)}</time></div>
    <div className="itinerario-bloque-contenido">
      <p className="itinerario-tipo">{visita && <span className="visita-numero" aria-hidden="true">{visita.numero}</span>}{nombresTipo[bloque.tipo]}
        {visita && bloque.candidato?.etiqueta && <span className="visita-categoria">{bloque.candidato.etiqueta}</span>}</p>
      {visita ? <>
        <h4><button type="button" className="visita-seleccionar" data-visita={visita.clave}
          aria-pressed={seleccionada} aria-label={`Visita ${visita.numero}: ${visita.nombre}. ${visita.posicion ? 'Ver en el mapa' : 'Ubicación no disponible en el mapa'}`}
          onClick={() => onSeleccionar(visita.clave)}>{visita.nombre}</button></h4>
        <p className="visita-direccion"><span>Dirección</span>{visita.direccion || 'Dirección no disponible'}</p>
        <p className="visita-accion">{visita.posicion ? 'Ver en el mapa ↗' : 'Ubicación no disponible en el mapa'}</p>
      </> : bloque.candidato && <h4>{bloque.candidato.lugar.nombre}</h4>}
      {destinoFotos !== undefined && bloque.tipo === 'COMIDA' && bloque.restaurante && <h4>{bloque.restaurante.nombre}</h4>}
      {destinoFotos !== undefined && bloque.tipo === 'TRASLADO' && <p>{bloque.duracionSegundos !== null ? `${Math.ceil(bloque.duracionSegundos / 60)} min a pie` : 'Traslado a pie'}{bloque.distanciaMetros !== null ? ` · ${Math.round(bloque.distanciaMetros)} m` : ''}</p>}
      {destinoFotos !== undefined && bloque.candidato && <p>≈ {bloque.candidato.duracionMinutos} min · {{FREE:'Gratis',LOW:'Coste bajo',MEDIUM:'Coste medio',HIGH:'Coste alto',UNKNOWN:'Coste por confirmar'}[bloque.candidato.coste]}</p>}
      {acciones}
      {destinoFotos !== undefined ? <details className="ruta-informacion"><summary>Detalles de la actividad</summary><div className="ruta-informacion-contenido">{informacion()}</div></details> : informacion()}

    </div>
  </li>
}

function ContenidoDia({ dia, nombres, visitas, seleccionada, onSeleccionar, edicion, destinoFotos }: {
  dia: DiaItinerario
  nombres: ReadonlyMap<string, string>
  visitas: VisitaMapa[]
  seleccionada: string | null
  onSeleccionar: (clave: string) => void
  edicion?: EdicionItinerario
  destinoFotos?: string
}) {
  const carrusel = useRef<HTMLOListElement>(null)
  const [indiceActivo, setIndiceActivo] = useState(0)
  useEffect(() => {
    const lista = carrusel.current
    if (!lista || destinoFotos === undefined) return
    let pendiente = 0
    const ajustar = () => {
      cancelAnimationFrame(pendiente)
      pendiente = requestAnimationFrame(() => {
        if (!lista.getClientRects().length) return
        const tarjetas = Array.from(lista.children) as HTMLElement[]
        const borde = lista.getBoundingClientRect().left + lista.clientLeft
        const visible = tarjetas.reduce<HTMLElement | null>((actual, tarjeta) =>
          !actual || Math.abs(tarjeta.getBoundingClientRect().left - borde) < Math.abs(actual.getBoundingClientRect().left - borde) ? tarjeta : actual, null)
        if (visible) {
          setIndiceActivo(tarjetas.indexOf(visible))
          tarjetas.forEach(tarjeta => tarjeta.toggleAttribute('data-fuera-vista', tarjeta !== visible))
          const estilo = getComputedStyle(lista)
          const marco = lista.offsetHeight - lista.clientHeight
          const altura = visible.getBoundingClientRect().height
          lista.style.setProperty('--ruta-altura-tarjeta', `${altura}px`)
          lista.style.height = `${altura + parseFloat(estilo.paddingTop) + parseFloat(estilo.paddingBottom) + marco}px`
          if (lista.scrollTop) lista.scrollTop = 0
        }
      })
    }
    const observador = new ResizeObserver(ajustar)
    Array.from(lista.children).forEach(tarjeta => observador.observe(tarjeta))
    lista.addEventListener('scroll', ajustar, { passive: true })
    ajustar()
    return () => {
      cancelAnimationFrame(pendiente)
      observador.disconnect()
      lista.removeEventListener('scroll', ajustar)
      lista.style.removeProperty('height')
      lista.style.removeProperty('--ruta-altura-tarjeta')
      Array.from(lista.children).forEach(tarjeta => tarjeta.removeAttribute('data-fuera-vista'))
    }
  }, [dia, destinoFotos])
  function desplazar(sentido: number) {
    const lista = carrusel.current
    if (!lista) return
    const tarjeta = lista.children[Math.max(0, Math.min(lista.children.length - 1, indiceActivo + sentido))] as HTMLElement | undefined
    tarjeta?.scrollIntoView({ block: 'nearest', inline: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }
  const tieneVentana = dia.inicioDisponible !== null && dia.finDisponible !== null
  const porClave = new Map(visitas.map(visita => [visita.clave, visita]))
  return <div className="itinerario-dia" role="region" aria-label={`Plan del ${fechaLocal(dia.fecha)}`} aria-live="polite">
    <h3>Plan del {fechaLocal(dia.fecha)}</h3>
    {!tieneVentana ? <p>No hay tiempo disponible para actividades este día.</p>
      : dia.bloques.length > 0 ? <ol ref={carrusel} className="itinerario-bloques" tabIndex={destinoFotos !== undefined ? 0 : undefined}
        aria-label={destinoFotos !== undefined ? 'Actividades del día. Flechas izquierda y derecha para recorrerlas; Inicio y Fin para ir a los extremos.' : 'Actividades del día'}
        onFocusCapture={evento => {
          if (destinoFotos === undefined || evento.target === evento.currentTarget
            || !(evento.target as HTMLElement).matches(':focus-visible')) return
          const tarjeta = (evento.target as HTMLElement).closest<HTMLElement>('.itinerario-bloque')
          if (!tarjeta) return
          // Tab también alcanza las acciones de las tarjetas que aún no están a la vista.
          // Mostrar la tarjeta completa antes de que su foco quede recortado por la altura del carrusel.
          tarjeta.removeAttribute('data-fuera-vista')
          tarjeta.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'instant' })
          const lista = evento.currentTarget
          const estilo = getComputedStyle(lista)
          const altura = tarjeta.getBoundingClientRect().height
          lista.style.setProperty('--ruta-altura-tarjeta', `${altura}px`)
          lista.style.height = `${altura + parseFloat(estilo.paddingTop) + parseFloat(estilo.paddingBottom) + lista.offsetHeight - lista.clientHeight}px`
        }}
        onKeyDown={evento => {
          if (destinoFotos === undefined || evento.target !== evento.currentTarget) return
          if (evento.key === 'ArrowLeft' || evento.key === 'ArrowRight') {
            evento.preventDefault()
            desplazar(evento.key === 'ArrowLeft' ? -1 : 1)
          } else if (evento.key === 'Home' || evento.key === 'End') {
            evento.preventDefault()
            desplazar(evento.key === 'Home' ? -dia.bloques.length : dia.bloques.length)
          }
        }}>{[...dia.bloques].sort((a, b) => a.inicio.localeCompare(b.inicio)).map((bloque, indice) => {
        const clave = bloque.tipo === 'VISITA' && bloque.candidato ? JSON.stringify([bloque.inicio, bloque.candidato.lugar.id]) : ''
        return <Bloque key={`${bloque.inicio}-${indice}`} bloque={bloque} nombres={nombres} visita={porClave.get(clave)}
          seleccionada={clave === seleccionada} onSeleccionar={onSeleccionar} destinoFotos={destinoFotos}
          acciones={bloque.tipo === 'VISITA' ? edicion?.tarjeta(bloque, dia.fecha) : undefined}
          alSoltar={bloque.tipo === 'VISITA' && edicion ? actividad => edicion.soltar(bloque, dia.fecha, actividad) : undefined} />
      })}</ol>
        : <p>No hay bloques programados para este día.</p>}
    {destinoFotos !== undefined && dia.bloques.length > 1 && <div className="ruta-carrusel-controles"><button type="button" aria-label="Actividades anteriores" disabled={indiceActivo === 0} onClick={() => desplazar(-1)}>←</button><span role="status">Actividad {indiceActivo + 1} de {dia.bloques.length}</span><button type="button" aria-label="Actividades siguientes" disabled={indiceActivo === dia.bloques.length - 1} onClick={() => desplazar(1)}>→</button></div>}
    {edicion?.pieDia(dia)}
  </div>
}

export default function ItinerarioPorDias({
  itinerario,
  configuracion,
  edicion,
  origenTrazados,
  estiloRute = false,
}: Props) {
  const destinoNombre = configuracion.destino.nombre
  const alojamiento = configuracion.alojamientoLocalizado
  const puntoInicio = useMemo<PuntoInicioMapa>(() => {
  const seleccionado = configuracion.alojamientoLocalizado
  const ubicacion = seleccionado ?? configuracion.destino

  return {
    nombre: seleccionado?.nombre
      ?? `Referencia de ${configuracion.destino.nombre}`,
    direccion: seleccionado?.direccion ?? null,
    posicion: [ubicacion.latitud, ubicacion.longitud],
  }
}, [configuracion])

  const nombreOrigen = puntoInicio.nombre 
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string | null>(null)
  const [seleccion, setSeleccion] = useState<{ dia: DiaItinerario; clave: string } | null>(null)
  const [vistaMovil, setVistaMovil] = useState<'lista' | 'mapa'>('lista')
  const lista = useRef<HTMLDivElement>(null)
  const botonMapa = useRef<HTMLButtonElement>(null)
  const id = useId()
  const dia = itinerario.dias.find(elemento => elemento.fecha === (edicion?.fecha ?? fechaSeleccionada)) ?? itinerario.dias[0]
  const visitas = useMemo(() => dia ? visitasDelDia(dia.bloques) : [], [dia])
  // Vincular la selección al día impide reutilizarla al recibir un plan nuevo.
  const seleccionActual = seleccion?.dia === dia && visitas.some(visita => visita.clave === seleccion.clave) ? seleccion : null
  const visitaSeleccionada = visitas.find(visita => visita.clave === seleccionActual?.clave)

  function tarjeta(clave: string) {
    return [...(lista.current?.querySelectorAll<HTMLButtonElement>('[data-visita]') ?? [])]
      .find(elemento => elemento.dataset.visita === clave)
  }

  useEffect(() => {
    if (!seleccionActual) return
    const frame = requestAnimationFrame(() => {
      const elemento = tarjeta(seleccionActual.clave)
      if (elemento?.getClientRects().length) (elemento.closest('li') ?? elemento).scrollIntoView({
        block: 'nearest', inline: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [seleccionActual, vistaMovil])

  function seleccionar(clave: string, origen: 'lista' | 'mapa') {
    if (!dia) return
    setSeleccion({ dia, clave })
    if (origen === 'lista' && visitas.find(visita => visita.clave === clave)?.posicion
      && window.matchMedia('(max-width: 800px)').matches) {
      setVistaMovil('mapa')
      requestAnimationFrame(() => botonMapa.current?.focus())
    }
  }

  function verTarjeta(clave: string) {
    seleccionar(clave, 'mapa')
    setVistaMovil('lista')
    requestAnimationFrame(() => tarjeta(clave)?.focus({ preventScroll: true }))
  }

  const nombres = new Map(itinerario.candidatos.map(candidato => [candidato.lugar.id, candidato.lugar.nombre]))
  itinerario.dias.forEach(d => d.bloques.forEach(bloque => {
    if (bloque.restaurante) nombres.set(bloque.restaurante.id, bloque.restaurante.nombre)
  }))
  nombres.set('referencia:inicio', nombreOrigen)
  const avisos = [...new Set(itinerario.advertencias)]
  const numeroAvisos = avisos.length + (itinerario.parcial ? 1 : 0)
  return <section className={`itinerario-por-dias${estiloRute ? ' ruta-compacta' : ''}`} aria-labelledby="itinerario-titulo">
    {estiloRute && <PortadaItinerario configuracion={configuracion} />}
    <div className={estiloRute ? 'ruta-planning' : undefined}>
    <h2 id="itinerario-titulo">Tu itinerario en {destinoNombre}</h2>
    <p>Las horas corresponden a la hora local del destino.</p>
    <p>
      Inicio de cada día: <strong>{nombreOrigen}</strong>
      {alojamiento && alojamiento.direccion !== alojamiento.nombre && (
        <> · {alojamiento.direccion}</>
      )}
    </p>
    {!edicion && (itinerario.parcial || itinerario.advertencias.length > 0) && <details className="itinerario-aviso itinerario-consejos">
      <summary>Antes de tu viaje <span className="itinerario-avisos-cantidad">{numeroAvisos} {numeroAvisos === 1 ? 'aviso' : 'avisos'}</span></summary>
      {itinerario.parcial && <p className="itinerario-plan-parcial">El plan puede dejar tiempo libre o algunos lugares fuera. Revisa las visitas de cada día.</p>}
      {avisos.length > 0 && <ul>{avisos.map(aviso => <li key={aviso}>{aviso}</li>)}</ul>}
    </details>}
    {dia ? <>
      <nav className="itinerario-navegacion" aria-label="Seleccionar día del itinerario">{itinerario.dias.map((elemento, indice) => <button type="button" key={elemento.fecha}
        aria-pressed={elemento.fecha === dia.fecha} onClick={() => { setFechaSeleccionada(elemento.fecha); edicion?.onDia(elemento.fecha); setSeleccion(null) }}>
        Día {indice + 1}<span>{fechaLocal(elemento.fecha)}</span>{edicion?.resumenDia(elemento.fecha) && <span>{edicion.resumenDia(elemento.fecha)}</span>}</button>)}</nav>
      <nav className="itinerario-vistas-movil" aria-label="Vista del día">
        <button type="button" aria-pressed={vistaMovil === 'lista'} aria-controls={`${id}-lista`} onClick={() => setVistaMovil('lista')}>Lista</button>
        <button ref={botonMapa} type="button" aria-pressed={vistaMovil === 'mapa'} aria-controls={`${id}-mapa`} onClick={() => setVistaMovil('mapa')}>Mapa</button>
      </nav>
      <p className="itinerario-seleccion" role="status">{visitaSeleccionada
        ? `Visita ${visitaSeleccionada.numero} seleccionada: ${visitaSeleccionada.nombre}.${visitaSeleccionada.posicion ? '' : ' Ubicación no disponible en el mapa.'}`
        : 'Selecciona una visita en la lista o en el mapa para localizarla.'}</p>
      <div className="itinerario-distribucion" data-vista-movil={vistaMovil}>
        <div id={`${id}-lista`} ref={lista} className="itinerario-lista-panel">
          <ContenidoDia key={dia.fecha} dia={dia} nombres={nombres} visitas={visitas} seleccionada={seleccionActual?.clave ?? null}
            onSeleccionar={clave => seleccionar(clave, 'lista')} edicion={edicion} destinoFotos={estiloRute ? destinoNombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() : undefined} />
        </div>
        <section id={`${id}-mapa`} className="itinerario-mapa-panel" aria-labelledby={`${id}-mapa-titulo`}>
          <h3 id={`${id}-mapa-titulo`}>Visitas del {fechaLocal(dia.fecha)}</h3>
          <p className="itinerario-mapa-ayuda">Los números corresponden al orden de las visitas de este día.</p>
          <MapaProtegido key={dia.fecha} onVerLista={() => setVistaMovil('lista')}>
            <Suspense fallback={<p role="status" className="mapa-cargando">Cargando mapa… La lista sigue disponible.</p>}>
              <MapaItinerario
                  key={dia.fecha}
                  visitas={visitas}
                  dia={dia}
                  origenTrazados={origenTrazados}
                  nombres={nombres}
                  puntoInicio={puntoInicio}
                  seleccion={seleccionActual}
                  onSeleccionar={clave => seleccionar(clave, 'mapa')}
                  onVerTarjeta={verTarjeta}
                />
            </Suspense>
          </MapaProtegido>
        </section>
      </div>
    </> : <p>No hay días disponibles en el itinerario.</p>}
    </div>
  </section>
}
