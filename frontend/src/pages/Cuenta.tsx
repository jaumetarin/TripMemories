import type { UsuarioCuenta } from '../sesion'
import { Registro } from './Registro'
import { InicioSesion } from './InicioSesion'
import { VerificacionCorreo } from './VerificacionCorreo'

export type ModoCuenta = 'login' | 'registro' | 'reenviar' | 'verificar'
type Props = { modo: ModoCuenta; token: string; onCambiar: (modo: ModoCuenta) => void; onEntrar: (usuario: UsuarioCuenta) => void }

export function Cuenta(props: Props) {
  if (props.modo === 'registro') return <Registro onCambiar={props.onCambiar} />
  if (props.modo === 'verificar' || props.modo === 'reenviar') return <VerificacionCorreo modo={props.modo} token={props.token} onCambiar={props.onCambiar} />
  return <InicioSesion onCambiar={props.onCambiar} onEntrar={props.onEntrar} />
}
