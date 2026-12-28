import type { GeoPermissibleObjects } from 'd3-geo'
import type { Ambiental } from './tipos.ts'

/** Lo que pinta el mapa por debajo, y las capas que se le ponen encima. Todas son archivos propios del sitio. */
export type Fondo = 'nada' | 'plano' | 'terreno' | 'imagen' | 'suelo'
export type Encima = 'bosque' | 'rutas' | 'calles'
/** Cuánto tapa el color del dato a lo que tiene debajo. */
export type Fuerza = 'fuerte' | 'suave' | 'nada'
export type Muestra = { color: string; texto: string; /** Las noticias llevan cuadro; los casos ambientales, círculo. */ forma?: 'cuadro' }
export const FONDOS: Record<Fondo, string> = { plano: 'Calles (OpenStreetMap)', terreno: 'Terreno', imagen: 'Satélite', suelo: 'Tipo de suelo', nada: 'Sin fondo' }
/** Lo elegido en el menú, comparado con la lista: nada de lo que se escriba en la página llega a la dirección de una imagen. */
export const fondoDe = (v: string): Fondo => (Object.keys(FONDOS) as Fondo[]).find((f) => f === v) ?? 'nada'
export const LEYENDAS: Record<'suelo' | 'plano' | Encima, Muestra[]> = {
  plano: [{ color: '#d9cdc2', texto: 'Casa o edificio' }, { color: '#e2dcd6', texto: 'Zona poblada' }, { color: '#d2e2c2', texto: 'Árboles' }, { color: '#f5f0e1', texto: 'Cultivos' }, { color: '#aed3ea', texto: 'Agua' }],
  calles: [{ color: '#ffc83d', texto: 'Carretera principal' }, { color: '#fff1b8', texto: 'Secundaria' }, { color: '#ffffff', texto: 'Calle o camino' }],
  suelo: [['#2f6b3a', 'Árboles'], ['#0f5a56', 'Manglar'], ['#9aa65a', 'Arbustos'], ['#d3dc9b', 'Pasto'], ['#e8c468', 'Cultivos'], ['#b5483a', 'Construido'], ['#cfc8bd', 'Suelo desnudo'], ['#56b0a6', 'Humedal'], ['#3f86c4', 'Agua']].map(([color, texto]) => ({ color: color!, texto: texto! })),
  bosque: [{ color: '#f2b544', texto: 'Árboles perdidos de 2001 a 2010' }, { color: '#e0662f', texto: 'De 2011 a 2020' }, { color: '#a3123a', texto: 'De 2021 a 2025' }],
  rutas: [{ color: '#ffd97a', texto: 'Pasa 1 ruta' }, { color: '#fda63f', texto: '2 a 4' }, { color: '#ee6636', texto: '5 a 9' }, { color: '#c12a55', texto: '10 a 24' }, { color: '#6b1070', texto: '25 o más' }],
}
/** Lo que explica los colores del fondo. El terreno y la imagen se entienden solos o lo dicen en su crédito. */
export const leyendaDe = (f: Fondo): Muestra[] => (f === 'suelo' || f === 'plano' ? LEYENDAS[f] : [])
export const CREDITOS: Record<Exclude<Fondo, 'nada'> | Encima, { texto: string; enlace: string }> = {
  plano: { texto: 'Plano: calles, casas, ríos y lugares públicos de © colaboradores de OpenStreetMap, diciembre de 2026 (ODbL). Árboles y cultivos: ESA WorldCover 2021. Faltan casas: la comunidad ha dibujado unas 620 mil en todo el país.', enlace: 'https://www.openstreetmap.org/copyright' },
  terreno: { texto: 'Terreno: relieve de Copernicus GLO-30 (© DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH 2014-2018, cedido por la Unión Europea y la ESA), tipo de suelo de ESA WorldCover 2021, y ríos de © colaboradores de OpenStreetMap. Verde: árboles. Crema: cultivos. Gris: zona construida.', enlace: 'https://registry.opendata.aws/copernicus-dem/' },
  calles: { texto: 'Calles, caminos y nombres de lugares: © colaboradores de OpenStreetMap, diciembre de 2026 (ODbL). Los dibuja y escribe la comunidad: pueden faltar caminos, cantones y caseríos.', enlace: 'https://www.openstreetmap.org/copyright' },
  imagen: { texto: 'Imagen: datos Copernicus Sentinel-2 modificados, de diciembre de 2025 a marzo de 2026, a 19 metros por punto. Es época seca: el paisaje se ve menos verde que en invierno.', enlace: 'https://registry.opendata.aws/sentinel-2-l2a-cogs/' },
  suelo: { texto: 'Tipo de suelo: © ESA WorldCover 2021, con datos Copernicus Sentinel modificados, CC BY 4.0. Lo clasifica un programa y puede equivocarse. «Árboles» incluye cafetales con sombra y frutales.', enlace: 'https://esa-worldcover.org/en' },
  bosque: { texto: 'Árboles perdidos: Hansen/UMD/Google/USGS/NASA, versión 1.13, CC BY 4.0. No dice la causa ni resta lo que volvió a crecer.', enlace: 'https://storage.googleapis.com/earthenginepartners-hansen/GFC-2025-v1.13/download.html' },
  rutas: { texto: 'Recorridos: Viceministerio de Transporte, capa de septiembre de 2026 con 1,198 rutas. El color cuenta rutas distintas por calle. No indica cada cuánto pasan.', enlace: 'https://services9.arcgis.com/4ZwMO9wShTnUDuWy/arcgis/rest/services/Transporte_Colectivo_SV/FeatureServer' },
}

