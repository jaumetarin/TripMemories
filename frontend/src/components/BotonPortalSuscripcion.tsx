import { useState } from 'react'
import { abrirStripe } from '../suscripciones'

export function BotonPortalSuscripcion() {
  const [abriendo, setAbriendo] = useState(false)
  const [error, setError] = useState('')

  async function abrir() {
    setAbriendo(true)
    setError('')
    try {
      await abrirStripe('portal')
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se ha podido abrir el portal.')
    } finally {
      setAbriendo(false)
    }
  }

  return <>
    <button className="boton boton-secundario" type="button" disabled={abriendo} onClick={() => void abrir()}>
      {abriendo ? 'Abriendo portal…' : 'Gestionar suscripción'}
    </button>
    {error && <p role="alert">{error}</p>}
  </>
}
