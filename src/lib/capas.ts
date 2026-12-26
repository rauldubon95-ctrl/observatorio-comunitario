import { consultar } from './publico.ts'
import type { Indicador } from './tipos.ts'

export type Valores = Map<string, number>
/** Los valores son de todo el país. Los cortes y el máximo, de lo que se ve: al acercarse a un departamento, los colores comparan solo sus distritos. */
export type Capa = { indicador: Indicador; valores: Valores; cortes: number[]; maximo: number; zona: string }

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

export type DatosMapa = { indicadores: Indicador[]; de: (indicador: string) => Valores }
/** Todas las capas en una sola consulta: así el mapa, las viñetas y la ficha usan los mismos valores. */
export async function cargarDatos(): Promise<DatosMapa> {
  const [indicadores, todo] = await Promise.all([consultar<Indicador[]>('indicadores'), consultar<{ indicadores: string[]; valores: Record<string, (number | null)[]> }>('datos_mapa')])
  const columnas = new Map(todo.indicadores.map((c, n) => [c, new Map(Object.entries(todo.valores).flatMap(([t, v]) => (typeof v[n] === 'number' ? [[t, v[n]] as [string, number]] : [])))]))
  const vacia: Valores = new Map()
  return { indicadores, de: (c) => columnas.get(c) ?? vacia }
}

/** Un color por tema, de claro a oscuro. La claridad siempre baja: se distinguen también en blanco y negro o con daltonismo. */
export const PALETAS: Record<string, string[]> = {
  'Población': ['#ffe9a3', '#fdb95c', '#f57f3b', '#d6322a', '#7f0d26'],
  'Agua y saneamiento': ['#e2f3b0', '#8fd3b6', '#3fa9c4', '#2563ab', '#15307c'],
  'Vivienda y hogar': ['#fcdcdc', '#f7a6ba', '#e0559a', '#ad1a82', '#5f0a74'],
  'Educación': ['#dce8f5', '#a7bfe0', '#8c86c8', '#7a429f', '#521062'],
  'Trabajo y migración': ['#d9f0ea', '#8ed0c1', '#42a88b', '#1a7f61', '#084a34'],
  'Transporte': ['#fbe3c0', '#f2a184', '#d25d80', '#8f3f92', '#402a70'],
  'Producción': ['#f0f4ae', '#b3d879', '#62ad59', '#268547', '#0a4c2c'],
}
export const CASOS = ['#edf0fb', '#c9d2f3', '#97a6e4', '#6276cf', '#3a4dac']
export const SIN_DATO = '#cfccc8'
