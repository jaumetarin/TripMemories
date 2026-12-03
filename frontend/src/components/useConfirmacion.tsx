import { useEffect, useRef, useState } from 'react'
import { Confirmacion } from './Confirmacion'
import type { OpcionesConfirmacion } from './Confirmacion'

export function useConfirmacion() {
  const [opciones, setOpciones] = useState<OpcionesConfirmacion | null>(null)
  const pendiente = useRef<((aceptar: boolean) => void) | null>(null)
  useEffect(() => () => { pendiente.current?.(false); pendiente.current = null }, [])
  function pedir(opciones: OpcionesConfirmacion): Promise<boolean> {
    if (pendiente.current) return Promise.resolve(false)
    return new Promise(resolve => { pendiente.current = resolve; setOpciones(opciones) })
  }
  function resolver(aceptar: boolean) { const resolve = pendiente.current; pendiente.current = null; setOpciones(null); resolve?.(aceptar) }
  return { pedir, dialogo: opciones ? <Confirmacion opciones={opciones} onResolver={resolver} /> : null }
}
