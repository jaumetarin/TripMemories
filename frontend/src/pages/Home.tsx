import { FotoLocal } from '../components/FotoLocal'
import './Home.css'

type HomeProps = {
  onCrearItinerario: () => void
  onVerViajes: () => void
  onVerRecuerdos: () => void
}

export function Home({ onCrearItinerario, onVerViajes, onVerRecuerdos }: HomeProps) {
  const accesos = [
    { titulo: 'Crear viaje', foto: 'crear-viaje.png', ancho: 2048, alto: 1371, accion: onCrearItinerario },
    { titulo: 'Mis viajes', foto: 'mis-viajes.png', ancho: 1536, alto: 2048, accion: onVerViajes },
    { titulo: 'Mis recuerdos', foto: 'mis-recuerdos.png', ancho: 2048, alto: 1430, accion: onVerRecuerdos },
  ]
  return <div className="inicio-rute">
    <section className="inicio-portada" aria-labelledby="inicio-titulo">
      <FotoLocal className="inicio-foto-principal" src="/images/home/hero.png" alt="Un grupo de viajeros junto al río en Liubliana" width="1570" height="1047" fetchPriority="high" sizes="100vw" />
      <aside className="inicio-definicion" aria-labelledby="definicion-ruta">
        <h2 id="definicion-ruta">Ruta</h2>
        <div><p>[Del fr. route]</p><ol>
          <li>Itinerario para el viaje.</li>
          <li>Camino o dirección que se toma para un propósito.</li>
          <li>Organización que permite disfrutar al máximo de un lugar :)</li>
        </ol></div>
      </aside>
      <h1 id="inicio-titulo">Vayas donde vayas,<br />que haya una <strong>ruta.</strong></h1>
    </section>
    <section className="inicio-accesos" aria-label="Tu próxima ruta empieza aquí">
      <img className="inicio-pajaro inicio-pajaro-uno" src="/brand/bird.png" alt="" width="153" height="167" />
      <div className="inicio-tarjetas">{accesos.map(acceso => <button className="inicio-tarjeta" type="button" onClick={acceso.accion} key={acceso.titulo}>
        <span className="inicio-tarjeta-foto"><FotoLocal src={`/images/home/${acceso.foto}`} alt="" width={acceso.ancho} height={acceso.alto} loading="lazy" decoding="async" sizes="(max-width: 760px) 100vw, 33vw" /></span>
        <span className="inicio-tarjeta-titulo">{acceso.titulo}</span>
      </button>)}</div>
      <img className="inicio-pajaro inicio-pajaro-dos" src="/brand/bird.png" alt="" width="153" height="167" />
    </section>
  </div>
}
