import { consultar } from './publico.ts'
import { territorio } from './territorio.ts'
import type { Indicador, Nivel } from './tipos.ts'
import { PAIS } from '../sitio.ts'

export type Valores = Map<string, number>
/** Los valores son de todo el país. Los cortes y el máximo, de lo que se ve: al acercarse a un departamento, los colores comparan solo sus distritos. */
export type Capa = { indicador: Indicador; nivel: Nivel; valores: Valores; cortes: number[]; maximo: number; zona: string }
/** Cómo se llama cada nivel de territorio. */
/** «Dato, unidad, periodo», sin repetir la unidad cuando el nombre ya la dice. */
export const rotulo = (i: Indicador) => [i.nombre, i.nombre.toLowerCase() === i.unidad ? '' : i.unidad, i.periodo].filter(Boolean).join(', ')
export const NIVELES: Record<Nivel, { uno: string; varios: string }> = { 1: { uno: 'departamento', varios: 'departamentos' }, 2: { uno: 'municipio', varios: 'municipios' }, 3: { uno: 'distrito', varios: 'distritos' } }

/** Cinco grupos con cantidades parecidas de territorios. Devuelve dónde empieza cada grupo, sin repetir. */
export function cortes(valores: Iterable<number>, grupos = 5): number[] {
  const v = [...valores].sort((a, b) => a - b)
  if (!v.length) return []
  return [...new Set(Array.from({ length: grupos }, (_, i) => v[Math.floor((i * v.length) / grupos)]!))]
}
export const grupo = (n: number, desde: number[]) => Math.max(0, desde.findLastIndex((c) => n >= c))

const formatos = new Map<number, Intl.NumberFormat>()
export function numero(n: number, decimales = 0): string {
  if (!formatos.has(decimales)) formatos.set(decimales, new Intl.NumberFormat(PAIS.idioma, { minimumFractionDigits: 0, maximumFractionDigits: decimales }))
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

export type DatosMapa = {
  indicadores: Indicador[]
  /** Los valores de un dato en un solo nivel: nunca se mezclan distritos con departamentos. */
  de: (indicador: string, nivel?: Nivel) => Valores
  /** El valor de un territorio, sea distrito, municipio o departamento. */
  en: (indicador: string, codigo: string) => number | undefined
}
export function armarDatos(indicadores: Indicador[], todo: { indicadores: string[]; valores: Record<string, (number | null)[]> }): DatosMapa {
  const columnas = new Map<string, Valores>()
  for (const [t, valores] of Object.entries(todo.valores)) {
    const nivel = territorio(t)?.nivel
    if (nivel) valores.forEach((v, n) => {
      if (typeof v !== 'number') return
      const k = `${todo.indicadores[n]} ${nivel}`
      if (!columnas.has(k)) columnas.set(k, new Map())
      columnas.get(k)!.set(t, v)
    })
  }
  const vacia: Valores = new Map(), de = (c: string, nivel: Nivel = 3) => columnas.get(`${c} ${nivel}`) ?? vacia
  return { indicadores, de, en: (c, t) => de(c, territorio(t)?.nivel as Nivel).get(t) }
}
/** Todas las capas en una sola consulta: así el mapa, las viñetas y las fichas usan los mismos valores. */
export const cargarDatos = async (): Promise<DatosMapa> =>
  armarDatos(...(await Promise.all([consultar<Indicador[]>('indicadores'), consultar<Parameters<typeof armarDatos>[1]>('datos_mapa')])))

/** Lo que hace falta para pintar un dato. Los cortes salen de lo que se ve: todo el país o un solo departamento. */
export function capaDe(datos: DatosMapa | undefined, codigo: string, escala: Nivel, departamento: string): Capa | undefined {
  const indicador = datos?.indicadores.find((i) => i.codigo === codigo), nivel = indicador && nivelDe(indicador, escala), valores = indicador && datos?.de(codigo, nivel)
  if (!indicador || !nivel || !valores?.size) return undefined
  const zona = nivel > 1 ? departamento : '', cerca = [...valores].filter(([t]) => zona && t.startsWith(`${zona}-`)).map(([, v]) => v), visibles = cerca.length > 1 ? cerca : [...valores.values()]
  return { indicador, nivel, valores, cortes: cortes(visibles), maximo: Math.max(...visibles), zona: cerca.length > 1 ? zona : '' }
}

/** El nivel en que se puede ver un dato: el pedido, si existe; si no, el más detallado que tenga. */
export const nivelDe = (i: Indicador, pedido: Nivel): Nivel => (i.niveles.includes(pedido) ? pedido : i.nivel)

/** Relación entre dos datos por el orden de los territorios (Spearman): de -1 a 1. No se deja llevar por un valor extremo. */
export function relacion(pares: [number, number][]): number {
  const orden = (v: number[]) => {
    const o = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]), r = new Array<number>(v.length)
    for (let i = 0; i < o.length;) { let j = i; while (j + 1 < o.length && o[j + 1]![0] === o[i]![0]) j++; for (let k = i; k <= j; k++) r[o[k]![1]] = (i + j) / 2; i = j + 1 }
    return r
  }
  const x = orden(pares.map((p) => p[0])), y = orden(pares.map((p) => p[1])), m = (pares.length - 1) / 2
  const suma = (f: (i: number) => number) => pares.reduce((n, _, i) => n + f(i), 0)
  return suma((i) => (x[i]! - m) * (y[i]! - m)) / Math.sqrt(suma((i) => (x[i]! - m) ** 2) * suma((i) => (y[i]! - m) ** 2))
}

/** Un color por tema, de claro a oscuro. La claridad siempre baja: se distinguen también en blanco y negro o con daltonismo. */
export const PALETAS: Record<string, string[]> = {
  'Población': ['#ffe9a3', '#fdb95c', '#f57f3b', '#d6322a', '#7f0d26'],
  'Agua y saneamiento': ['#e2f3b0', '#8fd3b6', '#3fa9c4', '#2563ab', '#15307c'],
  'Vivienda y hogar': ['#fcdcdc', '#f7a6ba', '#e0559a', '#ad1a82', '#5f0a74'],
  'Educación': ['#dce8f5', '#a7bfe0', '#8c86c8', '#7a429f', '#521062'],
  'Trabajo y migración': ['#d9f0ea', '#8ed0c1', '#42a88b', '#1a7f61', '#084a34'],
  'Salud': ['#ffe3d6', '#fbb4a0', '#ee7a72', '#c93a5b', '#7a1450'],
  'Ingresos y pobreza': ['#f3ecd2', '#dcc58a', '#bb9444', '#8a6420', '#4f3510'],
  'Riesgo y ambiente': ['#fde7c7', '#f9b57a', '#e8743b', '#b5391f', '#611a14'],
  'Transporte': ['#fbe3c0', '#f2a184', '#d25d80', '#8f3f92', '#402a70'],
  'Producción': ['#f0f4ae', '#b3d879', '#62ad59', '#268547', '#0a4c2c'],
}
export const CASOS = ['#edf0fb', '#c9d2f3', '#97a6e4', '#6276cf', '#3a4dac']
export const SIN_DATO = '#cfccc8'
