import { useEffect, useRef } from 'react'
import type { SubmitEvent } from 'react'
import type { Alojamiento, Destino } from '../api'
import { BuscadorAlojamientos } from '../components/BuscadorAlojamientos'
import { Icon } from '../assets/Icon'
import './DestinoFechas.css'
import './AlojamientoHorarios.css'

type Props = {
  destino: Destino | null; fechaLlegada: string; fechaSalida: string
  horaLlegada: string; horaSalida: string; alojamiento: string; localizado: Alojamiento | null
  sinAlojamiento: boolean; ocupado: boolean; editando: boolean; errores: string[]
  onHoraLlegada: (hora: string) => void; onHoraSalida: (hora: string) => void
  onAlojamiento: (texto: string, seleccionado: Alojamiento | null) => void
  onSinAlojamiento: (sin: boolean) => void
  onAtras: () => void; onContinuar: (evento: SubmitEvent<HTMLFormElement>) => void
}

const fecha = (valor: string) => valor ? valor.split('-').reverse().join('/') : 'Sin elegir'

export function AlojamientoHorarios(p: Props) {
  const titulo = useRef<HTMLHeadingElement>(null)
  const errores = useRef<HTMLDivElement>(null)
  const mensaje = p.errores.filter(Boolean).join('\n')
  useEffect(() => { titulo.current?.focus() }, [])
  useEffect(() => { if (!p.ocupado && mensaje) errores.current?.focus() }, [mensaje, p.ocupado])

  return <form className="destino-fechas alojamiento-pantalla" noValidate onSubmit={p.onContinuar} aria-busy={p.ocupado}>
    <div className="destino-principal">
      <p className="destino-antetitulo">PASO 2 DE 5</p>
      <h1 ref={titulo} id="crear-titulo" tabIndex={-1}>Alojamiento y horarios</h1>
      <fieldset className="alojamiento-datos" disabled={p.ocupado}>
        <legend className="solo-lectores">Horarios y alojamiento del viaje</legend>
        <h2>Entrada / salida</h2>
        <div className="alojamiento-horas">
          <div>
            <label htmlFor="hora-llegada">Hora de llegada</label>
            <input id="hora-llegada" type="time" name="horaLlegada" step={60} required value={p.horaLlegada}
              onChange={e => p.onHoraLlegada(e.target.value)} aria-describedby="alojamiento-ayuda-llegada alojamiento-zona alojamiento-errores" />
            <p id="alojamiento-ayuda-llegada">El día 1 comienza después de tu llegada.</p>
          </div>
          <span className="alojamiento-flecha" aria-hidden="true"><Icon name="flecha" /></span>
          <div>
            <label htmlFor="hora-salida">Hora de salida</label>
            <input id="hora-salida" type="time" name="horaSalida" step={60} required value={p.horaSalida}
              onChange={e => p.onHoraSalida(e.target.value)} aria-describedby="alojamiento-ayuda-salida alojamiento-zona alojamiento-errores" />
            <p id="alojamiento-ayuda-salida">El último día termina antes de tu salida.</p>
          </div>
        </div>
        <p id="alojamiento-zona" className="alojamiento-zona">Horas locales de {p.destino?.nombre ?? 'tu destino'}. La salida debe ser posterior a la llegada.</p>
        <BuscadorAlojamientos destinoId={p.destino?.id ?? null} texto={p.alojamiento} seleccionado={p.localizado}
          activo={!p.sinAlojamiento && !p.ocupado} onCambiar={p.onAlojamiento} />
        <label className="alojamiento-sin"><input type="checkbox" checked={p.sinAlojamiento}
          onChange={e => p.onSinAlojamiento(e.target.checked)} />Continuar sin alojamiento</label>
        {p.sinAlojamiento && <p className="alojamiento-referencia" role="status">Usaremos una ubicación de referencia en {p.destino?.nombre ?? 'el destino'} como punto de inicio.</p>}
      </fieldset>
      <div ref={errores} id="alojamiento-errores" className="destino-errores" role="alert" tabIndex={-1} aria-atomic="true">
        {p.errores.filter(Boolean).map(error => <p key={error}>{error}</p>)}
      </div>
    </div>
    <aside className="destino-lateral" aria-label="Resumen de tu viaje">
      <div className="destino-resumen"><h2>Tu viaje</h2><dl>
        <dt>Destino</dt><dd>{p.destino ? [p.destino.nombre, p.destino.pais].filter(Boolean).join(', ') : 'Sin elegir'}</dd>
        <dt>Llegada</dt><dd>{fecha(p.fechaLlegada)} · {p.horaLlegada || 'Sin hora'}</dd>
        <dt>Salida</dt><dd>{fecha(p.fechaSalida)} · {p.horaSalida || 'Sin hora'}</dd>
        <dt>Alojamiento</dt><dd>{p.localizado?.nombre ?? (p.sinAlojamiento ? 'Sin alojamiento' : p.alojamiento.trim() ? 'Pendiente de seleccionar' : 'Sin especificar')}</dd>
      </dl></div>
      <div className="destino-acciones">
        <button type="button" className="boton boton-secundario" disabled={p.ocupado} onClick={p.onAtras}>Atrás</button>
        <button type="submit" className="boton boton-acento" disabled={p.ocupado}>{p.ocupado ? 'Comprobando…' : p.editando ? 'Volver al resumen' : 'Continuar'}{!p.ocupado && <Icon name="flecha" />}</button>
      </div>
      <p className="destino-estado" role="status">{p.ocupado ? 'Estamos comprobando tu disponibilidad.' : 'El viaje todavía no se guarda. Puedes volver y cambiar estos datos.'}</p>
    </aside>
  </form>
}
