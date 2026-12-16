import { useEffect, useRef, useState } from 'react'
import { Aviso } from '../components/Aviso'
import { Icon } from '../assets/Icon'
import { peticionApi } from '../sesion'
import { abrirStripe, formatearFechaSuscripcion } from '../suscripciones'
import { BotonPortalSuscripcion } from '../components/BotonPortalSuscripcion'
import type { EstadoSuscripcion } from '../suscripciones'
import './Planes.css'

type NombrePlan = 'FREE' | 'PREMIUM'
interface Plan { plan: NombrePlan; generacionesMes: number; generacionesHora: number; cuotaBytes: number }
interface PlanActual extends Plan { demoHabilitada: boolean }

function esPlan(dato: unknown): dato is Plan {
  if (typeof dato !== 'object' || dato === null) return false
  const p = dato as Record<string, unknown>
  return (p.plan === 'FREE' || p.plan === 'PREMIUM') && [p.generacionesMes, p.generacionesHora, p.cuotaBytes]
    .every(n => typeof n === 'number' && Number.isSafeInteger(n) && n > 0)
}
function esPlanActual(dato: unknown): dato is PlanActual {
  return esPlan(dato) && typeof (dato as unknown as Record<string, unknown>).demoHabilitada === 'boolean'
}
async function leer(ruta: string, plan?: NombrePlan): Promise<unknown> {
  const respuesta = await peticionApi(ruta, { method: plan ? 'POST' : 'GET', headers: { Accept: 'application/json', ...(plan ? { 'Content-Type': 'application/json' } : {}) }, body: plan ? JSON.stringify({ plan }) : undefined, signal: AbortSignal.timeout(10000) })
  const datos: unknown = await respuesta.json().catch(() => null)
  if (!respuesta.ok) throw new Error(typeof datos === 'object' && datos !== null && 'mensaje' in datos && typeof datos.mensaje === 'string' ? datos.mensaje : 'No se ha podido consultar el plan. Vuelve a intentarlo.')
  return datos
}

