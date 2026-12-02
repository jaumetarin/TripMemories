import type { ImgHTMLAttributes } from 'react'
import { anchosFotos } from '../anchosFotos'

/** Serves responsive derivatives while retaining the original photograph on disk. */
export function FotoLocal({ src, sizes = '(max-width: 800px) 100vw, 50vw', ...props }: ImgHTMLAttributes<HTMLImageElement> & { src: string }) {
  const base = anchosFotos[src]
    ? src.replace('/images/', '/images/optimized/').slice(0, -4) : null
  return <img {...props} src={base ? `${base}-1280.webp` : src}
    srcSet={base ? [640, 1280, 1920].map(ancho => `${base}-${ancho}.webp ${Math.min(ancho, anchosFotos[src])}w`).join(', ') : undefined} sizes={base ? sizes : undefined} />
}
