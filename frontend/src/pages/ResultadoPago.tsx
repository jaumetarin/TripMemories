import { useEffect, useState } from 'react'
import { Aviso } from '../components/Aviso'
import { peticionApi } from '../sesion'
import './ResultadoPago.css'

type Estado = 'PENDIENTE' | 'ACTIVO' | 'FALLIDO' | 'CANCELADO'
interface Resultado { estado: Estado; mensaje: string; reintentar?: boolean }

const comprobando: Resultado = { estado: 'PENDIENTE', mensaje: 'Estamos comprobando tu pago.' }
const titulos: Record<Estado, string> = {
  PENDIENTE: 'Comprobando tu pago',
  ACTIVO: 'Premium activo',
  FALLIDO: 'Pago sin confirmar',
  CANCELADO: 'Pago cancelado',
}

export function ResultadoPago({ sessionId, cancelado, onPlanes }: {
  sessionId: string | null
  cancelado: boolean
  onPlanes: () => void
}) {
  const [intento, setIntento] = useState(0)
  const [consulta, setConsulta] = useState(comprobando)

  useEffect(() => {
    if (cancelado || !sessionId) return
    const ruta = `/api/suscripciones/checkout/${encodeURIComponent(sessionId)}`
    const control = new AbortController()
    const limite = AbortSignal.timeout(20000)
    const signal = AbortSignal.any([control.signal, limite])
    let siguiente: number | undefined
    const alAgotar = () => {
      window.clearTimeout(siguiente)
      setConsulta({ estado: 'PENDIENTE', mensaje: 'El pago sigue pendiente de confirmación.', reintentar: true })
    }

    async function consultar() {
      try {
        const respuesta = await peticionApi(ruta, { signal })
        const datos = await respuesta.json().catch(() => null)
        if (signal.aborted) return
        if (!respuesta.ok || datos?.sessionId !== sessionId || typeof datos.mensaje !== 'string'
          || typeof datos.estado !== 'string' || !Object.hasOwn(titulos, datos.estado)) {
          throw new Error(!respuesta.ok && typeof datos?.mensaje === 'string'
            ? datos.mensaje : 'No se ha podido comprobar el pago.')
        }
        setConsulta({ estado: datos.estado, mensaje: datos.mensaje })
        if (datos.estado === 'PENDIENTE') {
          siguiente = window.setTimeout(consultar, 1500)
        } else {
          limite.removeEventListener('abort', alAgotar)
          if (datos.estado === 'ACTIVO') window.dispatchEvent(new Event('suscripcion-actualizada'))
        }
      } catch (fallo) {
        if (signal.aborted) return
        limite.removeEventListener('abort', alAgotar)
        setConsulta({
          estado: 'FALLIDO', reintentar: true,
          mensaje: fallo instanceof Error ? fallo.message : 'No se ha podido comprobar el pago.',
        })
      }
    }

    limite.addEventListener('abort', alAgotar, { once: true })
    void consultar()
    return () => {
      limite.removeEventListener('abort', alAgotar)
      window.clearTimeout(siguiente)
      control.abort()
    }
  }, [sessionId, cancelado, intento])

  const resultado: Resultado = cancelado
    ? { estado: 'CANCELADO', mensaje: 'Has salido de Stripe antes de confirmar el pago.' }
    : sessionId ? consulta : { estado: 'FALLIDO', mensaje: 'Falta el identificador de esta sesión de pago.' }
  const tipo = resultado.estado === 'FALLIDO' ? 'error' : resultado.estado === 'ACTIVO' ? 'confirmacion' : 'informacion'

  return <section className="resultado-pago" aria-labelledby="resultado-pago-titulo"
    aria-busy={!cancelado && Boolean(sessionId) && resultado.estado === 'PENDIENTE' && !resultado.reintentar}>
    <h1 id="resultado-pago-titulo">{titulos[resultado.estado]}</h1>
    <Aviso tipo={tipo}>{resultado.mensaje}</Aviso>
    <div className="resultado-pago-acciones">
      {resultado.reintentar && <button className="boton boton-acento" type="button" onClick={() => {
        setConsulta(comprobando)
        setIntento(actual => actual + 1)
      }}>Comprobar de nuevo</button>}
      <button className="boton boton-secundario" type="button" onClick={onPlanes}>Ver planes</button>
    </div>
  </section>
}
