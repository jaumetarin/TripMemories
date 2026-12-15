import { useEffect } from 'react'
import { latLngBounds } from 'leaflet'
import { CircleMarker, MapContainer, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet'
import type { LugarCompartido } from '../compartidos'
import { urlTeselasMapa, atribucionMapa } from '../configuracionMapa'
import 'leaflet/dist/leaflet.css'

interface Props { lugares: { indice: number; lugar: LugarCompartido }[]; seleccion: number | null; onSeleccion: (indice: number) => void }
function Encuadre({ lugares, seleccion }: Props) {
  const mapa = useMap()
  useEffect(() => {
    mapa.invalidateSize()
    const seleccionado = lugares.find(v => v.indice === seleccion)
    mapa.stop()
    if (seleccionado) mapa.setView([seleccionado.lugar.latitud!, seleccionado.lugar.longitud!], 16, { animate: false })
    else if (lugares.length) mapa.fitBounds(latLngBounds(lugares.map(v => [v.lugar.latitud!, v.lugar.longitud!])), { padding: [35, 35], maxZoom: 15, animate: false })
  }, [mapa, lugares, seleccion])
  return null
}
export default function MapaCompartido(p: Props) {
  if (!p.lugares.length) return <p>No hay ubicaciones disponibles para este día. Puedes consultar el itinerario en la lista.</p>
  return <MapContainer center={[p.lugares[0].lugar.latitud!, p.lugares[0].lugar.longitud!]} zoom={14} zoomAnimation={false} scrollWheelZoom={false} style={{ height: '28rem', width: '100%', borderRadius: '1rem' }}>
    <TileLayer url={urlTeselasMapa} attribution={atribucionMapa} referrerPolicy="origin" />
    <Encuadre {...p} />
    {p.lugares.map(v => <CircleMarker key={v.indice} center={[v.lugar.latitud!, v.lugar.longitud!]} radius={p.seleccion === v.indice ? 13 : 9}
      pathOptions={{ color: p.seleccion === v.indice ? '#b3410a' : '#007c70', fillOpacity: .8 }} eventHandlers={{ click: () => p.onSeleccion(v.indice) }}>
      <Tooltip>{v.lugar.nombre}</Tooltip><Popup>{v.lugar.nombre}<br />{v.lugar.direccion}</Popup>
    </CircleMarker>)}
  </MapContainer>
}
