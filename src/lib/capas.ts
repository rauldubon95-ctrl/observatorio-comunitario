import type { Indicador } from './tipos.ts'

export type Valores = Map<string, number>
export type Capa = { indicador: Indicador; valores: Valores; cortes: number[] }

/** Cinco grupos con cantidades parecidas de territorios. Devuelve dónde empieza cada grupo, sin repetir. */
export function cortes(valores: Iterable<number>, grupos = 5): number[] {
  const v = [...valores].sort((a, b) => a - b)
  if (!v.length) return []
  return [...new Set(Array.from({ length: grupos }, (_, i) => v[Math.floor((i * v.length) / grupos)]!))]
}
export const grupo = (n: number, desde: number[]) => Math.max(0, desde.findLastIndex((c) => n >= c))

const formatos = new Map<number, Intl.NumberFormat>()
export function numero(n: number, decimales = 0): string {
  if (!formatos.has(decimales)) formatos.set(decimales, new Intl.NumberFormat('es-SV', { minimumFractionDigits: 0, maximumFractionDigits: decimales }))
  return formatos.get(decimales)!.format(n)
}
export const conUnidad = (n: number, i: Pick<Indicador, 'unidad' | 'decimales'>) => `${numero(n, i.decimales)}${i.unidad.startsWith('%') ? '' : ' '}${i.unidad}`

/** Texto de la leyenda: «10 a 24.9». El último grupo no tiene tope escrito. */
export function rangos(desde: number[], maximo: number, decimales: number): string[] {
  const paso = 10 ** -decimales
  return desde.map((c, i) => (i === desde.length - 1 ? `${numero(c, decimales)} a ${numero(maximo, decimales)}` : `${numero(c, decimales)} a ${numero(Math.max(c, desde[i + 1]! - paso), decimales)}`))
}

/** El valor que deja la mitad por debajo y la mitad por encima. */
export function mediana(valores: Iterable<number>): number {
  const v = [...valores].sort((a, b) => a - b), m = v.length >> 1
  return v.length ? (v.length % 2 ? v[m]! : (v[m - 1]! + v[m]!) / 2) : NaN
}
