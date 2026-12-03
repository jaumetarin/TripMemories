import { useEffect, useId, useRef } from 'react'
import './CargaRuta.css'

type Props = { tipo: 'lugares' | 'itinerario'; destino: string; compacta?: boolean; enfocar?: boolean; principal?: boolean }

export function CargaRuta({ tipo, destino, compacta = false, enfocar = false, principal = false }: Props) {
  const titulo = useRef<HTMLHeadingElement>(null)
  const id = useId()
  const Titulo = principal ? 'h1' : 'h2'
  useEffect(() => { if (enfocar) titulo.current?.focus() }, [enfocar])
  return <section className={`carga-ruta${compacta ? ' carga-ruta-compacta' : ''}`} aria-labelledby={principal ? 'crear-titulo' : id}>
    <svg className="carga-ruta-dibujo" viewBox="0 0 1200 700" fill="none" aria-hidden="true" focusable="false">
      <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path strokeWidth="2.5" d="M-30 590C85 495 36 340 119 269" />
        <path strokeWidth="2.8" d="M208 229C351 148 433 541 689 520C1007 493 902 45 634 91C365 137 209 406 354 582C505 764 831 622 817 365C806 153 494 115 423 339C350 571 596 718 755 578C914 438 746 130 549 199C323 279 483 639 699 608C947 572 787 185 931 59C1017-17 1083 44 1125 109" />
        <path strokeWidth="1.7" d="M329 439C285 222 528 87 700 184C889 292 851 580 667 620C436 670 286 380 453 230C656 48 956 407 816 609" />
        <path strokeWidth="2.2" d="M1136 289C1108 423 1031 610 1215 680" />
      </g>
      <image className="carga-ruta-pajaro carga-ruta-pajaro-uno" href="/brand/bird.png" x="65" y="205" width="85" height="93" transform="rotate(-20 107 251)" />
      <image className="carga-ruta-pajaro carga-ruta-pajaro-dos" href="/brand/bird.png" x="1100" y="140" width="75" height="82" transform="rotate(40 1137 181)" />
    </svg>
    <div className="carga-ruta-texto">
      <Titulo id={principal ? 'crear-titulo' : id} ref={titulo} tabIndex={-1}>{tipo === 'itinerario' ? 'Generando ruta' : 'Encontrando lugares'}</Titulo>
      <p className="carga-ruta-destino">{destino}</p>
      <p className="carga-ruta-estado" role="status" aria-live="polite">{tipo === 'itinerario' ? 'Organizando tu viaje' : 'Buscando según tus intereses'}<span aria-hidden="true" className="carga-ruta-puntos"><i /><i /><i /></span></p>
      {!compacta && <p className="carga-ruta-ayuda">{tipo === 'itinerario' ? 'Puede tardar unos minutos. Mantén esta página abierta; tu itinerario aparecerá cuando esté listo.' : 'Tus datos y selecciones se conservan mientras encontramos lugares para tu viaje.'}</p>}
    </div>
  </section>
}