/** Lo que hay que saber cuando el mapa ya está a la altura de las calles. «hasta 140 metros» sale de comparar public/geo/sv.json con los límites del censo cada 60 metros: así queda el 99 % del trazo. */
export const DE_CERCA = {
  limites: 'De cerca, los límites entre distritos son aproximados: el dibujo puede apartarse hasta 140 metros del trazo del censo, y más en algunos puntos.',
  sinLugar: 'Lo que solo se sabe por distrito, cantón o colonia no se marca a esta distancia, porque parecería señalar una casa.',
  imagen: 'La imagen de satélite no tiene más detalle que este: se ve borrosa. Las calles sí son nítidas.',
}
export const avisosDe = (b: { aviso: boolean; aPie: boolean; fondo: Fondo }, hayPorDistrito: boolean) => [...(b.aviso ? [DE_CERCA.limites, ...(b.fondo === 'imagen' ? [DE_CERCA.imagen] : [])] : []), ...(b.aPie && hayPorDistrito ? [DE_CERCA.sinLugar] : [])]

export type Contorno = { features: { properties: { t: 'ramsar' | 'anp'; n: string; id?: number; fecha?: string; ha?: number; que?: string; amenaza?: string; d?: string[] }; geometry: GeoPermissibleObjects }[] }

/** Para cada capa y acercamiento, qué cuadros existen: así no se piden los que no hay. */
export type Indice = Record<string, Record<string, Record<string, [number, number][]>>>
export type Cuadro = { archivo: string; x: number; y: number; lado: number }
const DETALLE: Record<string, number> = { suelo: 11, calles: 13, vias: 13, casas: 14 }
/** Los cuadros que caen dentro de lo que se ve. «mundo» es el ancho del planeta en la escala del mapa. */
export function cuadros(indice: Indice, capa: string, mundo: number, acercado: number, vista: [number, number, number, number], tesela: (z: number, x: number, y: number) => [number, number, number], nitidez = 1.25): Cuadro[] {
  // Las calles y las casas de cerca son trazos, no imágenes: existen en un solo nivel y sirven para todos.
  const trazos = capa === 'vias' || capa === 'casas', z = Math.min(DETALLE[capa] ?? 12, trazos ? Infinity : Math.max(8, Math.round(Math.log2((mundo * acercado * nitidez) / 512)))), [vx, vy, vw, vh] = vista
  return Object.entries(indice[capa]?.[z] ?? {}).flatMap(([y, tramos]) => tramos.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, n) => {
    const [px, py, lado] = tesela(z, a + n, Number(y))
    return { archivo: `/teselas/${capa}/${z}/${a + n}/${y}.${trazos ? 'json' : 'webp'}`, x: px, y: py, lado }
  }))).filter((c) => c.x < vx + vw && c.x + c.lado > vx && c.y < vy + vh && c.y + c.lado > vy)
}

