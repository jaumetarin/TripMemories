import { useState } from 'react'
import type { SubmitEvent } from 'react'
import type { ViajeGuardado } from '../viajes'
import ItinerarioPorDias from './ItinerarioPorDias'
import { CandidatosLugares } from './CandidatosLugares'
import '../pages/ResultadoItinerario.css'
import './DetalleViaje.css'

type Props = {
  viaje: ViajeGuardado; titulo: string; ocupado: boolean; guardando: boolean
  onTitulo: (titulo: string) => void; onGuardarTitulo: (evento: SubmitEvent<HTMLFormElement>) => void
  onVolver: () => void; onAlbum: () => void; onConfiguracion: () => void
  onActividades: () => void; onEliminar: () => void; onRecargar: () => void
}

export function DetalleViaje(p: Props) {
  const [vista, setVista] = useState<'plan' | 'candidatos'>('plan')
  const pendiente = p.titulo.trim() !== p.viaje.resumen.titulo
  const programados = new Set(p.viaje.itinerario.dias.flatMap(d => d.bloques.flatMap(b => b.candidato ? [b.candidato.lugar.id] : [])))
  return <div className="resultado-itinerario detalle-viaje">
    <button className="detalle-volver" type="button" disabled={p.ocupado} onClick={p.onVolver}>← Volver a Mis viajes</button>
    <div className="detalle-barra" aria-label="Acciones del viaje">
      <button className="boton boton-secundario" type="button" disabled={p.ocupado} onClick={p.onAlbum}>Ver álbum y añadir fotos</button>
      <button className="boton boton-secundario" type="button" disabled={p.ocupado || pendiente} onClick={p.onConfiguracion}>Editar configuración</button>
      <button className="boton boton-acento" type="button" disabled={p.ocupado || pendiente} onClick={p.onActividades}>Editar actividades</button>
    </div>
    <p className="detalle-guardado">Guardado en tu cuenta. Consultarlo no consume una generación.</p>
    <p className="detalle-fecha">Último guardado: {new Intl.DateTimeFormat('es-ES', {dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Madrid'}).format(new Date(p.viaje.resumen.actualizadoEn))}</p>
    {pendiente && <p className="detalle-pendiente" role="status">Guarda o descarta el título pendiente antes de editar la configuración o las actividades.</p>}
    <details className="detalle-titulo"><summary>Cambiar título del viaje</summary>
      <form onSubmit={p.onGuardarTitulo} aria-busy={p.guardando}>
        <label htmlFor="editar-titulo-viaje">Título del viaje</label>
        <input id="editar-titulo-viaje" value={p.titulo} onChange={e => p.onTitulo(e.target.value)} maxLength={160} required disabled={p.ocupado} />
        <div className="detalle-titulo-acciones">
          <button type="submit" className="boton boton-acento" disabled={p.ocupado || !p.titulo.trim() || !pendiente}>{p.guardando ? 'Guardando…' : 'Guardar título'}</button>
          <button type="button" className="boton boton-secundario" disabled={p.ocupado} onClick={p.onRecargar}>{pendiente ? 'Descartar cambios y recargar' : 'Recargar viaje'}</button>
        </div>
        {pendiente && <p className="detalle-fecha">El nuevo título está pendiente de guardar.</p>}
      </form>
    </details>
    <nav className="resultado-vistas" aria-label="Vistas del viaje guardado">
      <button type="button" aria-current={vista === 'plan' ? 'page' : undefined} onClick={() => setVista('plan')}>Itinerario por días</button>
      <button type="button" aria-current={vista === 'candidatos' ? 'page' : undefined} onClick={() => setVista('candidatos')}>Lugares considerados</button>
    </nav>
    {vista === 'plan' ? <ItinerarioPorDias estiloRute key={`${p.viaje.resumen.id}:${p.viaje.resumen.revision}`} itinerario={p.viaje.itinerario} configuracion={p.viaje.configuracion}
      origenTrazados={{tipo:'viaje',id:p.viaje.resumen.id,revision:p.viaje.resumen.revision}} />
      : <CandidatosLugares candidatos={p.viaje.itinerario.candidatos} fallback={p.viaje.itinerario.evaluacionFallback} programados={programados} />}
    <div className="detalle-pie"><button type="button" className="detalle-volver" disabled={p.ocupado} onClick={p.onVolver}>← Volver a Mis viajes</button>
      <button type="button" className="detalle-eliminar" disabled={p.ocupado} onClick={p.onEliminar}>Eliminar viaje</button></div>
  </div>
}
