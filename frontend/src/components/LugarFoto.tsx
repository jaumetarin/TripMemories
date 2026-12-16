import { useEffect, useRef, useState } from 'react'
import { cambiarLugarFoto, consultarFoto, lugaresDeFotos } from '../recuerdos'
import type { Foto, AccionLugar } from '../recuerdos'
import { Aviso } from './Aviso'

export function LugarFoto({ foto, onGuardar, onOcupado }: { foto: Foto; onGuardar: (foto: Foto) => void; onOcupado: (valor: boolean) => void }) {
  const [nombre, setNombre] = useState(foto.lugar?.nombre ?? '')
  const [direccion, setDireccion] = useState(foto.lugar?.direccion ?? '')
  const [elegido, setElegido] = useState('')
  const [lugares, setLugares] = useState<NonNullable<Foto['lugar']>[]>([])
  const [busqueda, setBusqueda] = useState('')
  const [texto, setTexto] = useState('')
  const [despues, setDespues] = useState<string>()
  const [hayMas, setHayMas] = useState(false)
  const [consulta, setConsulta] = useState(0)
  const [cargando, setCargando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [errorCatalogo, setErrorCatalogo] = useState('')
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const peticion = useRef<AbortController | null>(null)
  useEffect(() => () => peticion.current?.abort(), [])
  useEffect(() => {
    if (busqueda.trim() === texto) return
    const temporizador = window.setTimeout(() => { setTexto(busqueda.trim()); setDespues(undefined); setLugares([]) },300)
    return () => window.clearTimeout(temporizador)
  }, [busqueda,texto])
  useEffect(() => {
    const control = new AbortController()
    lugaresDeFotos(control.signal,texto,despues).then(datos => {
      if (control.signal.aborted) return
      setLugares(actual => despues ? [...actual,...datos.filter(d => !actual.some(l => l.id === d.id))] : datos)
      setHayMas(datos.length === 30); setErrorCatalogo('')
    }).catch(() => { if (!control.signal.aborted) setErrorCatalogo('No se pudieron cargar los lugares existentes. Puedes reintentarlo.') })
      .finally(() => { if (!control.signal.aborted) setCargando(false) })
    return () => control.abort()
  }, [consulta,texto,despues])
  const seleccionado = lugares.find(l => l.id === elegido)
  const desaparecido = elegido !== '' && !seleccionado
  function actualizarCatalogo() {
    setCargando(true); setDespues(undefined); setConsulta(v => v + 1)
  }
  function cargarGuardado() {
    setNombre(foto.lugar?.nombre ?? ''); setDireccion(foto.lugar?.direccion ?? '')
    setElegido(''); setError(''); setMensaje('Se ha cargado el lugar guardado.')
  }
  async function guardar(quitar = false) {
    if (peticion.current) return
    if (!quitar && desaparecido) { setError('El lugar seleccionado ya no está disponible. Selecciónalo de nuevo.'); return }
    const accion: AccionLugar = quitar ? { tipo: 'quitar' } : { tipo: 'guardar',
      lugar: seleccionado ?? { nombre: nombre.trim(), direccion: direccion.trim() } }
    const control = new AbortController(); peticion.current = control
    setOcupado(true); onOcupado(true); setError(''); setMensaje('')
    try {
      const actual = await cambiarLugarFoto(foto.id, accion, control.signal, foto.revisionLugar ?? 0)
      if (!control.signal.aborted) {
        onGuardar(actual); setNombre(actual.lugar?.nombre ?? ''); setDireccion(actual.lugar?.direccion ?? ''); setElegido('')
        setMensaje(quitar ? 'Lugar retirado.' : 'Lugar guardado.'); actualizarCatalogo()
      }
    } catch (e) {
      if (!control.signal.aborted) {
        setError((e instanceof Error ? e.message : 'No se pudo guardar el lugar.') + ' Tus cambios escritos se conservan.')
        try {
          const actual = await consultarFoto(foto.id,control.signal)
          if (!control.signal.aborted) onGuardar(actual)
        } catch { /* El borrador permanece disponible aunque falle la comprobación. */ }
      }
    } finally { if (!control.signal.aborted) { setOcupado(false); onOcupado(false); peticion.current = null } }
  }
  return <form className="foto-lugar" onSubmit={e => { e.preventDefault(); void guardar() }}>
    <h3>Lugar de la fotografía</h3>
    {foto.lugar && <p>Lugar actual: {foto.lugar.nombre}{foto.lugar.direccion ? ' · '+foto.lugar.direccion : ''}</p>}
    <label>Buscar entre mis lugares<input type="search" maxLength={200} disabled={ocupado} value={busqueda} onChange={e => setBusqueda(e.target.value)} /></label>
    <label>Reutilizar un lugar<select disabled={ocupado} value={elegido} onChange={e => setElegido(e.target.value)}>
      <option value="">Introducir un lugar</option>
      {desaparecido && <option value={elegido}>Lugar seleccionado no disponible</option>}
      {lugares.map(l => <option key={l.id} value={l.id ?? ''}>{l.nombre}{l.direccion ? ' · '+l.direccion : ''}</option>)}
    </select></label>
    <button className="boton" type="button" disabled={ocupado || cargando} onClick={actualizarCatalogo}>Actualizar lugares disponibles</button>
    {hayMas && <button className="boton" type="button" disabled={ocupado || cargando} onClick={() => {
      setCargando(true); setDespues(lugares.at(-1)?.id ?? undefined)
    }}>Cargar más lugares</button>}
    {errorCatalogo && <Aviso tipo="error">{errorCatalogo}</Aviso>}
    {desaparecido && <Aviso>Selecciona de nuevo un lugar antes de guardar.</Aviso>}
    {!elegido && <><label>Nombre del lugar<input required maxLength={200} disabled={ocupado} value={nombre} onChange={e => setNombre(e.target.value)} /></label>
      <label>Dirección completa<input required maxLength={500} disabled={ocupado} value={direccion} onChange={e => setDireccion(e.target.value)} placeholder="Calle, número, ciudad y país" /></label></>}
    <button className="boton" type="submit" disabled={ocupado || desaparecido || !elegido && (!nombre.trim() || !direccion.trim())}>{ocupado ? 'Guardando…' : 'Guardar lugar'}</button>
    {foto.lugar && <button className="boton" type="button" disabled={ocupado} onClick={() => void guardar(true)}>Quitar lugar</button>}
    {error && <Aviso tipo="error"><p>{error}</p><button className="boton" type="button" disabled={ocupado} onClick={cargarGuardado}>Cargar lugar guardado</button></Aviso>}
    {mensaje && <Aviso tipo="confirmacion">{mensaje}</Aviso>}
  </form>
}
