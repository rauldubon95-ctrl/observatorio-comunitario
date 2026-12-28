import { geoContains, geoMercator, geoPath, type GeoPermissibleObjects } from 'd3-geo'
import { useEffect, useState } from 'react'
import { feature, merge, mesh } from 'topojson-client'
import type { GeometryCollection, MultiPolygon, Polygon, Topology } from 'topojson-specification'
import type { Contorno } from './fondos.ts'
import { ruta } from './territorio.ts'
import type { Nivel } from './tipos.ts'

export type Topo = Topology<{ distritos: GeometryCollection<{ c: string }>}>
export type Agua = { features: { properties: { n: string; t: 'rio' | 'lago' }; geometry: GeoPermissibleObjects }[] }
/** Esquina de arriba a la izquierda y de abajo a la derecha, en puntos del mapa. */
export type Caja = [[number, number], [number, number]]
export type Zona = { codigo: string; d: string; centro: [number, number]; ancho: number }
export const ANCHO = 800, ALTO = 460

const recordados = new Map<string, Promise<unknown>>()
/** Qué cuadros existen. Se pregunta siempre si cambió: con uno guardado de la semana pasada, una capa nueva saldría en blanco. */
export const INDICE = '/teselas/indice.json'
/** Archivos propios del sitio. Se piden una sola vez. */
export function cargar<T>(archivo: string): Promise<T> {
  if (!recordados.has(archivo)) recordados.set(archivo, fetch(archivo, { cache: archivo === INDICE ? 'no-cache' : 'default' }).then((r) => { if (!r.ok) throw new Error('No se pudo cargar el mapa. Recargue la página.'); return r.json() }).catch((e) => { recordados.delete(archivo); throw e }))
  return recordados.get(archivo) as Promise<T>
}
export const cargarTopo = () => cargar<Topo>('/geo/territorio.json')
export function useArchivo<T>(archivo: string | null): T | undefined {
  const [x, setX] = useState<{ archivo: string; datos: T }>()
  useEffect(() => {
    let vigente = true
    if (archivo) void cargar<T>(archivo).then((datos) => { if (vigente) setX({ archivo, datos }) }, () => {})
    return () => { vigente = false }
  }, [archivo])
  return x && x.archivo === archivo ? x.datos : undefined
}
/** Los contornos de los sitios Ramsar y de las áreas protegidas. */
export const useContornos = (pedir: boolean) => useArchivo<Contorno>(pedir ? '/geo/ambiente.json' : null)

/** Un punto que sí cae dentro: el medio del tramo más ancho de la parte más grande. Para lugares partidos o en forma de herradura. */
export function adentro(partes: [number, number][][][]): [number, number] | undefined {
  const area = (r: [number, number][]) => Math.abs(r.reduce((s, [x, y], n) => { const [a, b] = r[(n + 1) % r.length]!; return s + x * b - a * y }, 0))
  const anillos = [...partes].sort((a, b) => area(b[0]!) - area(a[0]!))[0]
  if (!anillos) return undefined
  const ys = anillos[0]!.map((p) => p[1]), arriba = Math.min(...ys), alto = Math.max(...ys) - arriba
  let mejor = 0, punto: [number, number] | undefined
  for (let n = 1; n < 12; n++) {
    const y = arriba + (alto * n) / 12, cortes = anillos.flatMap((r) => r.flatMap(([x, b], i) => { const [c, d] = r[(i + 1) % r.length]!; return b > y !== d > y ? [x + ((y - b) / (d - b)) * (c - x)] : [] })).sort((a, b) => a - b)
    for (let i = 0; i + 1 < cortes.length; i += 2) { const largo = cortes[i + 1]! - cortes[i]!; if (largo > mejor) { mejor = largo; punto = [(cortes[i]! + cortes[i + 1]!) / 2, y] } }
  }
  return punto
}

/** Prepara el país, o un departamento, para dibujarlo en un cuadro de ANCHO por ALTO. */
export function plano(topo: Topo, departamento: string, margen = 8, ancho = ANCHO, alto = ALTO) {
  type Forma = Polygon<{ c: string }> | MultiPolygon<{ c: string }>
  const formas = topo.objects.distritos.geometries as Forma[]
  const zonaDe = (c: string, n: number) => ruta(c)[n]!.codigo
  const visibles = formas.filter((g) => !departamento || zonaDe(g.properties!.c, 1) === departamento)
  const todo = { type: 'GeometryCollection' as const, geometries: visibles }
  const proyeccion = geoMercator().fitExtent([[margen, margen], [ancho - margen, alto - margen]], feature(topo, todo))
  const trazo = geoPath(proyeccion)
  const centroDe = (forma: GeoPermissibleObjects): [number, number] => {
    const c = trazo.centroid(forma), g = ('geometry' in forma ? forma.geometry : forma) as { type: string; coordinates: [number, number][][] | [number, number][][][] }
    if (geoContains(forma, proyeccion.invert!(c)!)) return c
    return adentro((g.type === 'Polygon' ? [g.coordinates as [number, number][][]] : (g.coordinates as [number, number][][][])).map((p) => p.map((r) => r.map((q) => proyeccion(q)!)))) ?? c
  }
  const zonas = (nivel: Nivel): Zona[] => {
    const m = new Map<string, Forma[]>()
    for (const g of visibles) { const z = zonaDe(g.properties!.c, nivel); m.set(z, [...(m.get(z) ?? []), g]) }
    return [...m].map(([codigo, g]) => {
      const forma = (nivel === 3 ? feature(topo, g[0]!) : merge(topo, g)) as GeoPermissibleObjects, [[a], [b]] = trazo.bounds(forma)
      return { codigo, d: trazo(forma) ?? '', centro: centroDe(forma), ancho: b - a }
    })
  }
  /** Dónde cae un departamento, municipio o distrito, y su contorno. No existe si está fuera de lo que se dibuja. */
  const silueta = (codigo: string): { d: string; caja: Caja } | null => {
    const g = visibles.filter((x) => ruta(x.properties!.c).some((t) => t.codigo === codigo)), forma = g.length ? merge(topo, g) : null
    return forma && { d: trazo(forma) ?? '', caja: trazo.bounds(forma) }
  }
  const linea = (nivel: Nivel) => trazo(mesh(topo, todo, (x, y) => x === y || zonaDe((x as Forma).properties!.c, nivel) !== zonaDe((y as Forma).properties!.c, nivel))) ?? ''
  // Los cuadros de satélite usan la misma proyección: basta con saber dónde cae su esquina.
  const mundo = 2 * Math.PI * proyeccion.scale()
  const tesela = (z: number, x: number, y: number): [number, number, number] => {
    const n = 2 ** z, [a, b] = proyeccion([(x / n) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI])!
    return [a, b, mundo / n]
  }
  return { mundo, tesela, trazo, zonas, silueta, linea, punto: (lon: number, lat: number) => proyeccion([lon, lat])!, /** Al revés: qué longitud y latitud hay en un punto del mapa. */ coordenada: (x: number, y: number) => proyeccion.invert!([x, y])!, fondo: departamento ? (trazo(feature(topo, topo.objects.distritos)) ?? '') : '' }
}
