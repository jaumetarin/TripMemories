import { useEffect, useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import { ErrorCuenta, reenviarVerificacion, verificarCorreo } from '../sesion'
import { Icon } from '../assets/Icon'
import type { ModoCuenta } from './Cuenta'
import './VerificacionCorreo.css'

type Props = { modo: 'verificar' | 'reenviar'; token: string; onCambiar: (modo: ModoCuenta) => void }

export function VerificacionCorreo({ modo, token, onCambiar }: Props) {
  const reenviando = modo === 'reenviar'
  const [correo, setCorreo] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [mostrar, setMostrar] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [completado, setCompletado] = useState(false)
  const [error, setError] = useState('')
  const [campos, setCampos] = useState<Record<string, string>>({})
  const enviando = useRef(false)
  const errores = useRef<HTMLDivElement>(null)
  const titulo = useRef<HTMLHeadingElement>(null)
  const sinEnlace = !reenviando && !token

  useEffect(() => { if (error) errores.current?.focus() }, [error])
  useEffect(() => { if (completado) titulo.current?.focus() }, [completado])

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando.current || sinEnlace) return
    setError(''); setCampos({})
    if (reenviando && (!correo.trim() || evento.currentTarget.querySelector<HTMLInputElement>('input[type="email"]')?.validity.typeMismatch)) {
      setCampos({ correo: 'Introduce un correo electrónico válido.' }); setError('Revisa el correo para solicitar un nuevo enlace.'); return
    }
    if (!reenviando && !contrasena) {
      setCampos({ contrasena: 'Introduce la contraseña que elegiste al registrarte.' })
      setError('Falta tu contraseña para confirmar la cuenta.')
      return
    }
    enviando.current = true; setOcupado(true)
    try {
      if (reenviando) await reenviarVerificacion(correo)
      else await verificarCorreo(token, contrasena)
      setContrasena(''); setMostrar(false); setCompletado(true)
    } catch (fallo) {
      if (fallo instanceof ErrorCuenta) { setError(fallo.message); setCampos(fallo.campos) }
      else setError(fallo instanceof Error && fallo.name === 'Error' ? fallo.message : 'No hemos podido conectar con el servidor. Vuelve a intentarlo.')
    } finally { enviando.current = false; setOcupado(false) }
  }

  const encabezado = completado ? reenviando ? 'Revisa tu correo.' : 'Tu cuenta ya está lista.'
    : reenviando ? 'Un nuevo enlace para ti.' : sinEnlace ? 'Necesitas tu enlace.' : 'Confirma que eres tú.'

  return <section className="verificacion" aria-labelledby="verificacion-titulo">
    <div className="verificacion-intro"><p className="verificacion-antetitulo">TU CUENTA DE RUTE</p>
      <h1 id="verificacion-titulo" ref={titulo} tabIndex={-1}>{encabezado}</h1>
      <p>{completado ? reenviando ? 'Estamos un paso más cerca de tu próxima ruta.' : 'Tu próximo viaje empieza aquí.'
        : reenviando ? 'Solicita otro enlace para verificar tu dirección de correo.' : 'Solo falta verificar tu correo para empezar a planear.'}</p>
    </div>
    <div className="verificacion-panel">
      <span className="verificacion-simbolo" aria-hidden="true">{completado && !reenviando ? <span>✓</span> : <Icon name={reenviando ? 'flecha' : 'candado'} />}</span>
      {completado ? <>
        <div className="verificacion-resultado" role="status">
          <h2>{reenviando ? 'Comprueba tu buzón' : 'Correo verificado'}</h2>
          <p>{reenviando ? 'Si existe una solicitud pendiente para ese correo y puede reenviarse, recibirás otro enlace. Revisa también el correo no deseado.' : 'Tu cuenta de Rute está lista para iniciar sesión. Accede con el correo y la contraseña que elegiste al registrarte.'}</p>
          {reenviando && <p>Abre el enlace más reciente: caduca a los 30 minutos. Espera al menos un minuto antes de solicitar otro.</p>}
        </div>
        <button className="boton boton-acento verificacion-principal" type="button" onClick={() => onCambiar('login')}>Iniciar sesión<Icon name="flecha" /></button>
      </> : sinEnlace ? <>
        <h2>Abre el correo de Rute</h2>
        <p className="verificacion-texto">Para verificar tu cuenta necesitas el enlace que te enviamos al registrarte. Revisa también el correo no deseado. Si no lo encuentras o ha caducado, solicita uno nuevo.</p>
        <button className="boton boton-acento verificacion-principal" type="button" onClick={() => onCambiar('reenviar')}>Solicitar nuevo enlace<Icon name="flecha" /></button>
      </> : <>
        <h2>{reenviando ? 'Reenviar verificación' : 'Verificar mi correo'}</h2>
        <p className="verificacion-texto">{reenviando ? 'Introduce el correo con el que solicitaste tu cuenta.' : 'Introduce la contraseña que elegiste al registrarte para confirmar que esta cuenta es tuya.'}</p>
        <form className="verificacion-formulario" onSubmit={enviar} noValidate aria-busy={ocupado}>
          <fieldset disabled={ocupado}><legend className="solo-lectores">{reenviando ? 'Solicitud de nuevo enlace' : 'Confirmación del correo'}</legend>
            {reenviando ? <div className="verificacion-campo"><label htmlFor="verificacion-correo">Correo electrónico</label>
              <input className="rute-campo" id="verificacion-correo" type="email" value={correo} onChange={e => setCorreo(e.target.value)} autoComplete="email" maxLength={255} required placeholder="hola@ejemplo.com" aria-invalid={!!campos.correo} aria-describedby={campos.correo ? 'verificacion-error-correo' : undefined} />
              {campos.correo && <p className="verificacion-error-campo" id="verificacion-error-correo">{campos.correo}</p>}
            </div> : <div className="verificacion-campo"><label htmlFor="verificacion-contrasena">Contraseña elegida al registrarte</label>
              <div className="verificacion-clave"><input className="rute-campo" id="verificacion-contrasena" type={mostrar ? 'text' : 'password'} value={contrasena} onChange={e => setContrasena(e.target.value)} autoComplete="current-password" maxLength={128} required aria-invalid={!!campos.contrasena} aria-describedby="verificacion-ayuda-clave" />
                <button type="button" className="verificacion-mostrar" aria-pressed={mostrar} aria-controls="verificacion-contrasena" onClick={() => setMostrar(!mostrar)}>{mostrar ? 'Ocultar' : 'Mostrar'}</button>
              </div>
              <p id="verificacion-ayuda-clave" className={campos.contrasena ? 'verificacion-error-campo' : 'verificacion-ayuda'}>{campos.contrasena || 'Es la misma contraseña que utilizarás para iniciar sesión.'}</p>
            </div>}
          </fieldset>
          {error && <div className="verificacion-error" ref={errores} tabIndex={-1} role="alert">{error}</div>}
          <button className="boton boton-acento verificacion-principal" type="submit" disabled={ocupado}>{ocupado ? reenviando ? 'Solicitando enlace…' : 'Verificando…' : reenviando ? 'Enviar nuevo enlace' : 'Verificar mi correo'}{!ocupado && <Icon name="flecha" />}</button>
          <p className="verificacion-ayuda" role="status">{ocupado ? 'Estamos comprobando tu solicitud. No hace falta volver a enviarla.' : reenviando ? 'Espera al menos un minuto entre solicitudes. Los enlaces caducan a los 30 minutos.' : 'Si no recuerdas haber solicitado esta cuenta, no la actives.'}</p>
        </form>
      </>}
      <div className="verificacion-enlaces">
        {!reenviando && !sinEnlace && !completado && <button type="button" disabled={ocupado} onClick={() => onCambiar('reenviar')}>¿El enlace ha caducado? Solicitar otro</button>}
        {!completado && <button type="button" disabled={ocupado} onClick={() => onCambiar('login')}>Volver a iniciar sesión</button>}
        {reenviando && !completado && <button type="button" disabled={ocupado} onClick={() => onCambiar('registro')}>Volver a crear cuenta</button>}
      </div>
    </div>
    <img className="verificacion-pajaro" src="/brand/bird.png" alt="" width="153" height="167" />
  </section>
}
