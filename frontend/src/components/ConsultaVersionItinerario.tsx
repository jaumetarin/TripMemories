import { useEffect, useId, useRef, useState } from 'react'
import { obtenerVersionViaje } from '../viajes'
import type {
  ResumenVersionItinerario,
  VersionItinerario,
} from '../viajes'
import { Aviso } from './Aviso'
import { ActivarVersion } from './ActivarVersion'
import ItinerarioPorDias from './ItinerarioPorDias'
import './HistorialVersiones.css'

type Props = {
  viajeId: string
  versionId: string
  ocupado?: boolean
  onVolver: () => void
  onActivar?: (version: ResumenVersionItinerario) => void
}

export function ConsultaVersionItinerario({
  viajeId,
  versionId,
  ocupado = false,
  onVolver,
  onActivar,
}: Props) {
  const [version, setVersion] = useState<VersionItinerario | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  const titulo = useRef<HTMLHeadingElement>(null)
  const aviso = useRef<HTMLDivElement>(null)
  const tituloId = useId()

  useEffect(() => {
    titulo.current?.focus()
  }, [viajeId, versionId])

  useEffect(() => {
    if (error && !cargando) aviso.current?.focus()
  }, [error, cargando])

  useEffect(() => {
    const controlador = new AbortController()

    setCargando(true)
    setError('')
    setVersion(null)

    obtenerVersionViaje(viajeId, versionId, controlador.signal)
      .then(datos => {
        if (!controlador.signal.aborted) setVersion(datos)
      })
      .catch(fallo => {
        if (!controlador.signal.aborted) {
          setError(fallo instanceof Error && fallo.name === 'Error'
            ? fallo.message
            : 'No se ha podido cargar esta versión. Vuelve a intentarlo.')
        }
      })
      .finally(() => {
        if (!controlador.signal.aborted) setCargando(false)
      })

    return () => controlador.abort()
  }, [viajeId, versionId, intento])

  const visible = version?.viajeId === viajeId
    && version.resumen.id === versionId ? version : null

  return <section className="historial-versiones consulta-version"
    aria-labelledby={tituloId}>
    <button className="boton boton-secundario" type="button"
      disabled={ocupado} onClick={onVolver}>
      ← Volver al historial
    </button>

    <h2 id={tituloId} ref={titulo} tabIndex={-1}>
      {visible ? `Versión ${visible.resumen.version}` : 'Consultar versión'}
    </h2>

    <p>Consultar esta versión no cambia el itinerario actual. Activarla requiere confirmación.</p>

    <button className="boton boton-secundario" type="button"
      disabled={cargando || ocupado} onClick={() => setIntento(valor => valor + 1)}>
      {cargando ? 'Cargando versión…' : 'Actualizar consulta'}
    </button>

    {cargando ? <p role="status">Cargando el itinerario guardado…</p>
      : error ? <Aviso tipo="error" ref={aviso}>{error}</Aviso>
      : visible && <>
        <p className="consulta-version-estado">
          {visible.resumen.actual ? 'Versión actual' : 'Versión anterior'}
        </p>

        {onActivar && (
          <ActivarVersion
            version={visible.resumen}
            ocupado={ocupado}
            onConfirmar={onActivar}
          />
        )}

        <div className="resultado-itinerario">
          <ItinerarioPorDias
            key={`${viajeId}:${versionId}`}
            estiloRute
            configuracion={visible.configuracion}
            itinerario={visible.itinerario}
            origenTrazados={{
              tipo: 'version',
              id: viajeId,
              versionId,
            }}
          />
        </div>
      </>}
  </section>
}
