import { cpSync, existsSync } from 'node:fs'
import { resolve, relative, join, extname } from 'node:path'
import type { Plugin } from 'vite'

/** Copia los recursos publicados y conserva los originales únicamente en public. */
export function copiarPublicos(): Plugin {
  let origen = '', destino = ''
  return {
    name: 'rute-publicos-optimizados', apply: 'build',
    configResolved(config) {
      origen = resolve(config.root, 'public')
      destino = resolve(config.root, config.build.outDir)
    },
    writeBundle() {
      cpSync(origen, destino, { recursive: true, filter: archivo => {
        const ruta = relative(origen, archivo)
        if (ruta.startsWith('fonts') && extname(archivo) === '.ttf' && existsSync(archivo.slice(0, -4) + '.woff2')) return false
        if (ruta.startsWith('images') && extname(archivo) === '.png') {
          const optimizada = join(origen, 'images', 'optimized', relative(join(origen, 'images'), archivo)).slice(0, -4) + '-1280.webp'
          if (existsSync(optimizada)) return false
        }
        return true
      } })
    },
  }
}