export function Planes({ usuarioId, suscripcion = null, onEntrar }: { usuarioId?: string; suscripcion?: EstadoSuscripcion | null; onEntrar: () => void }) {
  const [oferta, setOferta] = useState<Plan[]>([])
  const [actual, setActual] = useState<PlanActual | null>(null)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [cambiando, setCambiando] = useState(false)
  const [intento, setIntento] = useState(0)
  const [cargando, setCargando] = useState(true)
  const pagosHabilitados = suscripcion?.pagosHabilitados === true
  const demo = !pagosHabilitados && actual?.demoHabilitada
  const fechaFin = formatearFechaSuscripcion(suscripcion?.finPeriodoActual ?? null)
  const errores = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const alVolver = () => setCambiando(false)
    window.addEventListener('pageshow', alVolver)
    return () => window.removeEventListener('pageshow', alVolver)
  }, [])
  useEffect(() => { if (error && !cambiando && !cargando) errores.current?.focus() }, [error, cambiando, cargando])
  const version = useRef(0)
  useEffect(() => {
    const consulta = ++version.current
    let vigente = true
    Promise.all([leer('/api/planes/oferta'), usuarioId ? leer('/api/planes/actual') : Promise.resolve(null)]).then(([planes, cuenta]) => {
      if (!Array.isArray(planes) || planes.length !== 2 || !planes.every(esPlan) || new Set(planes.map(p => p.plan)).size !== 2 || (usuarioId && !esPlanActual(cuenta))) throw new Error('El servidor ha devuelto una oferta de planes no válida.')
      if (vigente && consulta === version.current) { setOferta([...planes].sort((a, b) => a.plan === b.plan ? 0 : a.plan === 'FREE' ? -1 : 1)); setActual(cuenta as PlanActual | null) }
    }).catch(e => { if (vigente && consulta === version.current) setError(e instanceof TypeError ? 'No hemos podido conectar. Vuelve a intentarlo.' : e instanceof Error ? e.message : 'No se han podido cargar los planes.') })
      .finally(() => { if (vigente && consulta === version.current) setCargando(false) })
    const invalidar = () => { version.current++ }
    return () => { vigente = false; invalidar() }
  }, [usuarioId, intento])
  async function cambiar(plan: NombrePlan) {
    if (cargando || cambiando) return
    const cambio = ++version.current
    setCambiando(true); setError(''); setMensaje('')
    try {
      const respuesta = await leer('/api/planes/demo/cambiar', plan)
      if (!esPlanActual(respuesta) || respuesta.plan !== plan) throw new Error('No se ha podido confirmar el cambio de plan. Vuelve a consultar tu cuenta.')
      if (cambio === version.current) { setActual(respuesta); setMensaje(`Plan ${plan === 'FREE' ? 'Free' : 'Premium'} activado en modo demostración.`) }
    } catch (e) {
      if (cambio !== version.current) return
      setActual(null)
      setError(e instanceof TypeError ? 'No hemos podido conectar. Vuelve a intentarlo.' : e instanceof Error ? e.message : 'No se ha podido confirmar el cambio de plan.')
      // La petición puede haber llegado al servidor aunque se haya perdido la respuesta.
      try { const respuesta = await leer('/api/planes/actual'); if (cambio === version.current && esPlanActual(respuesta)) { setActual(respuesta); if (respuesta.plan === plan) { setError(''); setMensaje(`Plan ${plan === 'FREE' ? 'Free' : 'Premium'} activado en modo demostración.`) } } } catch { /* Mantener el estado desconocido. */ }
    } finally { if (cambio === version.current) setCambiando(false) }
  }
  async function contratar() {
    if (cargando || cambiando) return
    setCambiando(true)
    setError('')
    try {
      await abrirStripe('checkout')
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se ha podido iniciar la contratación.')
      setCambiando(false)
    }
  }
  return <section className="planes" aria-labelledby="planes-titulo" aria-busy={cargando || cambiando}>
    <header className="planes-encabezado">
      <p className="planes-antetitulo">A TU MANERA</p>
      <h1 id="planes-titulo">Un espacio para cada viaje.</h1>
      <p>Planifica lo que viene. Guarda lo que se queda.</p>
    </header>
    {error && <Aviso tipo="error" ref={errores}>{error}<button className="boton" type="button" disabled={cambiando || cargando} onClick={() => { version.current++; setCargando(true); setError(''); setMensaje(''); setIntento(i => i + 1) }}>Reintentar consulta</button></Aviso>}
    {mensaje && <Aviso tipo="confirmacion" onCerrar={() => setMensaje('')}>{mensaje}</Aviso>}
    {cargando && <p className="planes-carga" role="status">Consultando los planes…</p>}
    {suscripcion?.cancelaAlFinPeriodo === true && <Aviso tipo="informacion">
      {fechaFin ? `Tu plan Premium termina el ${fechaFin}.` : 'Tu plan Premium se cancelará al final del período actual.'}
    </Aviso>}
    {suscripcion?.tienePortal === true && suscripcion.enPeriodoGracia !== true && <BotonPortalSuscripcion />}
    <div className="planes-tarjetas">{oferta.map(p => <article className={`plan-tarjeta${p.plan === 'PREMIUM' ? ' plan-destacado' : ''}`} key={p.plan} aria-labelledby={`plan-${p.plan}`}>
      <div className="plan-etiquetas"><span className="plan-etiqueta">{p.plan === 'FREE' ? 'Para empezar a explorar' : 'Para seguir descubriendo'}</span>
        {actual?.plan === p.plan && <span className="plan-actual">Tu plan actual</span>}</div>
      <h2 id={`plan-${p.plan}`}>{p.plan === 'FREE' ? 'Free' : 'Premium'}</h2>
      <p className="plan-descripcion">{p.plan === 'FREE' ? 'Organiza tus escapadas y reúne tus recuerdos en un mismo lugar.' : 'Más espacio para tus fotos y más rutas para seguir descubriendo.'}</p>
      <ul>
        <li><span aria-hidden="true">✓</span><span><strong>{p.generacionesMes}</strong> generaciones de itinerarios al mes</span></li>
        <li><span aria-hidden="true">✓</span><span><strong>{p.generacionesHora}</strong> generaciones por cada periodo móvil de 60 minutos</span></li>
        <li><span aria-hidden="true">✓</span><span><strong>{new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 }).format(p.cuotaBytes / (p.cuotaBytes >= 1073741824 ? 1073741824 : 1048576))} {p.cuotaBytes >= 1073741824 ? 'GiB' : 'MiB'}</strong> para tus recuerdos</span></li>
        <li><span aria-hidden="true">✓</span><span>Álbumes privados</span></li>
      </ul>
      <div className="plan-accion">
        {actual?.plan === p.plan ? <p className="plan-en-uso"><Icon name="usuario" /> Este es tu plan</p>
          : pagosHabilitados && actual?.plan === 'FREE' && p.plan === 'PREMIUM' ? <button className="boton boton-acento" type="button" disabled={cambiando || cargando} onClick={() => void contratar()}>{cambiando ? 'Abriendo Stripe…' : 'Contratar Premium'} <Icon name="flecha" /></button>
          : demo ? <button className={`boton ${p.plan === 'PREMIUM' ? 'boton-acento' : 'boton-secundario'}`} type="button" disabled={cambiando || cargando} onClick={() => void cambiar(p.plan)}>{cambiando ? 'Actualizando…' : `Probar ${p.plan === 'FREE' ? 'Free' : 'Premium'} en demo`}<Icon name="flecha" /></button>
          : !usuarioId ? <button className="boton boton-secundario" type="button" onClick={onEntrar}>Iniciar sesión <Icon name="flecha" /></button>
          : (!pagosHabilitados || !actual) && <p className="plan-no-disponible">{actual ? 'Contratación próximamente' : 'Consulta tu plan para ver las opciones disponibles.'}</p>}
      </div>
    </article>)}</div>
    {oferta.length > 0 && <footer className="planes-notas">
      <p>Los límites se aplican a tu cuenta.</p>
      {!pagosHabilitados && <p>{demo ? 'Puedes probar el cambio de plan en modo demostración. No se realizan cobros ni se contratan suscripciones.' : 'La compra de Premium aún no está disponible. No se realizan cobros desde esta pantalla.'}</p>}
      {!usuarioId && <p>Inicia sesión para consultar tu plan actual.</p>}
    </footer>}
  </section>
}
