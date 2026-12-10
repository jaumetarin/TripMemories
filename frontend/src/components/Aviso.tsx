import type { ReactNode, Ref } from 'react'
import './Aviso.css'

export function Aviso({ tipo = 'informacion', children, onCerrar, ref }: {
  tipo?: 'informacion' | 'confirmacion' | 'error'; children: ReactNode; onCerrar?: () => void; ref?: Ref<HTMLDivElement>
}) {
  return <div ref={ref} className={`rute-aviso rute-aviso-${tipo}`} role={tipo === 'error' ? 'alert' : 'status'} tabIndex={tipo === 'error' ? -1 : undefined}>
    <span className="rute-aviso-simbolo" aria-hidden="true">{tipo === 'error' ? '!' : tipo === 'confirmacion' ? '✓' : 'i'}</span>
    <div className="rute-aviso-texto">{children}</div>
    {onCerrar && <button type="button" className="rute-aviso-cerrar" aria-label="Cerrar aviso" onClick={onCerrar}>×</button>}
  </div>
}
