import { useEffect, useRef } from 'react'
import type { Destino } from '../api'
import { BuscadorDestinos } from '../components/BuscadorDestinos'
import { CampoFecha } from '../components/CampoFecha'
import { MapaDestino } from '../components/MapaDestino'
import { Icon } from '../assets/Icon'
import './DestinoFechas.css'

type Props = {
  destino: Destino | null; fechaLlegada: string; fechaSalida: string; fechaMinima: string
  ocupado: boolean; error: string; errorDestino: string
  onDestino: (destino: Destino | null) => void
  onLlegada: (fecha: string) => void; onSalida: (fecha: string) => void
  onVolver: () => void; onContinuar: () => void
}

function fechaVisible(fecha: string) {
  if (!fecha) return 'Sin elegir'
  return fecha.split('-').reverse().join('/')
}

export function DestinoFechas(p: Props) {
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => { titulo.current?.focus() }, [])
  const errores = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!p.ocupado && (p.error || p.errorDestino)) errores.current?.focus() }, [p.error, p.errorDestino, p.ocupado])
  return <form className="destino-fechas" noValidate aria-busy={p.ocupado} onSubmit={e => { e.preventDefault(); p.onContinuar() }}>
    <div className="destino-principal">
      <p className="destino-antetitulo">PASO 1 DE 5</p>
      <h1 ref={titulo} id="crear-titulo" tabIndex={-1}>Destino y fechas</h1>
      <fieldset disabled={p.ocupado} className="destino-datos">
        <legend className="solo-lectores">Destino y fechas de tu viaje</legend>
        <div className="destino-ciudad" id="editar-destino">
          <BuscadorDestinos seleccionado={p.destino} onSeleccionar={p.onDestino} />
          <MapaDestino destino={p.destino} />
        </div>
        <div className="destino-fechas-campos">
          <CampoFecha id="fecha-llegada" nombre="fechaLlegada" etiqueta="Fecha inicio" valor={p.fechaLlegada} fechaMinima={p.fechaMinima} descripcion="destino-ayuda destino-errores" onCambiar={p.onLlegada} />
          <CampoFecha id="fecha-salida" nombre="fechaSalida" etiqueta="Fecha fin" valor={p.fechaSalida} fechaMinima={p.fechaLlegada || p.fechaMinima} descripcion="destino-ayuda destino-errores" onCambiar={p.onSalida} />
          <p id="destino-ayuda">De 1 a 10 días, contando el primero y el último. Puedes empezar hoy o cualquier día posterior.</p>
        </div>
      </fieldset>
      <div id="destino-errores" ref={errores} tabIndex={-1} role="alert" className="destino-errores">
        {p.errorDestino && <p>{p.errorDestino}</p>}{p.error && <p>{p.error}</p>}
      </div>
    </div>
    <aside className="destino-lateral" aria-label="Resumen de tu viaje">
      <div className="destino-resumen"><h2>Tu viaje</h2><dl>
        <dt>Destino</dt><dd>{p.destino ? [p.destino.nombre, p.destino.pais].filter(Boolean).join(', ') : 'Sin elegir'}</dd>
        <dt>Fecha inicio</dt><dd>{fechaVisible(p.fechaLlegada)}</dd>
        <dt>Fecha fin</dt><dd>{fechaVisible(p.fechaSalida)}</dd>
      </dl></div>
      <div className="destino-acciones">
        <button type="button" className="boton boton-secundario" disabled={p.ocupado} onClick={p.onVolver}>Atrás</button>
        <button type="submit" className="boton boton-acento" disabled={p.ocupado}>{p.ocupado ? 'Comprobando…' : 'Continuar'}{!p.ocupado && <Icon name="flecha" />}</button>
      </div>
      <p className="destino-estado" role="status">{p.ocupado ? 'Estamos comprobando las fechas de tu viaje.' : 'Después elegirás el alojamiento y los horarios.'}</p>
    </aside>
  </form>
}
