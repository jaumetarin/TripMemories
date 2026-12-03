import './PiePagina.css'

const anio = new Date().getFullYear()
export function PiePagina({ onPlanes }: { onPlanes: () => void }) {
  return <footer className="rute-pie">
    <img className="rute-pie-logo" src="/brand/footer-logo.png" alt="Rute" width="853" height="364" loading="lazy" />
    <div className="rute-pie-contenido">
      <nav className="rute-pie-enlaces" aria-label="Información de Rute">
        <button type="button" disabled title="Próximamente">Sobre Rute</button>
        <button type="button" onClick={onPlanes}>Planes</button>
        <button type="button" disabled title="Próximamente">Contacto</button>
        <button type="button" disabled title="Próximamente">Cookies</button>
      </nav>
      <div className="rute-newsletter">
        <label htmlFor="rute-newsletter-correo">Suscríbete y recibe información de las<br className="rute-pie-salto" /> novedades en Rute</label>
        <div><input id="rute-newsletter-correo" type="email" placeholder="Correo electrónico" disabled aria-describedby="newsletter-pendiente" /><button type="button" disabled>Suscríbete</button></div>
        <p id="newsletter-pendiente">Newsletter, redes y enlaces informativos: próximamente.</p>
      </div>
      <div className="rute-pie-inferior"><span>© Rute {anio}</span><nav aria-label="Redes sociales, próximamente"><button type="button" disabled>Instagram</button><button type="button" disabled>X</button><button type="button" disabled>TikTok</button></nav></div>
    </div>
  </footer>
}
