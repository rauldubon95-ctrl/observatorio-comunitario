import { consultar } from './publico.ts'
import { TIPOS, type Punto } from './fondos.ts'
import { nombreZona, ruta } from './territorio.ts'
import type { Ambiental } from './tipos.ts'

let pedido: Promise<Ambiental[]> | undefined
/** Se pide una vez por visita: los usan el mapa principal y la pestaña Ambiente. */
export const cargarAmbientales = () => (pedido ??= consultar<Ambiental[]>('ambiente').catch((e) => { pedido = undefined; throw e }))
export const puntosDe = (casos: Ambiental[]): Punto[] => casos.map((c) => ({ codigo: c.codigo, nombre: c.nombre, lon: c.lon, lat: c.lat, territorio: c.territorio, color: TIPOS[c.tipo].color }))
/** El lugar y su distrito, sin decir dos veces el mismo nombre. */
export function dondeEsta(c: Ambiental): string {
  const partes = c.lugar.split(', '), nombres = ruta(c.territorio).map((t) => t.nombre)
  while (partes.length && nombres.includes(partes.at(-1)!)) partes.pop()
  return [partes.join(', '), nombreZona(c.territorio)].filter(Boolean).join('. ')
}
export const EXACTITUD: Record<Ambiental['precision'], string> = {
  lugar: 'El punto marca el río, el cerro, la obra o el cantón de que se trata. No señala viviendas ni personas.', distrito: 'Solo se sabe el distrito: la marca está en su centro.',
  municipio: 'Solo se sabe el municipio. No aparece en el mapa.', departamento: 'Solo se sabe el departamento. No aparece en el mapa.',
}
