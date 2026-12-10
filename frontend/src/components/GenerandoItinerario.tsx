import { CargaRuta } from './CargaRuta'

export function GenerandoItinerario({ destino }: { destino: string }) {
  return <CargaRuta tipo="itinerario" destino={destino} principal enfocar />
}
