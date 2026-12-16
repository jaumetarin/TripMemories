import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Home } from './pages/Home'
import type { ViajeGuardado } from './viajes'
import type { ModoCuenta } from './pages/Cuenta'
import { cerrarSesion, obtenerSesion, olvidarCsrf } from './sesion'
import type { UsuarioCuenta } from './sesion'
import './App.css'
import { Aviso } from './components/Aviso'
import { useConfirmacion } from './components/useConfirmacion'
import { Cabecera } from './components/Cabecera'
import { PiePagina } from './components/PiePagina'
import { PantallaProtegida } from './components/PantallaProtegida'
import { BotonPortalSuscripcion } from './components/BotonPortalSuscripcion'
import { consultarSuscripcion } from './suscripciones'
import type { EstadoSuscripcion } from './suscripciones'

const MiPerfil = lazy(() => import('./pages/MiPerfil').then(modulo => ({ default: modulo.MiPerfil })))
const Planes = lazy(() => import('./pages/Planes').then(modulo => ({ default: modulo.Planes })))
const CrearItinerario = lazy(() => import('./pages/CrearItinerario').then(modulo => ({ default: modulo.CrearItinerario })))
const Cuenta = lazy(() => import('./pages/Cuenta').then(modulo => ({ default: modulo.Cuenta })))
const MisViajes = lazy(() => import('./pages/MisViajes').then(modulo => ({ default: modulo.MisViajes })))
const MisRecuerdos = lazy(() => import('./pages/MisRecuerdos').then(modulo => ({ default: modulo.MisRecuerdos })))
const ItinerarioCompartido = lazy(() => import('./pages/ItinerarioCompartido').then(modulo => ({ default: modulo.ItinerarioCompartido })))
const ResultadoPago = lazy(() => import('./pages/ResultadoPago').then(modulo => ({ default: modulo.ResultadoPago })))

type Pantalla = 'inicio' | 'crear' | 'viajes' | 'recuerdos' | 'perfil' | 'cuenta' | 'planes' | 'resultado-pago'

const AVISO_ACCESO = 'Inicia sesión o crea una cuenta para continuar con tu viaje.'

// Se captura antes de montar React; no se guarda el token en almacenamiento persistente.
const fragmentoInicial = new URLSearchParams(window.location.hash.slice(1))
const vieneDeVerificacion = fragmentoInicial.has('verificar-correo')
const tokenInicial = fragmentoInicial.get('verificar-correo') ?? ''
if (vieneDeVerificacion) window.history.replaceState(null, '', window.location.pathname + window.location.search)
const retornoPago = new URL(window.location.href)
const pagoInicial = retornoPago.searchParams.get('pago')
const sesionPagoInicial = pagoInicial === 'resultado' ? retornoPago.searchParams.get('session_id') : null
if (pagoInicial === 'resultado' || pagoInicial === 'cancelado' || pagoInicial === 'portal') {
  retornoPago.searchParams.delete('pago')
  retornoPago.searchParams.delete('session_id')
  window.history.replaceState(null, '', retornoPago)
}

