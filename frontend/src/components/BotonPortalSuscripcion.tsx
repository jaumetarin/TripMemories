import { useEffect, useState } from 'react'
import { Aviso } from './Aviso'
import { abrirStripe } from '../suscripciones'

export function BotonPortalSuscripcion() {
  const [abriendo, setAbriendo] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const alVolver = () => setAbriendo(false)
    window.addEventListener('pageshow', alVolver)
    return () => window.removeEventListener('pageshow', alVolver)
  }, [])

  async function abrir() {
    if (abriendo) return
    setAbriendo(true)
    setError('')
    try {
      await abrirStripe('portal')
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se ha podido abrir el portal.')
      setAbriendo(false)
    }
  }

  return <>
    <button className="boton boton-secundario" type="button" disabled={abriendo} onClick={() => void abrir()}>
      {abriendo ? 'Abriendo portal…' : 'Gestionar suscripción'}
    </button>
    {error && <Aviso tipo="error">{error}</Aviso>}
  </>
}
