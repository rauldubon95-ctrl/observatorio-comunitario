import type { GeoPermissibleObjects } from 'd3-geo'
import type { Ambiental } from './tipos.ts'

/** Lo que pinta el mapa por debajo, y las capas que se le ponen encima. Todas son archivos propios del sitio. */
export type Fondo = 'datos' | 'imagen' | 'suelo' | 'claro'
export type Encima = 'bosque' | 'rutas'
export type Muestra = { color: string; texto: string }
export const FONDOS: Record<Fondo, string> = { datos: 'Datos por territorio', imagen: 'Imagen de satélite', suelo: 'Tipo de suelo', claro: 'Sin fondo' }
/** Lo elegido en el menú, comparado con la lista: nada de lo que se escriba en la página llega a la dirección de una imagen. */
export const fondoDe = (v: string): Fondo => (Object.keys(FONDOS) as Fondo[]).find((f) => f === v) ?? 'datos'
export const LEYENDAS: Record<'suelo' | Encima, Muestra[]> = {
  suelo: [['#2f6b3a', 'Árboles'], ['#0f5a56', 'Manglar'], ['#9aa65a', 'Arbustos'], ['#d3dc9b', 'Pasto'], ['#e8c468', 'Cultivos'], ['#b5483a', 'Construido'], ['#cfc8bd', 'Suelo desnudo'], ['#56b0a6', 'Humedal'], ['#3f86c4', 'Agua']].map(([color, texto]) => ({ color: color!, texto: texto! })),
  bosque: [{ color: '#f2b544', texto: 'Árboles perdidos de 2001 a 2010' }, { color: '#e0662f', texto: 'De 2011 a 2020' }, { color: '#a3123a', texto: 'De 2021 a 2025' }],
  rutas: [{ color: '#ffd97a', texto: 'Pasa 1 ruta' }, { color: '#fda63f', texto: '2 a 4' }, { color: '#ee6636', texto: '5 a 9' }, { color: '#c12a55', texto: '10 a 24' }, { color: '#6b1070', texto: '25 o más' }],
}
export const CREDITOS: Record<Exclude<Fondo, 'datos' | 'claro'> | Encima, { texto: string; enlace: string }> = {
  imagen: { texto: 'Imagen: datos Copernicus Sentinel-2 modificados, de diciembre de 2025 a marzo de 2026, a 19 metros por punto. Es época seca: el paisaje se ve menos verde que en invierno.', enlace: 'https://registry.opendata.aws/sentinel-2-l2a-cogs/' },
  suelo: { texto: 'Tipo de suelo: © ESA WorldCover 2021, con datos Copernicus Sentinel modificados, CC BY 4.0. Lo clasifica un programa y puede equivocarse. «Árboles» incluye cafetales con sombra y frutales.', enlace: 'https://esa-worldcover.org/en' },
  bosque: { texto: 'Árboles perdidos: Hansen/UMD/Google/USGS/NASA, versión 1.13, CC BY 4.0. No dice la causa ni resta lo que volvió a crecer.', enlace: 'https://storage.googleapis.com/earthenginepartners-hansen/GFC-2025-v1.13/download.html' },
  rutas: { texto: 'Recorridos: Viceministerio de Transporte, capa de septiembre de 2026 con 1,198 rutas. El color cuenta rutas distintas por calle. No indica cada cuánto pasan.', enlace: 'https://services9.arcgis.com/4ZwMO9wShTnUDuWy/arcgis/rest/services/Transporte_Colectivo_SV/FeatureServer' },
}

export type Contorno = { features: { properties: { t: 'ramsar' | 'anp'; n: string; id?: number; fecha?: string; ha?: number; que?: string; amenaza?: string; d?: string[] }; geometry: GeoPermissibleObjects }[] }

/** Para cada capa y acercamiento, qué cuadros existen: así no se piden los que no hay. */
export type Indice = Record<string, Record<string, Record<string, [number, number][]>>>
export type Cuadro = { archivo: string; x: number; y: number; lado: number }
const DETALLE: Record<string, number> = { suelo: 11 }
/** Los cuadros que caen dentro de lo que se ve. «mundo» es el ancho del planeta en la escala del mapa. */
export function cuadros(indice: Indice, capa: string, mundo: number, acercado: number, vista: [number, number, number, number], tesela: (z: number, x: number, y: number) => [number, number, number]): Cuadro[] {
  const z = Math.min(DETALLE[capa] ?? 12, Math.max(8, Math.round(Math.log2((mundo * acercado * 1.25) / 512)))), [vx, vy, vw, vh] = vista
  return Object.entries(indice[capa]?.[z] ?? {}).flatMap(([y, tramos]) => tramos.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, n) => {
    const [px, py, lado] = tesela(z, a + n, Number(y))
    return { archivo: `/teselas/${capa}/${z}/${a + n}/${y}.webp`, x: px, y: py, lado }
  }))).filter((c) => c.x < vx + vw && c.x + c.lado > vx && c.y < vy + vh && c.y + c.lado > vy)
}

/** Un lugar sobre el mapa. Sin coordenadas se dibuja en el centro de su distrito, con otra forma. */
export type Punto = { codigo: string; nombre: string; lon: number | null; lat: number | null; territorio: string; color: string }

export const TIPOS: Record<Ambiental['tipo'], { nombre: string; color: string }> = {
  vertidos: { nombre: 'Contaminación del agua', color: '#1f6fb5' }, agua: { nombre: 'Acceso al agua', color: '#1f6fb5' },
  bosque: { nombre: 'Bosque y áreas protegidas', color: '#2e8b4a' },
  mineria: { nombre: 'Minería y canteras', color: '#c0392b' }, energia: { nombre: 'Presas y energía', color: '#c0392b' }, obras: { nombre: 'Urbanización y obras', color: '#c0392b' },
  agro: { nombre: 'Caña, granjas y agroquímicos', color: '#e39a12' }, desechos: { nombre: 'Basura y desechos industriales', color: '#e39a12' },
}
export const FAMILIAS: Muestra[] = [{ color: '#1f6fb5', texto: 'Agua' }, { color: '#2e8b4a', texto: 'Bosque' }, { color: '#c0392b', texto: 'Minería, presas y obras' }, { color: '#e39a12', texto: 'Agroindustria y desechos' }]
export const ESTADOS: Record<Ambiental['estado'], string> = { abierto: 'Sin resolver', detenido: 'Proyecto detenido', resuelto: 'Resuelto' }
