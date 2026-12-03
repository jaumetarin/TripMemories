import { FotoLocal } from '../components/FotoLocal'
import { useEffect, useRef } from 'react'
import type { CategoriaPreferencia, ConfiguracionItinerario, ConsumoGeneracion, OpcionesGastoDistancia } from '../api'
import { Icon } from '../assets/Icon'
import { estadosLugar, etiquetasEstado, simbolosEstado } from '../components/estadosLugar'
import { MapaDestino } from '../components/MapaDestino'
import { GenerandoItinerario } from '../components/GenerandoItinerario'
import '../components/PrioridadLugar.css'
import './RevisarPlan.css'

export type CampoPlan = 'destino' | 'fechas' | 'horarios' | 'alojamiento' | 'intereses' | 'exclusiones' | 'gasto' | 'distancia' | 'ritmo' | 'lugares'

type Props = {
  configuracion: ConfiguracionItinerario
  confirmada: boolean
  confirmando: boolean
  errorConfirmacion: string
  generando: boolean
  errorGeneracion: string
  problemasObligatorios: string[]
  itinerarioDisponible: boolean
  consumo: ConsumoGeneracion | null
  cargandoConsumo: boolean
  errorConsumo: string
  onActualizarConsumo: () => void
  catalogo: CategoriaPreferencia[]
  opcionesGastoDistancia: OpcionesGastoDistancia | null
  onEditar: (campo: CampoPlan) => void
  onAtras: () => void
  onConfirmar: () => void
  onGenerar: () => void
}

function mostrarFecha(valor: string) {
  // Solo formateamos para la pantalla; no calculamos ni validamos la duración.
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
    .format(new Date(valor.split('T')[0] + 'T12:00:00'))
}