function AplicacionPrivada() {
  const [pantalla, setPantalla] = useState<Pantalla>(() => {
    if (vieneDeVerificacion) return 'cuenta'
    if (pagoInicial === 'resultado' || pagoInicial === 'cancelado') return 'resultado-pago'
    return pagoInicial === 'portal' ? 'planes' : 'inicio'
  })
  const [sesionPago, setSesionPago] = useState<string | null>(sesionPagoInicial)
  const [pagoCancelado, setPagoCancelado] = useState(pagoInicial === 'cancelado')
  const [modoCuenta, setModoCuenta] = useState<ModoCuenta>(vieneDeVerificacion ? 'verificar' : 'login')
  const [tokenVerificacion, setTokenVerificacion] = useState(tokenInicial)
  const [usuario, setUsuario] = useState<UsuarioCuenta | null>(null)
  const [refrescoSuscripcion, setRefrescoSuscripcion] = useState(0)
  const [estadoSuscripcion, setEstadoSuscripcion] = useState<{ usuarioId: string; estado: EstadoSuscripcion | null } | null>(null)
  const suscripcion = usuario && estadoSuscripcion?.usuarioId === usuario.id ? estadoSuscripcion.estado : null
  const [edicionViaje, setEdicionViaje] = useState<{ usuarioId: string; viaje: ViajeGuardado } | null>(null)
  const [albumInicial, setAlbumInicial] = useState<{ usuarioId: string; viajeId: string } | null>(null)
  const [comprobandoSesion, setComprobandoSesion] = useState(true)
  const iniciarSesionParaPago = pantalla === 'resultado-pago' && !usuario && !comprobandoSesion
  const confirmacion = useConfirmacion()
  const [mensajeSesion, setMensajeSesion] = useState('')
  const [cerrando, setCerrando] = useState(false)
  const destinoPendiente = useRef<Pantalla>('perfil')
  const versionSesion = useRef(0)
  const cierreEnCurso = useRef(false)
  const usuarioActual = useRef<UsuarioCuenta | null>(null)
  const contenido = useRef<HTMLElement>(null)
  const edicionPendiente = useRef(false)
  useEffect(() => {
    const actualizar = (evento: Event) => { edicionPendiente.current = (evento as CustomEvent<boolean>).detail === true }
    window.addEventListener('rute-edicion-pendiente', actualizar)
    return () => window.removeEventListener('rute-edicion-pendiente', actualizar)
  }, [])
  useEffect(() => { usuarioActual.current = usuario }, [usuario])
  useEffect(() => {
    const actualizarSuscripcion = () => setRefrescoSuscripcion(actual => actual + 1)
    window.addEventListener('suscripcion-actualizada', actualizarSuscripcion)
    return () => window.removeEventListener('suscripcion-actualizada', actualizarSuscripcion)
  }, [])
  useEffect(() => {
    if (!usuario) return
    const control = new AbortController()
    consultarSuscripcion(control.signal).then(estado => {
      if (!control.signal.aborted) setEstadoSuscripcion({ usuarioId: usuario.id, estado })
    }).catch(() => {
      if (!control.signal.aborted) setEstadoSuscripcion(null)
    })
    return () => control.abort()
  }, [usuario, refrescoSuscripcion])

  const perderSesion = useCallback(() => {
    versionSesion.current++
    olvidarCsrf()
    if (cierreEnCurso.current) return
    const teniaUsuario = usuarioActual.current !== null
    usuarioActual.current = null
    setUsuario(null)
    setEstadoSuscripcion(null)
    setEdicionViaje(null)
    setComprobandoSesion(false)
    if (!teniaUsuario) return
    setPantalla(actual => actual === 'resultado-pago' ? actual : 'cuenta')
    setModoCuenta('login')
    setMensajeSesion('Tu sesión ha terminado. Inicia sesión para acceder a tus datos.')
  }, [])

  const comprobarSesion = useCallback(async () => {
    if (cierreEnCurso.current) return
    const version = ++versionSesion.current
    try {
      const actual = await obtenerSesion()
      if (version !== versionSesion.current) return
      if (usuarioActual.current && !actual) perderSesion()
      else { usuarioActual.current = actual; setUsuario(actual) }
    } catch (error) {
      if (version === versionSesion.current) setMensajeSesion(error instanceof Error ? error.message : 'No se ha podido comprobar la sesión.')
    } finally { if (version === versionSesion.current) setComprobandoSesion(false) }
  }, [perderSesion])

  useEffect(() => {
    let vigente = true
    const version = ++versionSesion.current
    obtenerSesion().then(actual => {
      if (vigente && version === versionSesion.current) { usuarioActual.current = actual; setUsuario(actual) }
    }).catch(error => {
      if (vigente && version === versionSesion.current) setMensajeSesion(error instanceof Error ? error.message : 'No se ha podido comprobar la sesión.')
    }).finally(() => { if (vigente && version === versionSesion.current) setComprobandoSesion(false) })
    const alVolver = () => { if (document.visibilityState === 'visible') void comprobarSesion() }
    const alAbrirEnlace = () => {
      const fragmento = new URLSearchParams(window.location.hash.slice(1))
      if (!fragmento.has('verificar-correo')) return
      setTokenVerificacion(fragmento.get('verificar-correo') ?? '')
      setModoCuenta('verificar'); setPantalla('cuenta'); setMensajeSesion('')
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
    const canal = new BroadcastChannel('rute-sesion')
    canal.onmessage = evento => { if (evento.data === 'cerrada') perderSesion() }
    window.addEventListener('sesion-requerida', perderSesion)
    const alActualizarSesion = () => { void comprobarSesion() }
    window.addEventListener('sesion-actualizada', alActualizarSesion)
    window.addEventListener('focus', alVolver)
    window.addEventListener('hashchange', alAbrirEnlace)
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      vigente = false
      canal.close()
      window.removeEventListener('sesion-requerida', perderSesion)
      window.removeEventListener('sesion-actualizada', alActualizarSesion)
      window.removeEventListener('focus', alVolver)
      window.removeEventListener('hashchange', alAbrirEnlace)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [comprobarSesion, perderSesion])

  useEffect(() => { contenido.current?.focus(); window.scrollTo({ top: 0, behavior: 'instant' }) }, [pantalla, modoCuenta])

  async function navegar(destino: Pantalla, preparar?: () => void) {
    if (cerrando) return
    if ((destino !== pantalla || preparar) && edicionPendiente.current
      && !await confirmacion.pedir({ titulo: '¿Salir sin guardar?', mensaje: 'Hay cambios pendientes en el itinerario. El viaje guardado se conservará.', accion: 'Salir sin guardar', destructiva: true })) return
    preparar?.()
    if (!usuario && destino !== 'inicio' && destino !== 'cuenta' && destino !== 'planes') {
      destinoPendiente.current = destino
      setModoCuenta('login')
      setPantalla('cuenta')
      setMensajeSesion(AVISO_ACCESO)
      return
    }
    if (pantalla === 'resultado-pago' && destino !== 'resultado-pago') {
      setSesionPago(null)
      setPagoCancelado(false)
    }
    setPantalla(destino)
    if (destino === 'inicio' && mensajeSesion === AVISO_ACCESO) setMensajeSesion('')
    contenido.current?.focus()
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  const crearItinerario = () => { void navegar('crear', () => setEdicionViaje(null)) }

  async function salir() {
    if (cierreEnCurso.current) return
    if (edicionPendiente.current && !await confirmacion.pedir({ titulo: '¿Cerrar sesión sin guardar?', mensaje: 'Los cambios pendientes del itinerario se descartarán. El viaje guardado se conservará.', accion: 'Cerrar sesión', destructiva: true })) return
    cierreEnCurso.current = true
    versionSesion.current++
    setCerrando(true)
    try {
      await cerrarSesion()
      versionSesion.current++
      usuarioActual.current = null
      destinoPendiente.current = 'perfil'
      setUsuario(null); setEstadoSuscripcion(null); setEdicionViaje(null); setSesionPago(null); setPagoCancelado(false); setPantalla('inicio'); setModoCuenta('login'); setMensajeSesion('Has cerrado sesión.')
      const canal = new BroadcastChannel('rute-sesion'); canal.postMessage('cerrada'); canal.close()
    } catch { setMensajeSesion('No hemos podido cerrar la sesión en el servidor. Vuelve a intentarlo.') }
    finally { cierreEnCurso.current = false; setCerrando(false) }
  }

  return (
    <>
      {confirmacion.dialogo}
      <a className="saltar-contenido" href="#contenido">Saltar al contenido</a>
      <Cabecera pantalla={pantalla} autenticado={usuario !== null} comprobandoSesion={comprobandoSesion} cerrando={cerrando}
        onInicio={() => navegar('inicio')} onCrear={crearItinerario} onViajes={() => navegar('viajes')}
        onRecuerdos={() => { void navegar('recuerdos', () => setAlbumInicial(null)) }}
        onEntrar={() => { void navegar('cuenta', () => setModoCuenta('login')) }} onPerfil={() => navegar('perfil')} onSalir={() => void salir()} />

      <main className={`contenido${pantalla === 'inicio' ? ' contenido-inicio' : (pantalla === 'cuenta' || iniciarSesionParaPago) && (modoCuenta === 'registro' || modoCuenta === 'login') ? ' contenido-acceso' : ''}`} id="contenido" ref={contenido} tabIndex={-1}>
        <PantallaProtegida key={pantalla} onInicio={() => { void navegar('inicio') }}>
        <Suspense fallback={<p role="status">Cargando pantalla…</p>}>
        {suscripcion?.enPeriodoGracia === true && <Aviso tipo="informacion">
          <p>Tu suscripción Premium está en período de gracia. Actualiza el método de pago para conservarla.</p>
          {suscripcion.tienePortal === true && <BotonPortalSuscripcion />}
        </Aviso>}
        {mensajeSesion && mensajeSesion !== AVISO_ACCESO && <Aviso tipo={mensajeSesion === 'Has cerrado sesión.' ? 'confirmacion' : mensajeSesion.startsWith('Tu sesión') ? 'informacion' : 'error'} onCerrar={() => setMensajeSesion('')}>{mensajeSesion}</Aviso>}
        {(pantalla === 'cuenta' || iniciarSesionParaPago) && (comprobandoSesion ? <p role="status">Comprobando tu sesión…</p>
          : <Cuenta key={modoCuenta + tokenVerificacion} modo={modoCuenta} token={tokenVerificacion} onCambiar={modo => {
            setModoCuenta(modo)
            if (modo !== 'login') setMensajeSesion(actual => actual === AVISO_ACCESO ? '' : actual)
          }} onEntrar={actual => {
            versionSesion.current++; usuarioActual.current = actual; setUsuario(actual); setMensajeSesion('')
            setPantalla(pantalla === 'resultado-pago' ? pantalla : destinoPendiente.current)
            destinoPendiente.current = 'perfil'
          }} />)}
        {pantalla === 'resultado-pago' && (comprobandoSesion ? <p role="status">Comprobando tu sesión…</p>
          : usuario && <ResultadoPago key={usuario.id} sessionId={sesionPago} cancelado={pagoCancelado}
            onPlanes={() => { setRefrescoSuscripcion(actual => actual + 1); void navegar('planes') }} />)}
        {pantalla === 'perfil' && usuario && <MiPerfil usuario={usuario} suscripcion={suscripcion} onCrear={crearItinerario}
          onViajes={() => { void navegar('viajes') }}
          onRecuerdos={() => { void navegar('recuerdos', () => setAlbumInicial(null)) }}
          onPlanes={() => { void navegar('planes') }} />}
        {pantalla === 'planes' && <Planes key={usuario?.id ?? 'visitante'} usuarioId={usuario?.id} suscripcion={suscripcion} onEntrar={() => { destinoPendiente.current = 'planes'; setModoCuenta('login'); setPantalla('cuenta') }} />}
        {pantalla === 'inicio' && (
          <Home
            onCrearItinerario={crearItinerario}
            onVerViajes={() => navegar('viajes')}
            onVerRecuerdos={() => { setAlbumInicial(null); navegar('recuerdos') }}
          />
        )}

        {pantalla === 'crear' && usuario && (
          <CrearItinerario key={usuario.id + ':' + (edicionViaje?.usuarioId === usuario.id ? edicionViaje.viaje.resumen.id + ':' + edicionViaje.viaje.resumen.revision : 'nuevo')}
            viajeInicial={edicionViaje?.usuarioId === usuario.id ? edicionViaje.viaje : undefined}
            onVerViajes={() => navegar('viajes')}
            onVolver={() => navegar(edicionViaje?.usuarioId === usuario.id ? 'viajes' : 'inicio')} />
        )}

        {pantalla === 'viajes' && usuario && <MisViajes key={usuario.id} onCrear={crearItinerario}
          onVerAlbum={viajeId => { setAlbumInicial({ usuarioId:usuario.id,viajeId }); navegar('recuerdos') }} onEditar={viaje => {
          setEdicionViaje({ usuarioId: usuario.id, viaje }); navegar('crear')
        }} />}
        {pantalla === 'recuerdos' && usuario && <MisRecuerdos key={usuario.id + ':' + (albumInicial?.usuarioId === usuario.id ? albumInicial.viajeId : 'todos')}
          usuarioId={usuario.id} viajeInicialId={albumInicial?.usuarioId === usuario.id ? albumInicial.viajeId : undefined} onVerViajes={() => navegar('viajes')} />}
      </Suspense></PantallaProtegida></main>
      <PiePagina onPlanes={() => navegar('planes')} />
    </>
  )
}

// El acceso público se resuelve antes de montar las pantallas y consultas de la cuenta.
function App() {
  const [fragmento, setFragmento] = useState(window.location.hash)
  useEffect(() => {
    const cambiar = () => setFragmento(window.location.hash)
    window.addEventListener('hashchange', cambiar)
    return () => window.removeEventListener('hashchange', cambiar)
  }, [])
  const parametros = new URLSearchParams(fragmento.slice(1))
  return parametros.has('compartir')
    ? <Suspense fallback={<p role="status">Abriendo itinerario compartido…</p>}><ItinerarioCompartido key={parametros.get('compartir') ?? ''} token={parametros.get('compartir') ?? ''} /></Suspense>
    : <AplicacionPrivada />
}

export default App
