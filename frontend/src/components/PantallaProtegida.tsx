import { Component, useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

function RecuperarPantalla({ onInicio }: { onInicio: () => void }) {
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => { titulo.current?.focus() }, [])
  return <section aria-labelledby="pantalla-error-titulo">
    <h1 id="pantalla-error-titulo" ref={titulo} tabIndex={-1}>No hemos podido abrir esta pantalla.</h1>
    <p>Comprueba tu conexión. Puedes volver al inicio o recargar Rute para intentarlo de nuevo.</p>
    <div className="viajes-acciones">
      <button className="boton boton-secundario" type="button" onClick={onInicio}>Volver al inicio</button>
      <button className="boton boton-acento" type="button" onClick={() => window.location.reload()}>Recargar Rute</button>
    </div>
  </section>
}

// Suspense cubre la espera; el límite conserva la navegación si falla el módulo.
export class PantallaProtegida extends Component<{ children: ReactNode; onInicio: () => void }, { error: boolean }> {
  state = { error: false }
  static getDerivedStateFromError() { return { error: true } }
  render() { return this.state.error ? <RecuperarPantalla onInicio={this.props.onInicio} /> : this.props.children }
}
