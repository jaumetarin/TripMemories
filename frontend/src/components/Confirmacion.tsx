import { useEffect, useRef } from 'react'
import './Confirmacion.css'

export type OpcionesConfirmacion = { titulo: string; mensaje: string; accion: string; destructiva?: boolean }
export function Confirmacion({ opciones, onResolver }: { opciones: OpcionesConfirmacion; onResolver: (aceptar: boolean) => void }) {
  const dialogo = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const elemento = dialogo.current
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null
    elemento?.showModal()
    return () => { elemento?.close(); if (anterior?.isConnected) anterior.focus({ preventScroll: true }) }
  }, [])
  return <dialog ref={dialogo} className="rute-confirmacion" aria-labelledby="rute-confirmacion-titulo" aria-describedby="rute-confirmacion-texto" onCancel={e => { e.preventDefault(); onResolver(false) }}>
    <h2 id="rute-confirmacion-titulo">{opciones.titulo}</h2><p id="rute-confirmacion-texto">{opciones.mensaje}</p>
    <div><button autoFocus type="button" className="boton boton-secundario" onClick={() => onResolver(false)}>Cancelar</button>
      <button type="button" className={`boton ${opciones.destructiva ? 'rute-confirmacion-destructiva' : 'boton-acento'}`} onClick={() => onResolver(true)}>{opciones.accion}</button></div>
  </dialog>
}
