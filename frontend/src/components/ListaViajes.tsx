import { FotoLocal } from './FotoLocal'
import { useEffect, useState } from 'react'
import type { ResumenViaje } from '../viajes'
import { fotoDestino } from '../fotosDestino'
import { urlMiniatura } from '../recuerdos'
import './ListaViajes.css'

type Props = {
  viajes: ResumenViaje[]; cargando: boolean; error: boolean; abriendo: string | null
  onCrear: () => void; onActualizar: () => void; onAbrir: (id: string) => void
  onAlbum: (id: string) => void; onEliminar: (viaje: ResumenViaje) => void
}
const fecha = (valor: string | null) => valor ? valor.split('-').reverse().join('/') : 'Sin fecha'

function fechaActual() {
  const ahora = new Date()
  return `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(ahora.getDate()).padStart(2, '0')}`
}

function PortadaViaje({ destino, portadaId }: Pick<ResumenViaje, 'destino' | 'portadaId'>) {
  const [miniaturaFallida, setMiniaturaFallida] = useState(false)
  const [fotoFallida, setFotoFallida] = useState(false)
  if (portadaId && !miniaturaFallida) {
    return <img className="coleccion-foto" src={urlMiniatura(portadaId)} alt={`Foto del álbum de ${destino}`}
      loading="lazy" onError={() => setMiniaturaFallida(true)} />
  }

  const foto = fotoDestino(destino)
  if (foto && !fotoFallida) {
    return <FotoLocal className="coleccion-foto" src={foto} alt={`Vista de ${destino}`}
      loading="lazy" onError={() => setFotoFallida(true)} />
  }

  return <div className="coleccion-sin-foto"><img src="/brand/bird.png" alt="" /><span>{destino}</span></div>
}

export function ListaViajes(p: Props) {
  const [filtro, setFiltro] = useState('Todos')
  const [hoy, setHoy] = useState(fechaActual)
  useEffect(() => {
    const reloj = window.setInterval(() => setHoy(fechaActual()), 60000)
    return () => window.clearInterval(reloj)
  }, [])
  const visibles = p.viajes.filter(v => filtro === 'Todos' || (v.fechaFin && (filtro === 'Próximos' ? v.fechaFin >= hoy : v.fechaFin < hoy)))
  return <div className="coleccion-viajes">
    <div className="coleccion-herramientas">
      <div className="coleccion-filtros" role="group" aria-label="Filtrar viajes">
        {['Todos', 'Próximos', 'Anteriores'].map(f => <button key={f} type="button" aria-pressed={filtro === f} onClick={() => setFiltro(f)}>{f}</button>)}
      </div>
      <div className="coleccion-acciones">
        <button type="button" className="boton boton-acento" onClick={p.onCrear}>Crear viaje</button>
        <button type="button" className="coleccion-actualizar" disabled={p.cargando || !!p.abriendo} onClick={p.onActualizar}>{p.cargando ? 'Actualizando…' : 'Actualizar'}</button>
      </div>
    </div>
    <p className="coleccion-ayuda">Tus rutas, guardadas en tu cuenta. «Próximos» incluye los viajes en curso.</p>
    {p.cargando ? <p className="coleccion-estado" role="status">Cargando tus viajes…</p> : p.error ? <button className="boton boton-secundario" onClick={p.onActualizar}>Reintentar carga</button> : <>
      <p className="solo-lectores" role="status">{visibles.length} viajes en {filtro.toLowerCase()}.</p>
      {!visibles.length ? <div className="coleccion-vacia"><img src="/brand/bird.png" alt="" /><h2>{p.viajes.length ? 'No hay viajes en este filtro.' : 'Tu primer destino te espera.'}</h2><p>{p.viajes.length ? 'Prueba con Todos para ver tu colección completa.' : 'Cuando guardes un itinerario, aparecerá aquí.'}</p></div>
        : <ul className="coleccion-tarjetas">{visibles.map(v => (
          <li className="coleccion-tarjeta" key={v.id}>
            <PortadaViaje key={v.portadaId ?? v.destino} destino={v.destino} portadaId={v.portadaId} />
            <div className="coleccion-contenido"><p className="coleccion-destino">{v.destino}</p><h2>{v.titulo}</h2><p className="coleccion-fechas">{fecha(v.fechaInicio)} — {fecha(v.fechaFin)}</p>
              {v.eliminandoRecuerdos && <p className="coleccion-pendiente">Eliminación pendiente. Reintenta para completarla.</p>}
              <div className="coleccion-botones">
                {!v.externo && <button className="boton boton-secundario" type="button" disabled={!!p.abriendo || v.eliminandoRecuerdos} onClick={() => p.onAbrir(v.id)} aria-label={`Abrir itinerario: ${v.titulo}`}>{p.abriendo === v.id ? 'Abriendo…' : 'Itinerario'}</button>}
                <button className="boton boton-secundario" type="button" disabled={!!p.abriendo || v.eliminandoRecuerdos} onClick={() => p.onAlbum(v.id)} aria-label={`Añadir fotos a ${v.titulo}`}>Añadir fotos</button>
              </div>
              <div className="coleccion-pie"><small>{v.externo ? 'Viaje externo' : 'Guardado en tu cuenta'}</small><button type="button" disabled={!!p.abriendo} onClick={() => p.onEliminar(v)} aria-label={`${v.eliminandoRecuerdos ? 'Completar eliminación de' : 'Eliminar viaje:'} ${v.titulo}`}>{v.eliminandoRecuerdos ? 'Completar eliminación' : 'Eliminar'}</button></div>
            </div>
          </li>
        ))}</ul>}
    </>}
  </div>
}
