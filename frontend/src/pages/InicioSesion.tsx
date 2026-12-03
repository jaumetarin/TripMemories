import { FotoLocal } from '../components/FotoLocal'
import { useEffect, useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import { ErrorCuenta, iniciarSesion } from '../sesion'
import type { UsuarioCuenta } from '../sesion'
import { Icon } from '../assets/Icon'
import type { ModoCuenta } from './Cuenta'
import './InicioSesion.css'

type Props = { onCambiar: (modo: ModoCuenta) => void; onEntrar: (usuario: UsuarioCuenta) => void }

export function InicioSesion({ onCambiar, onEntrar }: Props) {
  const [correo, setCorreo] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [mostrar, setMostrar] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [campos, setCampos] = useState<Record<string, string>>({})
  const errores = useRef<HTMLDivElement>(null)
  const enviando = useRef(false)
  const vigente = useRef(true)
  useEffect(() => { vigente.current = true; return () => { vigente.current = false } }, [])
  useEffect(() => { if (error) errores.current?.focus() }, [error])

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando.current) return
    setError(''); setCampos({})
    const pendientes: Record<string, string> = {}
    if ((!correo.trim() || evento.currentTarget.querySelector<HTMLInputElement>('input[type="email"]')?.validity.typeMismatch)) pendientes.correo = 'Introduce un correo electrónico válido.'
    if (!contrasena) pendientes.contrasena = 'Introduce tu contraseña.'
    if (Object.keys(pendientes).length) {
      setCampos(pendientes); setError('Completa el correo y la contraseña para iniciar sesión.'); return
    }
    enviando.current = true; setOcupado(true)
    try {
      const usuario = await iniciarSesion(correo, contrasena)
      if (!vigente.current) {
        // Actualizar la cuenta sin cambiar la pantalla elegida después de salir.
        window.dispatchEvent(new Event('sesion-actualizada'))
        return
      }
      setContrasena(''); setMostrar(false)
      onEntrar(usuario)
    } catch (fallo) {
      if (!vigente.current) return
      if (fallo instanceof ErrorCuenta) { setError(fallo.message); setCampos(fallo.campos) }
      else setError(fallo instanceof Error && fallo.name === 'Error' ? fallo.message : 'No hemos podido conectar con el servidor. Vuelve a intentarlo.')
    } finally { enviando.current = false; if (vigente.current) setOcupado(false) }
  }

  return <section className="inicio-sesion" aria-labelledby="acceso-titulo">
    <div className="acceso-visual"><FotoLocal src="/images/home/mis-viajes.png" alt="Viajeros disfrutando del atardecer y las vistas de Estocolmo" width="1536" height="2048" />
      <p>Los viajes pasan.<br />Los recuerdos se quedan.</p>
    </div>
    <div className="acceso-contenido">
      <p className="acceso-antetitulo">BIENVENIDO A RUTE</p>
      <h1 id="acceso-titulo">Qué bien verte de nuevo.</h1>
      <p className="acceso-introduccion">Tu próxima ruta te está esperando.</p>
      <form className="acceso-formulario" onSubmit={enviar} noValidate aria-busy={ocupado}>
        <fieldset disabled={ocupado}><legend className="solo-lectores">Datos de acceso</legend>
          <div className="acceso-campo"><label htmlFor="acceso-correo">Correo electrónico</label>
            <input className="rute-campo" id="acceso-correo" type="email" value={correo} onChange={e => { setCorreo(e.target.value); if (campos.correo) setCampos(actual => ({ ...actual, correo: '' })) }} autoComplete="email" maxLength={255} required placeholder="hola@ejemplo.com" aria-invalid={!!campos.correo} aria-describedby={campos.correo ? 'acceso-error-correo' : undefined} />
            {campos.correo && <p className="acceso-error-campo" id="acceso-error-correo">{campos.correo}</p>}
          </div>
          <div className="acceso-campo"><label htmlFor="acceso-contrasena">Contraseña</label>
            <div className="acceso-clave"><input className="rute-campo" id="acceso-contrasena" type={mostrar ? 'text' : 'password'} value={contrasena} onChange={e => { setContrasena(e.target.value); if (campos.contrasena) setCampos(actual => ({ ...actual, contrasena: '' })) }} autoComplete="current-password" maxLength={128} required placeholder="Tu contraseña" aria-invalid={!!campos.contrasena} aria-describedby={campos.contrasena ? 'acceso-error-contrasena' : undefined} />
              <button type="button" className="acceso-mostrar" aria-pressed={mostrar} aria-controls="acceso-contrasena" onClick={() => setMostrar(!mostrar)}>{mostrar ? 'Ocultar' : 'Mostrar'}</button>
            </div>
            {campos.contrasena && <p className="acceso-error-campo" id="acceso-error-contrasena">{campos.contrasena}</p>}
          </div>
        </fieldset>
        {error && <div className="acceso-error" ref={errores} tabIndex={-1} role="alert">{error}</div>}
        <button className="boton boton-acento acceso-enviar" type="submit" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}{!ocupado && <Icon name="flecha" />}</button>
        <p className="acceso-estado" role="status">{ocupado ? 'Estamos comprobando tu cuenta. No hace falta volver a enviarlo.' : ''}</p>
      </form>
      <p className="acceso-registro">¿Todavía no tienes cuenta? <button type="button" className="acceso-enlace" disabled={ocupado} onClick={() => onCambiar('registro')}>Regístrate</button></p>
      <button type="button" className="acceso-enlace acceso-reenviar" disabled={ocupado} onClick={() => onCambiar('reenviar')}>¿No has verificado tu correo? Solicita otro enlace</button>
    </div>
  </section>
}
