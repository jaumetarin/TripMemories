import { useEffect, useRef, useState } from 'react'
import { Icon } from '../assets/Icon'
import './Cabecera.css'

type Props = {
  pantalla: string
  autenticado: boolean
  comprobandoSesion: boolean
  cerrando: boolean
  onInicio: () => void
  onCrear: () => void
  onViajes: () => void
  onRecuerdos: () => void
  onEntrar: () => void
  onPerfil: () => void
  onSalir: () => void
}

export function Cabecera({ pantalla, autenticado, comprobandoSesion, cerrando, onInicio, onCrear, onViajes, onRecuerdos, onEntrar, onPerfil, onSalir }: Props) {
  const [abierto, setAbierto] = useState(false)
  const [cuentaAbierta, setCuentaAbierta] = useState(false)
  const menu = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!abierto) return
    const cerrar = (evento: KeyboardEvent) => { if (evento.key === 'Escape' && !cuentaAbierta) { setAbierto(false); setCuentaAbierta(false); menu.current?.focus() } }
    document.addEventListener('keydown', cerrar)
    return () => document.removeEventListener('keydown', cerrar)
  }, [abierto, cuentaAbierta])
  const cuenta = useRef<HTMLDivElement>(null)
  const botonCuenta = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!cuentaAbierta) return
    function fuera(evento: PointerEvent) {
      if (evento.target instanceof Node && !cuenta.current?.contains(evento.target)) setCuentaAbierta(false)
    }
    function teclado(evento: KeyboardEvent) {
      if (evento.key === 'Escape') { setCuentaAbierta(false); botonCuenta.current?.focus() }
    }
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', teclado)
    return () => { document.removeEventListener('pointerdown', fuera); document.removeEventListener('keydown', teclado) }
  }, [cuentaAbierta])
  function ir(accion: () => void) { setAbierto(false); setCuentaAbierta(false); accion() }
  return <header className="rute-cabecera">
    <button className="rute-marca" type="button" onClick={() => ir(onInicio)} aria-label="Rute, inicio" disabled={cerrando}>
      <img src="/brand/logo.png" alt="Rute" width="290" height="124" />
    </button>
    <button ref={menu} className="rute-menu" type="button" aria-expanded={abierto} aria-controls="rute-navegacion" onClick={() => { setAbierto(!abierto); setCuentaAbierta(false) }} aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">{abierto ? <path d="m5 5 14 14M19 5 5 19" /> : <path d="M3 6h18M3 12h18M3 18h18" />}</svg>
    </button>
    <nav id="rute-navegacion" className={`rute-navegacion${abierto ? ' rute-navegacion-abierta' : ''}`} aria-label="Navegación principal">
      <button type="button" onClick={() => ir(onCrear)} aria-current={pantalla === 'crear' ? 'page' : undefined} disabled={cerrando}>Crear viaje</button>
      <button type="button" onClick={() => ir(onViajes)} aria-current={pantalla === 'viajes' ? 'page' : undefined} disabled={cerrando}>Mis viajes</button>
      <button type="button" onClick={() => ir(onRecuerdos)} aria-current={pantalla === 'recuerdos' ? 'page' : undefined} disabled={cerrando}>Mis recuerdos</button>
      {autenticado ? <div className="rute-sesion" ref={cuenta} onBlur={evento => {
        if (!evento.currentTarget.contains(evento.relatedTarget)) setCuentaAbierta(false)
      }}>
        <button ref={botonCuenta} type="button" className="rute-cuenta-boton" onClick={() => setCuentaAbierta(!cuentaAbierta)} aria-expanded={cuentaAbierta} aria-controls="rute-cuenta-opciones" disabled={cerrando}>
          <Icon name="usuario" />{cerrando ? 'Cerrando…' : 'Mi cuenta'}<span aria-hidden="true">⌄</span>
        </button>
        {cuentaAbierta && <div className="rute-cuenta-opciones" id="rute-cuenta-opciones">
          <button type="button" onClick={() => ir(onPerfil)} aria-current={pantalla === 'perfil' ? 'page' : undefined} disabled={cerrando}>Mi perfil</button>
          <button type="button" className="rute-salir" onClick={() => ir(onSalir)} disabled={cerrando}>Cerrar sesión</button>
        </div>}
      </div> : <button type="button" onClick={() => ir(onEntrar)} aria-current={pantalla === 'cuenta' ? 'page' : undefined} disabled={comprobandoSesion}>Iniciar sesión</button>}
      <button className="rute-buscar" type="button" disabled title="Búsqueda global pendiente de implementar" aria-label="Buscar, próximamente">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.5" /><path d="m16 16 6 6" /></svg>Buscar<small>Próximamente</small>
      </button>
    </nav>
  </header>
}
