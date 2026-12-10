import { FotoLocal } from './FotoLocal'
import type { ConfiguracionItinerario } from '../api'
import { fotoDestino } from '../fotosDestino'

export function PortadaItinerario({ configuracion }: { configuracion: ConfiguracionItinerario }) {
  const foto = configuracion.destino.nombre.trim().toLowerCase() === 'valencia' ? '/images/revision/valencia-plaza.png' : fotoDestino(configuracion.destino.nombre)
  const fecha = (valor: string) => valor.slice(0, 10).split('-').reverse().join('/')
  return <div className={`resultado-portada${foto ? '' : ' resultado-portada-sin-foto'}`}>
    {foto && <FotoLocal src={foto} alt={`Vista de ${configuracion.destino.nombre}`} />}
    <div><h2>{configuracion.destino.nombre}</h2><p>{fecha(configuracion.disponibilidad.llegada)} — {fecha(configuracion.disponibilidad.salida)}</p><span>{configuracion.disponibilidad.duracionDias} {configuracion.disponibilidad.duracionDias === 1 ? 'día para descubrir' : 'días para descubrir'}</span></div>
  </div>
}
