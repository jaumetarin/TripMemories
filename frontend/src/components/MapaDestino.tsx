import { useEffect } from 'react'
import { divIcon } from 'leaflet'
import { MapContainer, Marker, TileLayer, useMap } from 'react-leaflet'
import type { Destino } from '../api'
import 'leaflet/dist/leaflet.css'

const marcador = divIcon({ className: 'destino-marcador', html: '<span></span>', iconSize: [24, 24], iconAnchor: [12, 12] })

function Centrar({ destino }: { destino: Destino }) {
  const mapa = useMap()
  useEffect(() => {
    mapa.setView([destino.latitud, destino.longitud], 12, { animate: false })
    mapa.invalidateSize()
  }, [mapa, destino])
  return null
}

export function MapaDestino({ destino }: { destino: Destino | null }) {
  if (!destino) return <div className="destino-mapa-vacio"><span aria-hidden="true">↗</span><p>Tu próxima ruta empieza aquí.</p><small>Selecciona una ciudad para verla en el mapa.</small></div>
  return <div className="destino-mapa" role="region" aria-label={`Mapa de ${destino.nombre}`}>
    <MapContainer center={[destino.latitud, destino.longitud]} zoom={12} scrollWheelZoom={false}>
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
      <Marker position={[destino.latitud, destino.longitud]} icon={marcador} interactive={false} keyboard={false} />
      <Centrar destino={destino} />
    </MapContainer>
  </div>
}
