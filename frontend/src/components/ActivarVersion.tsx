import type { ResumenVersionItinerario } from '../viajes'
import { useConfirmacion } from './useConfirmacion'

type Props = {
  version: ResumenVersionItinerario
  ocupado: boolean
  onConfirmar: (version: ResumenVersionItinerario) => void
}

export function ActivarVersion({
  version,
  ocupado,
  onConfirmar,
}: Props) {
  const confirmacion = useConfirmacion()

  async function pedirActivacion() {
    if (ocupado || version.actual) return

    const aceptado = await confirmacion.pedir({
      titulo: `¿Activar la versión ${version.version}?`,
      mensaje: 'Esta versión pasará a ser el itinerario actual. Se conservarán las demás versiones, el álbum y las fotos del viaje.',
      accion: 'Activar versión',
    })

    if (aceptado) onConfirmar(version)
  }

  return <>
    {confirmacion.dialogo}

    {!version.actual && (
      <button
        className="boton boton-acento"
        type="button"
        disabled={ocupado}
        onClick={() => void pedirActivacion()}
      >
        {ocupado ? 'Activando versión…' : 'Activar esta versión'}
      </button>
    )}
  </>
}
