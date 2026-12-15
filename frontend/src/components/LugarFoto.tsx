import { useEffect, useRef, useState } from 'react'
import { cambiarLugarFoto } from '../recuerdos'
import type { Foto } from '../recuerdos'

export function LugarFoto({ foto, onGuardar }: { foto: Foto; onGuardar: (foto: Foto) => void }) {
  const [nombre, setNombre] = useState(foto.lugar?.nombre ?? '')
  const [direccion, setDireccion] = useState(foto.lugar?.direccion ?? '')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const peticion = useRef<AbortController | null>(null)
  useEffect(() => () => peticion.current?.abort(), [])
  async function guardar(quitar = false) {
    if (peticion.current) return
    const control = new AbortController(); peticion.current = control
    setOcupado(true); setError(''); setMensaje('')
    try {
      const actual = await cambiarLugarFoto(foto.id, quitar ? null : { nombre: nombre.trim(), direccion: direccion.trim() }, control.signal)
      if (!control.signal.aborted) {
        onGuardar(actual); setNombre(actual.lugar?.nombre ?? ''); setDireccion(actual.lugar?.direccion ?? '')
        setMensaje(quitar ? 'Lugar retirado.' : 'Lugar guardado.')
      }
    } catch (e) { if (!control.signal.aborted) setError(e instanceof Error ? e.message : 'No se pudo guardar el lugar.') }
    finally { if (!control.signal.aborted) { setOcupado(false); peticion.current = null } }
  }
  return <form className="foto-lugar" onSubmit={e => { e.preventDefault(); void guardar() }}>
    <h3>Lugar de la fotografía</h3>
    <p>Indica el nombre y la dirección, aunque el lugar no forme parte del itinerario.</p>
    <label>Nombre del lugar<input required maxLength={200} disabled={ocupado} value={nombre} onChange={e => setNombre(e.target.value)} /></label>
    <label>Dirección completa<input required maxLength={500} disabled={ocupado} value={direccion} onChange={e => setDireccion(e.target.value)} placeholder="Calle, número, ciudad y país" /></label>
    <button className="boton" type="submit" disabled={ocupado || !nombre.trim() || !direccion.trim()}>{ocupado ? 'Guardando…' : 'Guardar lugar'}</button>
    {foto.lugar && <button className="boton" type="button" disabled={ocupado} onClick={() => void guardar(true)}>Quitar lugar</button>}
    {error && <p role="alert">{error}</p>}{mensaje && <p role="status">{mensaje}</p>}
  </form>
}
