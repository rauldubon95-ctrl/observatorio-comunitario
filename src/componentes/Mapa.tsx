import { geoMercator, geoPath } from 'd3-geo'
import { useEffect, useMemo, useState } from 'react'
import { feature, merge, mesh } from 'topojson-client'
import type { GeometryCollection, MultiPolygon, Polygon, Topology } from 'topojson-specification'
import { ruta, territorio } from '../lib/territorio.ts'

type Topo = Topology<{ distritos: GeometryCollection<{ c: string }>; otros: GeometryCollection }>
let guardado: Promise<Topo> | undefined
const cargar = () => (guardado ??= fetch('/geo/sv.json').then((r) => r.json()).catch((e) => { guardado = undefined; throw e }))

const TONOS = ['fill-anil-0', 'fill-anil-1', 'fill-anil-2', 'fill-anil-3', 'fill-anil-4']
const CORTES = [0, 1, 3, 10, 30]
const tono = (n: number) => TONOS[CORTES.findLastIndex((c) => n >= c)]!

/** Mapa propio: no pide imágenes a terceros, así nadie más sabe qué zona se está mirando. */
export function Mapa({ conteo, departamento, elegir }: { conteo: Map<string, number>; departamento: string; elegir: (c: string) => void }) {
  const [topo, setTopo] = useState<Topo>()
  useEffect(() => void cargar().then(setTopo, () => {}), [])
  const nivel = departamento ? 2 : 1

  const dibujo = useMemo(() => {
    if (!topo) return null
    const formas = topo.objects.distritos.geometries as (Polygon<{ c: string }> | MultiPolygon<{ c: string }>)[]
    const zonaDe = (c: string, n: number) => ruta(c)[n]!.codigo
    const grupos = new Map<string, typeof formas>()
    for (const g of formas) {
      if (departamento && zonaDe(g.properties!.c, 1) !== departamento) continue
      const zona = zonaDe(g.properties!.c, nivel)
      grupos.set(zona, [...(grupos.get(zona) ?? []), g])
    }
    const zonas = [...grupos].map(([codigo, g]) => ({ codigo, forma: merge(topo, g) }))
    const marco = { type: 'FeatureCollection' as const, features: zonas.map((z) => ({ type: 'Feature' as const, properties: {}, geometry: z.forma })) }
    const trazo = geoPath(geoMercator().fitExtent([[8, 8], [792, 452]], marco))
    return {
      zonas: zonas.map((z) => ({ codigo: z.codigo, d: trazo(z.forma) ?? '', centro: trazo.centroid(z.forma) })),
      fondo: trazo(feature(topo, topo.objects.distritos)) ?? '',
      distritos: departamento ? (trazo(mesh(topo, { type: 'GeometryCollection', geometries: formas.filter((g) => zonaDe(g.properties!.c, 1) === departamento) }, (x, y) => x !== y)) ?? '') : '',
    }
  }, [topo, departamento, nivel])

  if (!dibujo) return <div className="aspect-[800/460] w-full animate-pulse bg-anil-0" aria-hidden />
  return (
    <figure>
      <svg viewBox="0 0 800 460" className="w-full" role="group" aria-label={departamento ? `Mapa de ${territorio(departamento)?.nombre} por municipio` : 'Mapa de El Salvador por departamento'}>
        {departamento && <path d={dibujo.fondo} className="fill-white stroke-linea" strokeWidth={0.6} />}
        {dibujo.zonas.map((z) => {
          const n = conteo.get(z.codigo) ?? 0
          const nombre = `${territorio(z.codigo)?.nombre}: ${n} ${n === 1 ? 'publicación' : 'publicaciones'}`
          return departamento ? (
            <path key={z.codigo} d={z.d} className={`${tono(n)} stroke-white`} strokeWidth={1.5}><title>{nombre}</title></path>
          ) : (
            <path key={z.codigo} d={z.d} role="button" tabIndex={0} aria-label={`Ver ${nombre}`} onClick={() => elegir(z.codigo)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); elegir(z.codigo) } }}
              className={`${tono(n)} cursor-pointer stroke-white outline-none hover:stroke-maiz focus-visible:stroke-maiz focus-visible:stroke-4`} strokeWidth={1.5}><title>{nombre}</title></path>
          )
        })}
        {dibujo.distritos && <path d={dibujo.distritos} className="pointer-events-none fill-none stroke-white/60" strokeWidth={0.6} />}
        <g className="pointer-events-none select-none text-[25px] font-semibold sm:text-[15px]" textAnchor="middle" aria-hidden>
          {dibujo.zonas.map((z) => {
            const n = conteo.get(z.codigo) ?? 0
            if (!departamento && !n) return null
            const nombre = departamento ? territorio(z.codigo)!.nombre.replace(`${territorio(departamento)!.nombre} `, '') : ''
            return (
              <text key={z.codigo} x={z.centro[0]} y={z.centro[1]} className={n >= 10 ? 'fill-white' : 'fill-tinta'}>
                {nombre && <tspan x={z.centro[0]} dy="-0.2em">{nombre}</tspan>}
                <tspan x={z.centro[0]} dy={nombre ? '1.15em' : '0.35em'}>{n}</tspan>
              </text>
            )
          })}
        </g>
      </svg>
      <figcaption className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-suave">
        <span>Publicaciones por {departamento ? 'municipio' : 'departamento'}</span>
        <span className="flex flex-wrap items-center gap-x-3">
          {['0', '1 a 2', '3 a 9', '10 a 29', '30 o más'].map((t, i) => (
            <span key={t} className="flex items-center">
              <svg width="14" height="14" className="mr-1" aria-hidden><rect width="14" height="14" className={`${TONOS[i]} stroke-linea`} /></svg>{t}
            </span>
          ))}
        </span>
      </figcaption>
    </figure>
  )
}
