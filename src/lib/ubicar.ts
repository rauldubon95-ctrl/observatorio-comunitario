// Busca en qué punto del mapa queda el lugar que nombra una noticia. Propone; quien carga la noticia decide.
import { geoContains, type GeoPermissibleObjects } from 'd3-geo'
import { merge } from 'topojson-client'
import type { MultiPolygon, Polygon } from 'topojson-specification'
import { cargar, cargarTopo } from './dibujo.ts'
import { escuelasDe } from './escuelas.ts'
import type { Lugar } from './fondos.ts'
import { ruta } from './territorio.ts'

export type Sitio = { nombre: string; que: string; lon: number; lat: number }
const CLASES: Record<string, string> = { 1: 'Ciudad', 2: 'Cabecera', 3: 'Cantón', 4: 'Caserío', 5: 'Colonia' }
const SOBRA = /\b(cant[oó]n|cantones|caser[ií]os?|colonias?|comunidad(es)?|lotificaci[oó]n(es)?|barrios?|urbanizaci[oó]n(es)?|residencial|parcelaci[oó]n(es)?|centro escolar|complejo educativo|escuela( de educaci[oó]n parvularia)?)\b/gi
/** Sin tildes, mayúsculas ni la palabra que dice qué es: «Cantón El Pinalón» y «el pinalon» son lo mismo. */
export const limpio = (t: string) => t.replace(SOBRA, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ]+/g, ' ').trim()

/** Los sitios cuyo nombre coincide con alguno de los que nombra la nota. Va primero lo más preciso, que es lo que se nombra antes. */
export function coinciden(texto: string, sitios: Sitio[]): Sitio[] {
  const nombres = texto.split(/[,;]| y /).map(limpio).filter((n) => n.length > 3)
  return sitios.flatMap((s) => {
    const partes = s.nombre.split(',').map(limpio), n = nombres.findIndex((x) => partes.some((p) => p === x || ` ${p} `.includes(` ${x} `)))
    // Una escuela que nombra el caserío y el cantón de la nota vale más que otra del mismo cantón.
    return n < 0 ? [] : [{ s, orden: n * 10 - nombres.filter((x) => partes.includes(x)).length }]
  }).sort((a, b) => a.orden - b.orden).slice(0, 8).map(({ s }) => s)
}

/** Cantones, caseríos y colonias de OpenStreetMap, y escuelas públicas, que están dentro del territorio elegido. */
export async function sitiosDe(territorio: string): Promise<Sitio[]> {
  const [topo, lugares, escuelas] = await Promise.all([cargarTopo(), cargar<Lugar[]>('/geo/lugares.json'), escuelasDe(territorio)])
  const formas = (topo.objects.distritos.geometries as (Polygon<{ c: string }> | MultiPolygon<{ c: string }>)[]).filter((g) => ruta(g.properties!.c).some((t) => t.codigo === territorio))
  const zona = merge(topo, formas) as GeoPermissibleObjects
  return [...escuelas.map((e) => ({ nombre: e.nombre, que: 'Escuela', lon: e.lon, lat: e.lat })),
    ...lugares.filter(([, lon, lat, clase]) => CLASES[clase] && geoContains(zona, [lon, lat])).map(([nombre, lon, lat, clase]) => ({ nombre, que: CLASES[clase]!, lon, lat }))]
}
