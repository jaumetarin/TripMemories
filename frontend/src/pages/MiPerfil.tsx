import { Icon } from '../assets/Icon'
import { Aviso } from '../components/Aviso'
import { BotonPortalSuscripcion } from '../components/BotonPortalSuscripcion'
import type { UsuarioCuenta } from '../sesion'
import { formatearFechaSuscripcion } from '../suscripciones'
import type { EstadoSuscripcion } from '../suscripciones'
import './MiPerfil.css'

type Props = {
  usuario: UsuarioCuenta
  suscripcion?: EstadoSuscripcion | null
  onCrear: () => void
  onViajes: () => void
  onRecuerdos: () => void
  onPlanes: () => void
}

export function MiPerfil({ usuario, suscripcion = null, onCrear, onViajes, onRecuerdos, onPlanes }: Props) {
  const inicial = Array.from(usuario.nombre.trim())[0]?.toLocaleUpperCase('es') || 'R'
  const tienePortal = suscripcion?.tienePortal === true && suscripcion.enPeriodoGracia !== true
  const fechaFin = formatearFechaSuscripcion(suscripcion?.finPeriodoActual ?? null)
  return <section className="mi-perfil" aria-labelledby="perfil-titulo">
    <header className="perfil-encabezado">
      <h1 id="perfil-titulo">Mi perfil</h1>
      <button className="perfil-enlace" type="button" onClick={onPlanes}>Ver planes <Icon name="flecha" /></button>
    </header>
    <div className="perfil-distribucion">
      <aside className="perfil-resumen" aria-label="Tu cuenta en Rute">
        <div className="perfil-avatar" aria-hidden="true">{inicial}</div>
        <h2>{usuario.nombre}</h2>
        <p>Más viajes. Más historias.</p>
        <span className="perfil-verificado"><Icon name="candado" /> Correo verificado</span>
      </aside>
      <div className="perfil-informacion">
        <h2>Tu información</h2>
        <dl className="perfil-datos">
          <div><dt>Nombre</dt><dd>{usuario.nombre}</dd></div>
          <div><dt>Correo electrónico</dt><dd>{usuario.correo}</dd></div>
        </dl>
        <p className="perfil-ayuda">La edición de los datos de tu cuenta estará disponible próximamente.</p>
        {suscripcion?.cancelaAlFinPeriodo === true && <Aviso tipo="informacion">
          {fechaFin ? `Tu plan Premium termina el ${fechaFin}.` : 'Tu plan Premium se cancelará al final del período actual.'}
        </Aviso>}
        {tienePortal && <BotonPortalSuscripcion />}
        <p className="perfil-privacidad"><Icon name="candado" /> Tus álbumes son privados. Solo tú puedes ver las fotos que guardas en Rute.</p>
        <button className="boton boton-secundario" type="button" onClick={onCrear}>Crear mi itinerario <Icon name="flecha" /></button>
        <nav className="perfil-accesos" aria-label="Tu espacio personal">
          <button type="button" onClick={onViajes}><Icon name="maleta" /><span>Mis viajes</span><Icon name="derecha" /></button>
          <button type="button" onClick={onRecuerdos}><Icon name="album" /><span>Mis recuerdos</span><Icon name="derecha" /></button>
        </nav>
      </div>
    </div>
  </section>
}
