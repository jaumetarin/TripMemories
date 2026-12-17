import { RecuerdosPorLugar } from '../components/RecuerdosPorLugar'
import { ViajeExterno } from '../components/ViajeExterno'
import { LugarFoto } from '../components/LugarFoto'
import { useEffect, useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import { Aviso } from '../components/Aviso'
import { fotoDestino } from '../fotosDestino'
import { FotoLocal } from '../components/FotoLocal'
import { Icon } from '../assets/Icon'
import { abrirAlbum, descargarFoto, eliminarAlbum, eliminarFoto, listarAlbumes, megabytes, subirFoto, urlMiniatura, urlOriginal } from '../recuerdos'
import type { Album, ContenidoAlbum, Foto } from '../recuerdos'
import './MisRecuerdos.css'

type Props = { usuarioId: string; viajeInicialId?: string; onVerViajes: () => void }
function fecha(valor: string | null) { return valor ? valor.split('-').reverse().join('/') : 'Sin fechas' }
function ImagenFoto({ foto, portada = false }: { foto: Foto | { id: string; nombre: string }; portada?: boolean }) {
  const [fallida, setFallida] = useState(false)
  return fallida ? <span className="recuerdo-sin-imagen">No se puede cargar la foto. Actualiza el álbum.</span>
    : <img src={urlMiniatura(foto.id)} alt={portada ? '' : foto.nombre} loading="lazy" onError={() => setFallida(true)} />
}
function VisorFoto({ foto, onCerrar, onEliminar, onLugar, anterior, siguiente }: {
  foto: Foto; onCerrar: () => void; onEliminar: () => void; onLugar: (foto: Foto) => void; anterior?: () => void; siguiente?: () => void
}) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const peticion = useRef<AbortController | null>(null)
  const [cargando, setCargando] = useState(true), [fallida, setFallida] = useState(false)
  const [guardandoLugar, setGuardandoLugar] = useState(false)
  const [descargando, setDescargando] = useState(false), [mensaje, setMensaje] = useState('')
  useEffect(() => {
    const elemento = dialogo.current
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null
    elemento?.showModal()
    elemento?.querySelector<HTMLButtonElement>('button')?.focus()
    return () => { peticion.current?.abort(); elemento?.close(); if (anterior?.isConnected) anterior.focus({ preventScroll: true }) }
  }, [])
  async function descargar() {
    if (peticion.current) return
    const control = new AbortController(); peticion.current = control
    setDescargando(true); setMensaje('')
    try { await descargarFoto(foto,control.signal); if (!control.signal.aborted) setMensaje('Descarga iniciada.') }
    catch (e) { if (!control.signal.aborted) setMensaje(e instanceof Error ? e.message : 'No se ha podido descargar la foto.') }
    finally { if (!control.signal.aborted) { setDescargando(false); peticion.current = null } }
  }
  return <dialog ref={dialogo} className="recuerdo-visor" aria-labelledby="visor-foto-titulo" onCancel={e => { if (guardandoLugar) e.preventDefault(); else onCerrar() }}>
    <div className="visor-cabecera"><h2 id="visor-foto-titulo">{foto.nombre}</h2><button className="boton" type="button" autoFocus disabled={guardandoLugar} onClick={onCerrar}>Cerrar</button></div>
    <div className="visor-imagen">
      {cargando && !fallida && <p role="status">Cargando fotografía…</p>}
      {fallida ? <p role="alert">No se ha podido abrir esta foto. Cierra el visor y actualiza el álbum.</p>
        : <img src={urlOriginal(foto.id)} alt={foto.nombre} style={{ visibility: cargando ? 'hidden' : undefined }} onLoad={() => setCargando(false)} onError={() => { setFallida(true); setCargando(false) }} />}
    </div>
    <LugarFoto foto={foto} onGuardar={onLugar} onOcupado={setGuardandoLugar} />
    <div className="visor-acciones"><button className="boton" type="button" disabled={!anterior || descargando || guardandoLugar} onClick={anterior}>← Anterior</button>
      <button className="boton" type="button" disabled={!siguiente || descargando || guardandoLugar} onClick={siguiente}>Siguiente →</button>
      <button className="boton recuerdo-peligro" type="button" disabled={descargando || guardandoLugar} onClick={onEliminar}>Eliminar foto</button>
      <button className="boton boton-primario" type="button" disabled={descargando || guardandoLugar} onClick={() => void descargar()}>{descargando ? 'Preparando descarga…' : 'Descargar original'}</button>
    </div><p className="recuerdo-mensaje" role="status">{mensaje}</p>
  </dialog>
}
function ConfirmarBorrado({ foto, ocupado, error, onCancelar, onConfirmar }: {
  foto: Foto; ocupado: boolean; error: string; onCancelar: () => void; onConfirmar: () => void
}) {
  const dialogo = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const elemento = dialogo.current
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null
    elemento?.showModal()
    elemento?.querySelector<HTMLButtonElement>('button')?.focus()
    return () => { elemento?.close(); if (anterior?.isConnected) anterior.focus({ preventScroll: true }) }
  }, [])
  return <dialog ref={dialogo} className="recuerdo-confirmacion" aria-labelledby="borrar-foto-titulo"
    onCancel={e => { if (ocupado) e.preventDefault(); else onCancelar() }}>
    <h2 id="borrar-foto-titulo">¿Eliminar esta foto?</h2><p><strong>{foto.nombre}</strong></p>
    <p>Se retirará del álbum y dejará de estar disponible en Rute. Esta acción no se puede deshacer.</p>
    {error && <p className="recuerdos-error" role="alert">{error}</p>}
    <div className="visor-acciones"><button className="boton" type="button" autoFocus disabled={ocupado} onClick={onCancelar}>Cancelar</button>
      <button className="boton recuerdo-borrar" type="button" disabled={ocupado} onClick={onConfirmar}>{ocupado ? 'Eliminando…' : error ? 'Reintentar eliminación' : 'Eliminar definitivamente'}</button></div>
  </dialog>
}
function ConfirmarEliminarAlbum({ album, ocupado, error, onCancelar, onConfirmar }: {
  album: Album; ocupado: boolean; error: string; onCancelar: () => void; onConfirmar: () => void
}) {
  const dialogo = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const elemento = dialogo.current
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null
    elemento?.showModal()
    elemento?.querySelector<HTMLButtonElement>('button')?.focus()
    return () => { elemento?.close(); if (anterior?.isConnected) anterior.focus({ preventScroll: true }) }
  }, [])
  return <dialog ref={dialogo} className="recuerdo-confirmacion" aria-labelledby="borrar-album-titulo"
    onCancel={e => { if (ocupado) e.preventDefault(); else onCancelar() }}>
    <h2 id="borrar-album-titulo">¿Eliminar este álbum?</h2>
    <p><strong>{album.titulo}</strong><br />Viaje: {album.viajeTitulo}</p>
    <p className="recuerdos-error"><strong>El álbum y todas sus fotos se eliminarán de forma permanente.</strong> Esta acción no se puede deshacer.</p>
    <p>El viaje se conservará. Las fotos que ya hayas descargado a tu dispositivo no se modificarán.</p>
    {error && <p className="recuerdos-error" role="alert">{error}</p>}
    {ocupado && <p role="status">Eliminando el álbum y sus fotos…</p>}
    <div className="visor-acciones"><button className="boton" type="button" autoFocus disabled={ocupado} onClick={onCancelar}>Cancelar</button>
      <button className="boton recuerdo-borrar" type="button" disabled={ocupado} onClick={onConfirmar}>
        {ocupado ? 'Eliminando…' : album.eliminando || error ? 'Reintentar eliminación' : 'Eliminar álbum y todas las fotos'}
      </button></div>
  </dialog>
}
export function MisRecuerdos({ usuarioId, viajeInicialId, onVerViajes }: Props) {
  const [desdeLugar, setDesdeLugar] = useState(false)
  const [porLugar, setPorLugar] = useState(false)
  const [busquedaViaje, setBusquedaViaje] = useState('')
  const normalizar = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim()
  const [creandoExterno, setCreandoExterno] = useState(false)
  const [revisionFotos, setRevisionFotos] = useState(0)
  const [albumes, setAlbumes] = useState<Album[]>([]), [contenido, setContenido] = useState<ContenidoAlbum | null>(null)
  const [cargando, setCargando] = useState(true), [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState(''), [mensaje, setMensaje] = useState(''), [errorBorrado, setErrorBorrado] = useState('')
  const [archivo, setArchivo] = useState<File | null>(null), [seleccion, setSeleccion] = useState<string | null>(null)
  const [borrando, setBorrando] = useState<Foto | null>(null)
  const [borrandoAlbum, setBorrandoAlbum] = useState<Album | null>(null), [errorAlbum, setErrorAlbum] = useState('')
  const lectura = useRef<AbortController | null>(null), operacion = useRef<AbortController | null>(null)
  const errores = useRef<HTMLDivElement>(null)
  useEffect(() => { if (error && !cargando && !ocupado) errores.current?.focus() }, [error, cargando, ocupado])
  const selector = useRef<HTMLInputElement>(null), titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const control = new AbortController(); lectura.current = control
    listarAlbumes(control.signal).then(async lista => {
      if (control.signal.aborted) return
      setAlbumes(lista)
      const inicial = lista.find(a => a.viajeId === viajeInicialId)
      if (inicial) { const datos = await abrirAlbum(inicial.id,control.signal); if (!control.signal.aborted) setContenido(datos) }
      else if (viajeInicialId) setMensaje('Este viaje ya no tiene álbum. Puede que lo hayas eliminado.')
    }).catch(e => { if (!control.signal.aborted) setError(e instanceof Error ? e.message : 'No se pueden cargar tus recuerdos.') })
      .finally(() => { if (!control.signal.aborted) setCargando(false) })
    return () => { control.abort(); lectura.current?.abort(); operacion.current?.abort() }
  }, [viajeInicialId])
  useEffect(() => { titulo.current?.focus() }, [contenido?.album.id, porLugar, creandoExterno])
  async function abrir(id: string, fotoId?: string) {
    if (operacion.current) return
    lectura.current?.abort(); const control = new AbortController(); lectura.current = control
    setCargando(true); setError(''); setMensaje(''); setArchivo(null)
    try { const datos = await abrirAlbum(id,control.signal); if (!control.signal.aborted) { setContenido(datos); setSeleccion(fotoId ?? null) } }
    catch (e) { if (!control.signal.aborted) setError(e instanceof Error ? e.message : 'No se puede abrir el álbum.') }
    finally { if (!control.signal.aborted) setCargando(false) }
  }
  async function listar() {
    lectura.current?.abort(); const control = new AbortController(); lectura.current = control
    setCargando(true); setError('')
    try { const lista = await listarAlbumes(control.signal); if (!control.signal.aborted) setAlbumes(lista) }
    catch (e) { if (!control.signal.aborted) setError(e instanceof Error ? e.message : 'No se pueden cargar los álbumes.') }
    finally { if (!control.signal.aborted) setCargando(false) }
  }
  async function actualizar() {
    setRevisionFotos(valor => valor + 1)
    if (contenido) await abrir(contenido.album.id)
    else await listar()
  }
  function volver() {
    setContenido(null); setError(''); setMensaje(''); setArchivo(null)
    if (desdeLugar) { setPorLugar(true); setDesdeLugar(false) }
    void listar()
  }
  async function subir(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!contenido || !archivo || operacion.current) return
    const control = new AbortController(); operacion.current = control
    setOcupado(true); setError(''); setMensaje('')
    try {
      const foto = await subirFoto(contenido.album.id,archivo,control.signal)
      if (control.signal.aborted) return
      setContenido(actual => actual ? { ...actual, fotos: [foto,...actual.fotos],
        bytesUsados: actual.bytesUsados + foto.bytesOriginal + foto.bytesMiniatura,
        album: { ...actual.album, fotos: actual.album.fotos + 1, portadaId: foto.id } } : actual)
      setArchivo(null); if (selector.current) selector.current.value = ''
      setMensaje('Foto guardada.')
    } catch (e) {
      if (!control.signal.aborted) {
        setError(e instanceof Error ? e.message : 'No se ha podido confirmar la subida. Actualiza el álbum.')
        try { const datos = await abrirAlbum(contenido.album.id,control.signal); if (!control.signal.aborted) setContenido(datos) } catch { /* El error de subida sigue visible. */ }
      }
    } finally { if (!control.signal.aborted) { setOcupado(false); operacion.current = null } }
  }
  async function borrar() {
    if (!borrando || !contenido || operacion.current) return
    const foto = borrando, control = new AbortController(); operacion.current = control
    setOcupado(true); setErrorBorrado(''); setMensaje('')
    try {
      await eliminarFoto(foto.id,control.signal)
      if (control.signal.aborted) return
      setContenido(actual => {
        if (!actual) return actual
        const fotos = actual.fotos.filter(f => f.id !== foto.id), disponibles = fotos.filter(f => f.estado === 'DISPONIBLE')
        return { ...actual,fotos,bytesUsados: Math.max(0,actual.bytesUsados - foto.bytesOriginal - foto.bytesMiniatura),
          album: { ...actual.album,fotos: disponibles.length,portadaId: disponibles[0]?.id ?? null } }
      })
      setSeleccion(null); setBorrando(null); setMensaje('Foto eliminada.')
      requestAnimationFrame(() => titulo.current?.focus({ preventScroll: true }))
    } catch (e) {
      if (!control.signal.aborted) {
        setErrorBorrado(e instanceof Error ? e.message : 'No se ha podido confirmar la eliminación.')
        try { const datos = await abrirAlbum(contenido.album.id,control.signal); if (!control.signal.aborted) setContenido(datos) } catch { /* Mantener el aviso de fallo. */ }
      }
    } finally { if (!control.signal.aborted) { setOcupado(false); operacion.current = null } }
  }
  function confirmarAlbum(album: Album) { setBorrandoAlbum(album); setErrorAlbum('') }
  async function borrarAlbum() {
    if (!borrandoAlbum || operacion.current) return
    lectura.current?.abort(); setCargando(false)
    const album = borrandoAlbum, control = new AbortController(); operacion.current = control
    setOcupado(true); setErrorAlbum(''); setMensaje('')
    try {
      await eliminarAlbum(album.id,control.signal)
      if (control.signal.aborted) return
      setAlbumes(actual => actual.filter(a => a.id !== album.id))
      setContenido(null); setSeleccion(null); setBorrando(null); setBorrandoAlbum(null); setArchivo(null); setError('')
      setMensaje('Álbum y fotos eliminados correctamente. El viaje se ha conservado.')
      requestAnimationFrame(() => titulo.current?.focus({ preventScroll: true }))
    } catch (e) {
      if (!control.signal.aborted) {
        setErrorAlbum(e instanceof Error ? e.message : 'No se ha podido confirmar la eliminación. Actualiza los álbumes antes de reintentar.')
        try {
          const lista = await listarAlbumes(control.signal)
          if (!control.signal.aborted) setAlbumes(lista)
          if (contenido?.album.id === album.id) {
            const datos = await abrirAlbum(album.id,control.signal)
            if (!control.signal.aborted) { setContenido(datos); setArchivo(null) }
          }
        } catch { /* Conservar el aviso; no anunciar un borrado no confirmado. */ }
      }
    } finally { if (!control.signal.aborted) { setOcupado(false); operacion.current = null } }
  }
  const albumesVisibles = albumes.filter(a => normalizar(a.viajeTitulo + ' ' + a.destino).includes(normalizar(busquedaViaje)))
  const disponibles = contenido?.fotos.filter(f => f.estado === 'DISPONIBLE') ?? []
  const pendientes = contenido?.fotos.filter(f => f.estado !== 'DISPONIBLE') ?? []
  const indice = disponibles.findIndex(f => f.id === seleccion), foto = disponibles[indice]
  const archivoExcesivo = !!archivo && !!contenido && archivo.size > contenido.limites.maxArchivoBytes
  if (creandoExterno) return <section className="mis-recuerdos">
    <h1 ref={titulo} tabIndex={-1}>Viaje externo</h1>
    <ViajeExterno usuarioId={usuarioId} onCancelar={() => setCreandoExterno(false)} onCreado={album => {
      setCreandoExterno(false); setAlbumes(actual => [album,...actual.filter(a => a.id !== album.id)]); void abrir(album.id)
    }} />
  </section>
  return <section className="mis-recuerdos" aria-labelledby={porLugar ? 'recuerdos-lugares-titulo' : 'recuerdos-titulo'}>
    <div hidden={!porLugar}>
      <div className="recuerdos-encabezado">
        <h1 id="recuerdos-lugares-titulo" ref={porLugar ? titulo : undefined} tabIndex={-1}>Recuerdos por lugar</h1>
        <button className="boton boton-secundario" type="button" onClick={() => setPorLugar(false)}>Volver a los álbumes</button>
      </div>
      <RecuerdosPorLugar activo={porLugar} onAlbum={(id,fotoId) => { setDesdeLugar(true); setPorLugar(false); void abrir(id,fotoId) }} />
    </div>
    <div hidden={porLugar}>
    {!contenido && <button className="boton" disabled={cargando || ocupado} onClick={() => setPorLugar(true)}>Ver recuerdos por lugar</button>}
    {!contenido && <button className="boton boton-secundario" disabled={cargando || ocupado} onClick={() => setCreandoExterno(true)}>Registrar viaje externo</button>}
    {contenido && <button className="boton-volver" type="button" disabled={ocupado} onClick={volver}>{desdeLugar ? '← Volver al lugar' : '← Todos los álbumes'}</button>}
    <div className="recuerdos-encabezado"><div>
    <h1 id="recuerdos-titulo" ref={!porLugar ? titulo : undefined} tabIndex={-1}>{contenido ? contenido.album.titulo : 'Mis recuerdos'}</h1>
    <p className="subtitulo">{contenido ? 'Los momentos de este viaje, en un solo lugar.' : 'Tus viajes, tus momentos, tus recuerdos.'}</p></div><button className="boton boton-secundario" type="button" disabled={ocupado || (contenido !== null && (cargando || contenido.album.eliminando))} onClick={contenido ? () => selector.current?.click() : onVerViajes}>{contenido ? 'Seleccionar foto' : 'Ver mis viajes'}<Icon name={contenido ? 'sumar' : 'flecha'} /></button></div>
    {error && <Aviso tipo="error" ref={errores}>{error}</Aviso>}{mensaje && <Aviso tipo={mensaje.startsWith('Este viaje') ? 'informacion' : 'confirmacion'} onCerrar={() => setMensaje('')}>{mensaje}</Aviso>}
    {contenido && contenido.bytesUsados > contenido.limites.cuotaBytes && <Aviso tipo="informacion">
      Tus fotos guardadas siguen disponibles. Para subir nuevas fotos, libera espacio o vuelve a Premium.
    </Aviso>}
    {!contenido && <label className="recuerdos-busqueda">Buscar recuerdos por viaje
      <input type="search" value={busquedaViaje} onChange={e => setBusquedaViaje(e.target.value)} placeholder="Título del viaje o destino" />
    </label>}
    <div className="recuerdos-herramientas"><span className="recuerdo-privado"><Icon name="candado" /> Álbumes privados · Solo tú puedes ver tus fotos</span>
      <div className="recuerdos-acciones"><button className="boton" type="button" disabled={cargando || ocupado} onClick={() => void actualizar()}>Actualizar</button>
        {contenido && <button className="boton recuerdo-peligro" type="button" disabled={cargando || ocupado} onClick={() => confirmarAlbum(contenido.album)}>
          {contenido.album.eliminando ? 'Reintentar eliminación del álbum' : 'Eliminar álbum'}</button>}</div></div>
    {cargando ? <p className="recuerdos-carga" role="status">Cargando tus recuerdos…</p> : contenido ? <>
      <div className="recuerdo-viaje"><span className="etiqueta-viaje">{contenido.album.viajeEliminado ? 'Viaje eliminado: ' : 'Viaje: '}{contenido.album.viajeTitulo}</span><span>{contenido.album.destino} · {fecha(contenido.album.fechaInicio)}{contenido.album.fechaFin !== contenido.album.fechaInicio && ` — ${fecha(contenido.album.fechaFin)}`}</span></div>
      {contenido.album.eliminando ? <p className="recuerdos-error" role="alert">La eliminación del álbum está pendiente. Sus fotos están bloqueadas. Pulsa «Reintentar eliminación del álbum» para completarla.</p> : <>
      <form className="recuerdo-subida" onSubmit={subir} aria-busy={ocupado}>
        <div><h2>Añade una fotografía</h2><p>JPEG o PNG · Máximo {megabytes(contenido.limites.maxArchivoBytes)} y {Math.round(contenido.limites.maxPixeles / 1000000)} megapíxeles por foto.</p>
          <p>{disponibles.length} de {contenido.limites.maxFotosAlbum} fotos · Cuenta: {megabytes(contenido.bytesUsados)} de {megabytes(contenido.limites.cuotaBytes)} usados, incluidas miniaturas.</p></div>
        <label className="recuerdo-selector">Seleccionar una foto<input ref={selector} type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" disabled={ocupado} onChange={e => { setArchivo(e.target.files?.[0] ?? null); setError(''); setMensaje('') }} /></label>
        {archivo && <p className="recuerdo-seleccionada">Seleccionada: {archivo.name} · {megabytes(archivo.size)}. Todavía no está subida.</p>}
        {archivoExcesivo && <p className="recuerdos-error" role="alert">La foto supera el máximo de {megabytes(contenido.limites.maxArchivoBytes)}. Selecciona una imagen más pequeña.</p>}
        <button className="boton boton-primario" type="submit" disabled={ocupado || !archivo || archivoExcesivo}>{ocupado ? 'Procesando…' : 'Subir foto'}</button>
      </form>
      {pendientes.length > 0 && <div className="recuerdos-pendientes">{pendientes.map(f => <div key={f.id}><div><strong>{f.nombre}</strong><p>{f.estado === 'ELIMINANDO' ? 'Eliminación pendiente. El archivo ya no es accesible.' : f.estado === 'ERROR' ? 'Subida no completada. Esta foto no está disponible.' : 'Subida pendiente de confirmar. Si no termina, podrás retirarla pasados diez minutos.'}</p></div>
        <button className="boton" type="button" disabled={ocupado} onClick={() => { setBorrando(f); setErrorBorrado('') }}>{f.estado === 'ELIMINANDO' ? 'Reintentar eliminación' : 'Retirar subida pendiente'}</button></div>)}</div>}
      {disponibles.length === 0 ? <div className="recuerdos-vacio"><Icon name="album" /><h2>Este viaje aún no tiene fotos.</h2><p>Selecciona tu primera imagen y pulsa «Subir foto» para guardarla en este álbum.</p></div>
        : <ul className="recuerdos-galeria">{disponibles.map(f => <li key={f.id}><button type="button" className="foto-miniatura" aria-label={`Abrir foto ${f.nombre}`} onClick={() => setSeleccion(f.id)}><ImagenFoto key={`${f.id}:${revisionFotos}`} foto={f} /><span>{f.nombre}</span></button></li>)}</ul>}
      </>}
    </> : error && albumes.length === 0 ? <div className="recuerdos-vacio"><Icon name="album" /><h2>No hemos podido cargar tus álbumes.</h2><p>Vuelve a intentarlo para consultar tus recuerdos.</p><button className="boton boton-secundario" type="button" onClick={() => void actualizar()}>Reintentar carga</button></div> : albumes.length === 0 ? <div className="recuerdos-vacio"><Icon name="album" /><h2>Aún no tienes álbumes.</h2><p>Guarda un itinerario o pulsa «Registrar viaje externo» para crear un álbum privado. Los viajes cuyo álbum se eliminó siguen accesibles desde Mis viajes.</p><button className="boton boton-primario" type="button" onClick={onVerViajes}>Ir a Mis viajes</button></div>
      : albumesVisibles.length === 0 ? <div className="recuerdos-vacio"><h2>No hay viajes que coincidan.</h2><button className="boton" onClick={() => setBusquedaViaje('')}>Mostrar todos los viajes</button></div>
      : <ul className="recuerdos-albumes">{albumesVisibles.map(a => <li key={a.id}><button type="button" className="album-tarjeta" aria-label={`Abrir álbum de ${a.viajeTitulo}`} disabled={ocupado || a.eliminando} onClick={() => void abrir(a.id)}>
        <div className="album-portada">{a.portadaId ? <ImagenFoto key={`${a.portadaId}:${revisionFotos}`} foto={{ id:a.portadaId,nombre:a.titulo }} portada /> : fotoDestino(a.destino) ? <FotoLocal src={fotoDestino(a.destino)} alt="" loading="lazy" sizes="(max-width: 480px) 100vw, (max-width: 760px) 50vw, (max-width: 1000px) 33vw, 25vw" /> : <Icon name="album" />}</div>
        <div className="album-descripcion"><h2><Icon name="ubicacion" />{a.destino || a.titulo}<Icon name="sumar" /></h2><span className="etiqueta-viaje">{a.viajeEliminado ? 'Viaje eliminado: ' : 'Viaje: '}{a.viajeTitulo}</span><p className="album-fechas">{fecha(a.fechaInicio)}{a.fechaFin !== a.fechaInicio && ` — ${fecha(a.fechaFin)}`}</p><span>{a.eliminando ? 'Eliminación pendiente' : `${a.fotos} ${a.fotos === 1 ? 'foto' : 'fotos'} · Álbum privado`}</span></div></button>
        <button className="boton recuerdo-peligro album-borrar" type="button" disabled={ocupado} onClick={() => confirmarAlbum(a)} aria-label={`${a.eliminando ? 'Reintentar eliminación del álbum' : 'Eliminar álbum'} de ${a.viajeTitulo}`}>
          {a.eliminando ? 'Reintentar eliminación' : 'Eliminar álbum'}</button></li>)}</ul>}
    </div>
    {foto && <VisorFoto key={foto.id} foto={foto} onLugar={actualizada => setContenido(actual => actual ? { ...actual, fotos: actual.fotos.map(f => f.id === actualizada.id ? actualizada : f) } : actual)} onCerrar={() => setSeleccion(null)} onEliminar={() => { setBorrando(foto); setErrorBorrado('') }}
      anterior={indice > 0 ? () => setSeleccion(disponibles[indice-1].id) : undefined} siguiente={indice < disponibles.length-1 ? () => setSeleccion(disponibles[indice+1].id) : undefined} />}
    {borrando && <ConfirmarBorrado foto={borrando} ocupado={ocupado} error={errorBorrado} onCancelar={() => setBorrando(null)} onConfirmar={() => void borrar()} />}
    {borrandoAlbum && <ConfirmarEliminarAlbum album={borrandoAlbum} ocupado={ocupado} error={errorAlbum} onCancelar={() => setBorrandoAlbum(null)} onConfirmar={() => void borrarAlbum()} />}
  </section>
}
