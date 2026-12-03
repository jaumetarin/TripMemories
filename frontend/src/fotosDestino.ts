export function fotoDestino(nombre: string) {
  const ciudad = nombre.split(',')[0].trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const fotos: Record<string, string> = {
    valencia: '/images/revision/valencia.png', madrid: '/images/revision/madrid.png',
    milan: '/images/revision/milan.png', berlin: '/images/revision/berlin.png',
    estocolmo: '/images/home/mis-viajes.png', stockholm: '/images/home/mis-viajes.png',
    liubliana: '/images/home/hero.png', ljubljana: '/images/home/hero.png',
  }
  return fotos[ciudad]
}
