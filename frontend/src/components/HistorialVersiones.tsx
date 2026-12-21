import { useEffect, useId, useRef, useState } from 'react'
import { listarVersionesViaje } from '../viajes'
import type { ResumenVersionItinerario } from '../viajes'
import { Aviso } from './Aviso'
import './HistorialVersiones.css'

type Props = {
  viajeId: string
  onConsultar: (version: ResumenVersionItinerario) => void
  onCerrar: () => void
}

export function HistorialVersiones({
  viajeId,
  onConsultar,
  onCerrar,
}: Props) {
  const [versiones, setVersiones] = useState<ResumenVersionItinerario[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  const titulo = useRef<HTMLHeadingElement>(null)
  const aviso = useRef<HTMLDivElement>(null)
  const tituloId = useId()

  useEffect(() => {
    titulo.current?.focus()
  }, [])

  useEffect(() => {
    if (error) aviso.current?.focus()
  }, [error])

  useEffect(() => {
    const controlador = new AbortController()

    setCargando(true)
    setError('')
    setVersiones([])

    listarVersionesViaje(viajeId, controlador.signal)
      .then(datos => {
        if (!controlador.signal.aborted) setVersiones(datos)
      })
      .catch(fallo => {
        if (!controlador.signal.aborted) {
          setError(fallo instanceof Error && fallo.name === 'Error'
            ? fallo.message
            : 'No se ha podido cargar el historial. Vuelve a intentarlo.')
        }
      })
      .finally(() => {
        if (!controlador.signal.aborted) setCargando(false)
      })

    return () => controlador.abort()
  }, [viajeId, intento])

  return <section className="historial-versiones" aria-labelledby={tituloId}>
    <button className="boton boton-secundario" type="button" onClick={onCerrar}>
      ← Volver al viaje actual
    </button>

    <h2 id={tituloId} ref={titulo} tabIndex={-1}>Historial de versiones</h2>
    <p>Consulta las versiones guardadas. Abrir una versión no cambia el itinerario activo.</p>

    <button className="boton boton-secundario" type="button"
      disabled={cargando} onClick={() => setIntento(valor => valor + 1)}>
      {cargando ? 'Cargando historial…' : 'Actualizar historial'}
    </button>

    {cargando ? <p role="status">Cargando las versiones del viaje…</p>
      : error ? <Aviso tipo="error" ref={aviso}>{error}</Aviso>
      : versiones.length === 0 ? <p>No hay versiones guardadas para este viaje.</p>
      : <ul className="historial-versiones-lista">
        {versiones.map(version => <li key={version.id}>
          <div>
            <h3>Versión {version.version}</h3>
            <span>{version.actual ? 'Actual' : 'Anterior'}</span>
            {version.etiqueta && <span className="historial-versiones-etiqueta">{version.etiqueta}</span>}
          </div>
          <button className="boton boton-secundario" type="button"
            onClick={() => onConsultar(version)}>
            Consultar versión {version.version}
          </button>
        </li>)}
      </ul>}
  </section>
}