/** Si existe ese cuadro. */
export const hayCuadro = (indice: Indice, capa: string, z: number, x: number, y: number) => !!indice[capa]?.[z]?.[y]?.some(([a, b]) => x >= a && x <= b)
/** Nombre, longitud, latitud y clase: 1 ciudad, 2 cabecera, 3 cantón, 4 caserío, 5 colonia, «v» volcán, «c» cerro, «a» laguna. */
export type Lugar = [string, number, number, 1 | 2 | 3 | 4 | 5 | 'v' | 'c' | 'a']
type Trazo = { desde: number; tamano: number; clase: string; orden: number }
/** Desde qué acercamiento se escribe cada clase de lugar, y cómo. */
export const LETREROS: Record<string, Trazo> = {
  1: { desde: 8.7, tamano: 15, clase: 'fill-tinta font-bold', orden: 1 }, 2: { desde: 9.2, tamano: 13, clase: 'fill-tinta font-bold', orden: 2 }, v: { desde: 9.3, tamano: 12, clase: 'fill-cerro font-bold italic', orden: 2.5 }, a: { desde: 9.6, tamano: 11.5, clase: 'fill-laguna font-bold italic', orden: 2.6 },
  3: { desde: 10.1, tamano: 11.5, clase: 'fill-tinta font-semibold', orden: 3 }, 4: { desde: 10.7, tamano: 11, clase: 'fill-tinta font-medium', orden: 4 }, c: { desde: 11.3, tamano: 10.5, clase: 'fill-cerro font-medium italic', orden: 4.5 }, 5: { desde: 12, tamano: 10.5, clase: 'fill-suave font-medium', orden: 5 },
}
export type Letrero = { nombre: string; x: number; y: number; clase: Lugar[3] }
/** Escribe primero lo más importante y omite lo que se encimaría. «unidad» son los puntos del mapa que ocupa un píxel de la pantalla; «ocupado», las cajas que ya tienen algo. */
export function acomodar(lugares: Letrero[], z: number, vista: [number, number, number, number], unidad: number, ocupado: [number, number, number, number][] = [], tope = 70): Letrero[] {
  const [vx, vy, vw, vh] = vista, cajas = [...ocupado], quedan: Letrero[] = []
  for (const l of lugares) {
    const t = LETREROS[l.clase]!
    if (z < t.desde || l.x < vx || l.y < vy || l.y > vy + vh) continue
    const alto = t.tamano * 1.25 * unidad, ancho = (l.nombre.length * t.tamano * 0.54 + 8) * unidad, caja: [number, number, number, number] = [l.x - 4 * unidad, l.y - alto / 2, l.x + ancho, l.y + alto / 2]
    if (caja[2] > vx + vw || cajas.some((c) => c[0] < caja[2] && c[2] > caja[0] && c[1] < caja[3] && c[3] > caja[1])) continue
    cajas.push(caja); quedan.push(l)
    if (quedan.length >= tope) break
  }
  return quedan
}

/** Un lugar sobre el mapa. Sin coordenadas se dibuja en el centro de su distrito, con otra forma. */
export type Punto = { codigo: string; nombre: string; lon: number | null; lat: number | null; territorio: string; color: string; forma?: 'cuadro'; /** Es el centro de un cantón o colonia, no un sitio exacto: de muy cerca no se marca. */ zona?: boolean }

export const TIPOS: Record<Ambiental['tipo'], { nombre: string; color: string }> = {
  vertidos: { nombre: 'Contaminación del agua', color: '#1f6fb5' }, agua: { nombre: 'Acceso al agua', color: '#1f6fb5' },
  bosque: { nombre: 'Bosque y áreas protegidas', color: '#2e8b4a' },
  mineria: { nombre: 'Minería y canteras', color: '#c0392b' }, energia: { nombre: 'Presas y energía', color: '#c0392b' }, obras: { nombre: 'Urbanización y obras', color: '#c0392b' },
  agro: { nombre: 'Caña, granjas y agroquímicos', color: '#e39a12' }, desechos: { nombre: 'Basura y desechos industriales', color: '#e39a12' },
}
/** Temas de las noticias, en cuatro grupos: más colores no se distinguen, sobre todo si la persona es daltónica. */
export const TEMAS_NOTICIA: (Muestra & { categorias: string[] })[] = [
  { color: '#2a78d6', texto: 'Agua', forma: 'cuadro', categorias: ['agua'] }, { color: '#d6336c', texto: 'Escuelas, salud y espacios públicos', forma: 'cuadro', categorias: ['educacion', 'salud', 'espacios'] },
  { color: '#e39a12', texto: 'Calles y electricidad', forma: 'cuadro', categorias: ['caminos', 'energia'] }, { color: '#8a3b12', texto: 'Riesgos y basura', forma: 'cuadro', categorias: ['riesgos', 'desechos'] },
]
export const colorDeTema = (categoria: string) => TEMAS_NOTICIA.find((t) => t.categorias.includes(categoria))?.color ?? '#151c40'
export const FAMILIAS: Muestra[] = [{ color: '#1f6fb5', texto: 'Agua' }, { color: '#2e8b4a', texto: 'Bosque' }, { color: '#c0392b', texto: 'Minería, presas y obras' }, { color: '#e39a12', texto: 'Agroindustria y desechos' }]
export const ESTADOS: Record<Ambiental['estado'], string> = { abierto: 'Sin resolver', detenido: 'Proyecto detenido', resuelto: 'Resuelto' }
