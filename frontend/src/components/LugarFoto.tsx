import { useEffect, useRef, useState } from 'react'
import { cambiarLugarFoto, consultarFoto, lugaresDeFotos } from '../recuerdos'
import type { Foto } from '../recuerdos'

export function LugarFoto({ foto, onGuardar, onOcupado }: { foto: Foto; onGuardar: (foto: Foto) => void; onOcupado: (valor: boolean) => void }) {
  const [nombre, setNombre] = useState(foto.lugar?.nombre ?? '')
  const [direccion, setDireccion] = useState(foto.lugar?.direccion ?? '')
  const [elegido, setElegido] = useState('')
  const [lugares, setLugares] = useState<NonNullable<Foto['lugar']>[]>([])
  const [consulta, setConsulta] = useState(0)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const peticion = useRef<AbortController | null>(null)
  useEffect(() => {
    const control = new AbortController()
    lugaresDeFotos(control.signal).then(datos => { if (!control.signal.aborted) setLugares(datos) })
      .catch(() => { if (!control.signal.aborted) setError('No se pudieron cargar los lugares existentes. Puedes reintentarlo.') })
    return () => { control.abort(); peticion.current?.abort() }
  }, [consulta])
  async function guardar(quitar = false) {
    if (peticion.current) return
    const control = new AbortController(); peticion.current = control
    setOcupado(true); onOcupado(true); setError(''); setMensaje('')
    try {
      const lugar = elegido ? lugares.find(l => l.id === elegido)! : { nombre: nombre.trim(), direccion: direccion.trim() }
      const actual = await cambiarLugarFoto(foto.id, quitar ? null : lugar, control.signal, foto.revisionLugar ?? 0)
      if (!control.signal.aborted) {
        onGuardar(actual); setNombre(actual.lugar?.nombre ?? ''); setDireccion(actual.lugar?.direccion ?? ''); setElegido('')
        setMensaje(quitar ? 'Lugar retirado.' : 'Lugar guardado.'); setConsulta(v => v + 1)
      }
    } catch (e) {
      if (!control.signal.aborted) {
        setError(e instanceof Error ? e.message : 'No se pudo guardar el lugar.')
        try {
          const actual = await consultarFoto(foto.id,control.signal)
          if (!control.signal.aborted) { onGuardar(actual); setNombre(actual.lugar?.nombre ?? ''); setDireccion(actual.lugar?.direccion ?? ''); setElegido('') }
        } catch { /* Mantener el error y pedir comprobación del estado. */ }
      }
    } finally { if (!control.signal.aborted) { setOcupado(false); onOcupado(false); peticion.current = null } }
  }
  return <form className="foto-lugar" onSubmit={e => { e.preventDefault(); void guardar() }}>
    <h3>Lugar de la fotografía</h3>
    {foto.lugar && <p>Lugar actual: {foto.lugar.nombre}{foto.lugar.direccion ? ' · '+foto.lugar.direccion : ''}</p>}
    <label>Reutilizar un lugar<select disabled={ocupado} value={elegido} onChange={e => setElegido(e.target.value)}>
      <option value="">Introducir un lugar</option>
      {lugares.map(l => <option key={l.id} value={l.id ?? ''}>{l.nombre}{l.direccion ? ' · '+l.direccion : ''}</option>)}
    </select></label>
    {!elegido && <><label>Nombre del lugar<input required maxLength={200} disabled={ocupado} value={nombre} onChange={e => setNombre(e.target.value)} /></label>
      <label>Dirección completa<input required maxLength={500} disabled={ocupado} value={direccion} onChange={e => setDireccion(e.target.value)} placeholder="Calle, número, ciudad y país" /></label></>}
    <button className="boton" type="submit" disabled={ocupado || !elegido && (!nombre.trim() || !direccion.trim())}>{ocupado ? 'Guardando…' : 'Guardar lugar'}</button>
    {foto.lugar && <button className="boton" type="button" disabled={ocupado} onClick={() => void guardar(true)}>Quitar lugar</button>}
    {error && <div role="alert"><p>{error}</p><button className="boton" type="button" disabled={ocupado} onClick={() => setConsulta(v => v + 1)}>Actualizar lugares disponibles</button></div>}
    {mensaje && <p role="status">{mensaje}</p>}
  </form>
}
