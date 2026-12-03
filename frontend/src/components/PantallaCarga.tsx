import { CargaRuta } from './CargaRuta'

type Props = { tipo: 'lugares' | 'itinerario'; destino: string; compacta?: boolean; enfocar?: boolean }

export function PantallaCarga(props: Props) {
  return <CargaRuta {...props} />
}