export function RevisarPlan({ configuracion, confirmada, confirmando, errorConfirmacion,
  generando, errorGeneracion, problemasObligatorios, itinerarioDisponible, catalogo,
  opcionesGastoDistancia, consumo, cargandoConsumo, errorConsumo, onActualizarConsumo,
  onEditar, onAtras, onConfirmar, onGenerar }: Props) {
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => { titulo.current?.focus() }, [])
  const errorConfirmacionRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => { if (errorConfirmacion && !confirmando) errorConfirmacionRef.current?.focus() }, [errorConfirmacion, confirmando])
  const errorGeneracionRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (errorGeneracion && !generando) {
      errorGeneracionRef.current?.focus()
    }
  }, [errorGeneracion, generando])

  const {
    destino,
    disponibilidad,
    alojamientoLocalizado,
    preferencias,
    ritmo,
  } = configuracion
  const ciudad = destino.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const foto = ['valencia', 'madrid', 'milan', 'berlin'].find(nombre => ciudad === nombre)
  const nombreCategoria = (codigo: string) => catalogo.find(categoria => categoria.codigo === codigo)?.nombre ?? codigo
  const nombreSubcategoria = (codigo: string) => catalogo.flatMap(categoria => categoria.subcategorias)
    .find(subcategoria => subcategoria.codigo === codigo)?.nombre ?? codigo
  const nivelGasto = opcionesGastoDistancia?.nivelesGasto.find(nivel => nivel.codigo === preferencias.nivelGasto)
  const seleccionesOrdenadas = [...configuracion.selecciones].sort((a, b) => estadosLugar.indexOf(a.estado) - estadosLugar.indexOf(b.estado))
  const exclusiones = [
    preferencias.categoriasExcluidas.length > 0
      ? 'Categorías completas: ' + preferencias.categoriasExcluidas.map(nombreCategoria).join(', ') : '',
    preferencias.subcategoriasExcluidas.length > 0
      ? 'Actividades: ' + preferencias.subcategoriasExcluidas.map(nombreSubcategoria).join(', ') : '',
  ].filter(Boolean)

  const apartados: { campo: CampoPlan; titulo: string; valores: string[]; ayuda?: string }[] = [
    { campo: 'destino', titulo: 'Destino', valores: [[...new Set([destino.nombre, destino.region, destino.pais].filter(Boolean))].join(', ')] },
    { campo: 'fechas', titulo: 'Fechas', valores: [
      'Del ' + mostrarFecha(disponibilidad.llegada) + ' al ' + mostrarFecha(disponibilidad.salida)
      + ' · ' + disponibilidad.duracionDias + (disponibilidad.duracionDias === 1 ? ' día' : ' días'),
    ] },
    { campo: 'horarios', titulo: 'Llegada / salida', valores: [
      disponibilidad.llegada.split('T')[1].slice(0, 5) + ' / ' + disponibilidad.salida.split('T')[1].slice(0, 5),
    ], ayuda: 'Llegada el primer día y salida el último. Horas locales del destino.' },
    {
    campo: 'alojamiento',
    titulo: 'Alojamiento y punto de partida',
    valores: alojamientoLocalizado
      ? [...new Set([
        alojamientoLocalizado.nombre,
        alojamientoLocalizado.direccion,
      ])]
      : [
        'Sin alojamiento indicado',
        `Referencia del destino: ${destino.nombre}`,
      ],
    ayuda: alojamientoLocalizado
      ? 'Cada día comenzará en esta ubicación. El recorrido no incluye el trayecto de regreso.'
      : 'Cada día comenzará en una ubicación de referencia del destino. Puedes seleccionar un alojamiento para cambiarla.',
  },
      { campo: 'intereses', titulo: 'Intereses', valores: [
      preferencias.intereses.map(nombreCategoria).join(', ') || 'Sin intereses seleccionados',
    ] },
    { campo: 'exclusiones', titulo: 'A evitar', valores: exclusiones.length > 0 ? exclusiones : ['Sin preferencias para evitar'] },
    { campo: 'lugares', titulo: 'Lugares y prioridades', valores: configuracion.selecciones.length
      ? [...configuracion.selecciones].sort((a, b) => estadosLugar.indexOf(a.estado) - estadosLugar.indexOf(b.estado))
        .map(s => `${etiquetasEstado[s.estado]}: ${s.lugar.nombre}`)
      : ['Sin lugares seleccionados; te propondremos visitas según tus preferencias.'],
      ayuda: 'El plan debe incluir todos los obligatorios. Los preferidos se incluyen cuando encajan y los evitados quedan fuera. Si falta un horario, tendrás que confirmarlo.' },
    { campo: 'gasto', titulo: 'Nivel de gasto', valores: [nivelGasto?.nombre ?? 'Sin seleccionar'],
      ayuda: opcionesGastoDistancia?.significadoGasto },
    { campo: 'distancia', titulo: 'Distancia deseada entre actividades',
      valores: [preferencias.distanciaKm === null ? 'Sin seleccionar' : preferencias.distanciaKm + ' km'],
      ayuda: opcionesGastoDistancia?.significadoDistancia },
    { campo: 'ritmo', titulo: 'Comida, descansos y margen', valores: [
      `Comida: ${ritmo.comidaInicio.slice(0, 5)}–${ritmo.comidaFin.slice(0, 5)}`,
      `Descanso: ${ritmo.descansoDuracionMinutos} min cada ${ritmo.descansoCadaMinutos} min de actividad`,
      `Margen: ${ritmo.margenMinutos} min entre actividades`,
    ], ayuda: 'La franja de comida se reserva completa. El margen se suma al trayecto a pie.' },
  ]

  if (generando) return <GenerandoItinerario destino={destino.nombre} />

  return (
    <div className="revision-plan" aria-busy={confirmando}>
      <p className="destino-antetitulo">PASO 5 DE 5</p>
      <h1 ref={titulo} id="crear-titulo" tabIndex={-1}>Revisar itinerario</h1>
      <p className="revision-introduccion">Todo listo para dar forma a tu viaje. Revisa los detalles antes de continuar.</p>
      <div className="revision-resumen">
        <div className="revision-portada">{foto ? <FotoLocal src={`/images/revision/${foto}.png`} alt={`Vista de ${destino.nombre}`} /> : <MapaDestino destino={destino} />}</div>
      <div className="revision-tarjetas" aria-label="Detalles del plan">
        {apartados.map(apartado => (
          <section className="revision-tarjeta" key={apartado.campo} aria-labelledby={'revision-' + apartado.campo}>
            <div className="revision-tarjeta-contenido">
              <h2 id={'revision-' + apartado.campo}>{apartado.titulo}</h2>
              {apartado.campo === 'lugares' && seleccionesOrdenadas.length > 0
                ? <ul className="revision-prioridades">{seleccionesOrdenadas.map(seleccion => <li key={seleccion.lugar.id}>
                  <span className={`prioridad prioridad-etiqueta ${seleccion.estado}`}><span aria-hidden="true">{simbolosEstado[seleccion.estado]}</span>{etiquetasEstado[seleccion.estado]}</span>
                  <span>{seleccion.lugar.nombre}</span>
                </li>)}</ul>
                : apartado.valores.map(valor => <p className="revision-valor" key={valor}>{valor}</p>)}
              {apartado.ayuda && <p className="revision-ayuda">{apartado.ayuda}</p>}
            </div>
            <button className="revision-editar" type="button" aria-label={'Editar ' + apartado.titulo.toLowerCase()}
              disabled={confirmando || generando} onClick={() => onEditar(apartado.campo)}>Editar</button>
          </section>
        ))}
      </div>

      </div>
      <p className="revision-nota"><Icon name="informacion" />
        <span>Confirma los datos de este resumen. Si editas algún apartado, tendrás que confirmar de nuevo. El viaje todavía no se guarda.</span>
      </p>
      <div className="revision-estado" role="status" aria-live="polite">
        {generando ? 'Generando tu itinerario. Puede tardar unos minutos…' : confirmando ? 'Comprobando toda la configuración…' : confirmada
          ? 'Configuración confirmada. Estos son los últimos valores validados para tu itinerario.'
          : 'Configuración pendiente de confirmar.'}
      </div>
      {errorConfirmacion && <p ref={errorConfirmacionRef} tabIndex={-1} className="error-viaje" role="alert">{errorConfirmacion}</p>}
      {errorGeneracion && <div className="error-viaje" role="alert" ref={errorGeneracionRef} tabIndex={-1}>
        <p>{errorGeneracion}</p>
        {problemasObligatorios.length > 0 && <>
          <ul className="revision-problemas">{problemasObligatorios.map(problema => <li key={problema}>{problema}</li>)}</ul>
          <div className="revision-corregir">
            <button type="button" className="boton" onClick={() => onEditar('lugares')}>Revisar lugares obligatorios</button>
            <button type="button" className="boton" onClick={() => onEditar('fechas')}>Cambiar fechas y disponibilidad</button>
          </div>
        </>}
      </div>}
      <div className="revision-consumo" role="status" aria-live="polite">
        {generando ? <p>La disponibilidad se actualizará cuando termine la generación.</p>
          : cargandoConsumo ? <p>Consultando las generaciones disponibles…</p>
          : errorConsumo ? <p>{errorConsumo}</p>
          : consumo && <>
            {consumo.enCurso && <p>Ya se está preparando un itinerario en esta sesión. Espera a que termine.</p>}
            <p>Generaciones nuevas de tu cuenta: {consumo.restantes} de {consumo.limite} en la ventana móvil de 60 minutos; {consumo.restantesMensuales} de {consumo.limiteMensual} este mes.</p>
            <p>{consumo.restantes === consumo.limite
              ? 'No hay generaciones consumidas en los últimos 60 minutos.'
              : `La próxima disponibilidad horaria se recupera el ${new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }).format(new Date(consumo.reinicio))}.`}{' '}
              La mensual se renueva el {new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }).format(new Date(consumo.reinicioMensual))} (hora de Madrid).</p>
            {(consumo.restantes === 0 || consumo.restantesMensuales === 0) && <p>Has agotado una cuota. Puedes comprobar si existe un resultado vigente para estos mismos datos; si no existe, tendrás que esperar a la renovación.</p>}
          </>}
        {!generando && <button type="button" disabled={cargandoConsumo} onClick={onActualizarConsumo}>
          {errorConsumo ? 'Reintentar consulta' : 'Actualizar disponibilidad'}
        </button>}
      </div>
      <div className="revision-acciones">
        <button className="boton boton-secundario revision-atras" type="button" disabled={confirmando || generando} onClick={onAtras}>Atrás</button>
        {confirmada ? (
          <button className="boton boton-acento" type="button"
            disabled={generando || problemasObligatorios.length > 0 || !itinerarioDisponible && (cargandoConsumo || !consumo || consumo.enCurso)} onClick={onGenerar}>
            {generando ? 'Generando itinerario…' : itinerarioDisponible ? 'Ver itinerario'
              : problemasObligatorios.length > 0 ? 'Revisa los lugares obligatorios'
              : (consumo?.restantes === 0 || consumo?.restantesMensuales === 0) ? 'Comprobar si existe un itinerario'
              : errorGeneracion ? 'Reintentar generación' : 'Generar itinerario'} <Icon name="flecha" />
          </button>
        ) : (
          <button className="boton boton-acento" type="button" disabled={confirmando} onClick={onConfirmar}>
            {confirmando ? 'Confirmando…' : errorConfirmacion ? 'Reintentar confirmación' : 'Confirmar configuración'} <Icon name="flecha" />
          </button>
        )}
      </div>
      <p className="revision-generacion">Confirmar la configuración no genera actividades. El itinerario se crea al pulsar «Generar itinerario» y todavía no se guarda.</p>
    </div>
  )
}
