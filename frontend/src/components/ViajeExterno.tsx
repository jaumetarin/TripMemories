import { Aviso } from './Aviso'
import { useEffect, useRef, useState } from 'react'
import { crearViajeExterno } from '../recuerdos'
import type { Album } from '../recuerdos'

export function ViajeExterno({ usuarioId, onCreado, onCancelar }: { usuarioId: string; onCreado: (album: Album) => void; onCancelar: () => void }) {
  const [titulo, setTitulo] = useState('')
  const [destino, setDestino] = useState('')
  const [inicio, setInicio] = useState('')
  const [fin, setFin] = useState('')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const control = useRef<AbortController | null>(null)
  useEffect(() => () => control.current?.abort(), [])
  return <form className="foto-lugar" onSubmit={async e => {
    e.preventDefault()
    if (control.current) return
    const peticion = new AbortController(); control.current = peticion
    setOcupado(true); setError('')
    try {
      const album = await crearViajeExterno({ titulo: titulo.trim(), destino: destino.trim(), fechaInicio: inicio || null, fechaFin: fin || null }, peticion.signal, usuarioId)
      if (!peticion.signal.aborted) onCreado(album)
    } catch (e) { if (!peticion.signal.aborted) setError((e instanceof Error ? e.message : 'No se pudo guardar el viaje.') + ' Si reintentas con los mismos datos, se recuperará el viaje ya creado.') }
    finally { if (!peticion.signal.aborted) { setOcupado(false); control.current = null } }
  }}>
    <h2>Registrar un viaje externo</h2>
    <p>Guarda las fotos de un viaje que organizaste por tu cuenta. Las fechas son opcionales.</p>
    <label>Título<input autoFocus required maxLength={160} value={titulo} disabled={ocupado} onChange={e => setTitulo(e.target.value)} /></label>
    <label>Destino<input required maxLength={160} value={destino} disabled={ocupado} onChange={e => setDestino(e.target.value)} /></label>
    <label>Fecha de inicio<input type="date" value={inicio} required={!!fin} disabled={ocupado} onChange={e => setInicio(e.target.value)} /></label>
    <label>Fecha de fin<input type="date" value={fin} min={inicio || undefined} required={!!inicio} disabled={ocupado} onChange={e => setFin(e.target.value)} /></label>
    {error && <Aviso tipo="error">{error}</Aviso>}
    <button className="boton" type="submit" disabled={ocupado || !titulo.trim() || !destino.trim()}>{ocupado ? 'Guardando…' : 'Crear viaje y álbum'}</button>
    <button className="boton" type="button" disabled={ocupado} onClick={onCancelar}>Cancelar</button>
  </form>
}
