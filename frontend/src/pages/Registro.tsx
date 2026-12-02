import { FotoLocal } from '../components/FotoLocal'
import { useEffect, useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import { ErrorCuenta, registrarCuenta } from '../sesion'
import { Icon } from '../assets/Icon'
import type { ModoCuenta } from './Cuenta'
import './Registro.css'

const AVISO_CONTRASENA = 'Revisa los requisitos de la contraseña antes de crear tu cuenta.'

export function Registro({ onCambiar }: { onCambiar: (modo: ModoCuenta) => void }) {
  const [nombre, setNombre] = useState('')
  const [correo, setCorreo] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [revisada, setRevisada] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [completado, setCompletado] = useState(false)
  const [error, setError] = useState('')
  const [campos, setCampos] = useState<Record<string, string>>({})
  const [mostrarContrasena, setMostrarContrasena] = useState(false)
  const errores = useRef<HTMLDivElement>(null)
  const confirmacionTitulo = useRef<HTMLHeadingElement>(null)
  const enviando = useRef(false)
  const requisitos = [
    { texto: 'Entre 8 y 128 caracteres', cumple: contrasena.length >= 8 && contrasena.length <= 128 },
    { texto: 'Al menos una letra', cumple: /\p{L}/u.test(contrasena) },
    { texto: 'Al menos un número', cumple: /\p{Nd}/u.test(contrasena) },
    { texto: 'Al menos un símbolo, como !, @ o #', cumple: /[\p{P}\p{S}]/u.test(contrasena) },
  ]
  const valida = requisitos.every(r => r.cumple)
  useEffect(() => { if (error) errores.current?.focus() }, [error])
  useEffect(() => { if (completado) confirmacionTitulo.current?.focus() }, [completado])

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando.current) return
    setError(''); setCampos({}); setRevisada(true)
    const pendientes: Record<string, string> = {}
    if (!nombre.trim()) pendientes.nombre = 'Introduce tu nombre.'
    if ((!correo.trim() || evento.currentTarget.querySelector<HTMLInputElement>('input[type="email"]')?.validity.typeMismatch)) pendientes.correo = 'Introduce un correo electrónico válido.'
    if (Object.keys(pendientes).length) { setCampos(pendientes); setError('Revisa los datos de tu cuenta.'); return }
    if (!valida) { setError(AVISO_CONTRASENA); return }
    if (contrasena !== confirmacion) {
      setCampos({ confirmacionContrasena: 'Las contraseñas no coinciden.' })
      setError('Revisa la confirmación de la contraseña.')
      return
    }
    enviando.current = true; setOcupado(true)
    try {
      await registrarCuenta(nombre, correo, contrasena, confirmacion)
      setContrasena(''); setConfirmacion(''); setMostrarContrasena(false); setCompletado(true)
    } catch (fallo) {
      if (fallo instanceof ErrorCuenta) { setError(fallo.message); setCampos(fallo.campos) }
      else setError(fallo instanceof Error && fallo.name === 'Error' ? fallo.message : 'No hemos podido conectar con el servidor. Vuelve a intentarlo.')
    } finally { enviando.current = false; setOcupado(false) }
  }

  function errorCampo(campo: string) {
    return campos[campo] ? <p className="registro-error-campo" id={`registro-error-${campo}`}>{campos[campo]}</p> : null
  }

  return <section className="registro" aria-labelledby="registro-titulo">
    <div className="registro-visual">
      <FotoLocal src="/images/home/mis-viajes.png" alt="Viajeros disfrutando del atardecer y las vistas de Estocolmo" width="1536" height="2048" />
      <p>Los viajes pasan.<br />Los recuerdos se quedan.</p>
    </div>
    <div className="registro-contenido">
      <p className="registro-antetitulo">BIENVENIDO A RUTE</p>
      {completado ? <div className="registro-confirmacion">
        <h1 id="registro-titulo" ref={confirmacionTitulo} tabIndex={-1}>Revisa tu correo.</h1>
        <div className="registro-confirmacion-texto" role="status">
          <p>Si la solicitud puede completarse, recibirás un enlace de verificación. Revisa también el correo no deseado. Si ya tienes cuenta, inicia sesión.</p>
          <p>Los enlaces caducan a los 30 minutos. Abre el más reciente y confirma con la contraseña que elegiste al registrarte.</p>
        </div>
        <button className="boton boton-acento" type="button" onClick={() => onCambiar('login')}>Ir a iniciar sesión<Icon name="flecha" /></button>
        <button className="registro-enlace" type="button" onClick={() => onCambiar('reenviar')}>No me ha llegado el correo</button>
      </div> : <>
        <h1 id="registro-titulo">Empieza tu historia.</h1>
        <p className="registro-introduccion">Un lugar para tus próximas rutas y tus mejores recuerdos.</p>
        <form className="registro-formulario" onSubmit={enviar} noValidate aria-busy={ocupado}>
          <fieldset disabled={ocupado}>
            <legend className="solo-lectores">Datos de registro</legend>
            <div className="registro-campo"><label htmlFor="registro-nombre">Tu nombre</label>
              <input className="rute-campo" id="registro-nombre" value={nombre} onChange={e => { setNombre(e.target.value); setCampos(actual => ({ ...actual, nombre: '' })) }} autoComplete="name" maxLength={120} required placeholder="¿Cómo te llamas?" aria-invalid={!!campos.nombre} aria-describedby={campos.nombre ? 'registro-error-nombre' : undefined} />{errorCampo('nombre')}</div>
            <div className="registro-campo"><label htmlFor="registro-correo">Correo electrónico</label>
              <input className="rute-campo" id="registro-correo" type="email" value={correo} onChange={e => { setCorreo(e.target.value); setCampos(actual => ({ ...actual, correo: '' })) }} autoComplete="email" maxLength={255} required placeholder="hola@ejemplo.com" aria-invalid={!!campos.correo} aria-describedby={campos.correo ? 'registro-error-correo' : undefined} />{errorCampo('correo')}</div>
            <div className="registro-campo"><label htmlFor="registro-contrasena">Contraseña</label>
              <div className="registro-clave"><input className="rute-campo" id="registro-contrasena" type={mostrarContrasena ? 'text' : 'password'} value={contrasena} onChange={e => {
                setContrasena(e.target.value)
                if (error === AVISO_CONTRASENA) setError('')
                if (campos.contrasena) setCampos({ ...campos, contrasena: '' })
              }} onBlur={() => setRevisada(true)} autoComplete="new-password" minLength={8} maxLength={128} required placeholder="Crea una contraseña segura" aria-invalid={!!campos.contrasena || revisada && !valida} aria-describedby={['registro-reglas', revisada ? 'registro-estado-clave' : '', campos.contrasena ? 'registro-error-contrasena' : ''].filter(Boolean).join(' ')} />
                <button type="button" className="registro-ver-clave" aria-controls="registro-contrasena registro-confirmacion" aria-pressed={mostrarContrasena} onClick={() => setMostrarContrasena(!mostrarContrasena)}>{mostrarContrasena ? 'Ocultar' : 'Mostrar'}</button>
              </div>
              <ul className="registro-reglas" id="registro-reglas" aria-label="Requisitos de la contraseña">{requisitos.map(r => <li key={r.texto} data-estado={revisada ? r.cumple ? 'cumplido' : 'pendiente' : undefined}><span aria-hidden="true">{revisada ? r.cumple ? '✓' : '×' : '•'}</span><span>{r.texto}{revisada && <span className="solo-lectores">{r.cumple ? ': cumplido' : ': pendiente'}</span>}</span></li>)}</ul>
              <p id="registro-estado-clave" role="status" className={`registro-estado-clave ${valida ? 'registro-clave-valida' : 'registro-error-campo'}`}>{revisada ? valida ? 'La contraseña cumple los requisitos.' : 'Completa los requisitos pendientes. Los espacios no cuentan como símbolo.' : ''}</p>
              {errorCampo('contrasena')}
            </div>
            <div className="registro-campo"><label htmlFor="registro-confirmacion">Confirmar contraseña</label>
              <input className="rute-campo" id="registro-confirmacion" type={mostrarContrasena ? 'text' : 'password'} value={confirmacion} onChange={e => { setConfirmacion(e.target.value); setCampos(actual => ({ ...actual, confirmacionContrasena: '' })) }} autoComplete="new-password" maxLength={128} required placeholder="Repite tu contraseña" aria-invalid={!!campos.confirmacionContrasena} aria-describedby={campos.confirmacionContrasena ? 'registro-error-confirmacionContrasena' : undefined} />{errorCampo('confirmacionContrasena')}</div>
          </fieldset>
          {error && <div className="registro-error" ref={errores} tabIndex={-1} role="alert">{error}</div>}
          <button className="boton boton-acento registro-enviar" type="submit" disabled={ocupado}>{ocupado ? 'Creando tu cuenta…' : 'Crear cuenta'}{!ocupado && <Icon name="flecha" />}</button>
          <p className="registro-ayuda" role="status">{ocupado ? 'Estamos comprobando tu solicitud. No hace falta volver a enviarla.' : 'Necesitarás verificar tu correo antes de iniciar sesión.'}</p>
        </form>
        <p className="registro-acceso">¿Ya tienes una cuenta? <button className="registro-enlace" type="button" disabled={ocupado} onClick={() => onCambiar('login')}>Inicia sesión</button></p>
      </>}
    </div>
  </section>
}
