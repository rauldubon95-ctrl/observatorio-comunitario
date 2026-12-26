import { geoMercator, geoPath, type GeoPermissibleObjects } from 'd3-geo'
import { useEffect, useMemo, useState } from 'react'
import { feature, merge, mesh } from 'topojson-client'
import type { GeometryCollection, MultiPolygon, Polygon, Topology } from 'topojson-specification'
import { conUnidad, grupo, rangos, type Capa } from '../lib/capas.ts'
import { ruta, territorio } from '../lib/territorio.ts'

type Topo = Topology<{ distritos: GeometryCollection<{ c: string }>; otros: GeometryCollection }>
type Agua = { features: { properties: { n: string; t: 'rio' | 'lago' }; geometry: GeoPermissibleObjects }[] }
const recordados = new Map<string, Promise<unknown>>()
function cargar<T>(archivo: string): Promise<T> {
  if (!recordados.has(archivo)) recordados.set(archivo, fetch(archivo).then((r) => r.json()).catch((e) => { recordados.delete(archivo); throw e }))
  return recordados.get(archivo) as Promise<T>
}

const TONOS = ['fill-anil-0', 'fill-anil-1', 'fill-anil-2', 'fill-anil-3', 'fill-anil-4']
const CORTES = [0, 1, 3, 10, 30]
const RANGOS = ['0', '1 a 2', '3 a 9', '10 a 29', '30 o más']
const SIN_DATO = 'fill-stone-300'
const tono = (n: number) => TONOS[CORTES.findLastIndex((c) => n >= c)]!
const radio = (n: number) => 5.5 * Math.sqrt(n)
const cuantos = (n: number) => `${n} ${n === 1 ? 'publicación' : 'publicaciones'}`

type Datos = { conteo: Map<string, number>; departamento: string; elegir: (c: string) => void; capa?: Capa; agua?: boolean }

/** Mapa propio: no pide imágenes a terceros, así nadie más sabe qué zona se está mirando. */
export function Mapa({ conteo, departamento, elegir, capa, agua }: Datos) {
  const [topo, setTopo] = useState<Topo>()
  const [aguas, setAguas] = useState<Agua>()
  useEffect(() => void cargar<Topo>('/geo/sv.json').then(setTopo, () => {}), [])
  useEffect(() => { if (agua) void cargar<Agua>('/geo/agua.json').then(setAguas, () => {}) }, [agua])
  // Sin capa se colorean los casos: departamentos, y municipios al acercarse. Con capa, el territorio que trae el dato.
  const nivel = capa ? capa.indicador.nivel : departamento ? 2 : 1

  const dibujo = useMemo(() => {
    if (!topo) return null
    const formas = topo.objects.distritos.geometries as (Polygon<{ c: string }> | MultiPolygon<{ c: string }>)[]
    const zonaDe = (c: string, n: number) => ruta(c)[n]!.codigo
    const visibles = formas.filter((g) => !departamento || zonaDe(g.properties!.c, 1) === departamento)
    const juntar = (n: number) => {
      const m = new Map<string, typeof formas>()
      for (const g of visibles) { const z = zonaDe(g.properties!.c, n); m.set(z, [...(m.get(z) ?? []), g]) }
      return [...m].map(([codigo, g]) => ({ codigo, forma: merge(topo, g) }))
    }
    const zonas = juntar(nivel)
    const marco = { type: 'FeatureCollection' as const, features: zonas.map((z) => ({ type: 'Feature' as const, properties: {}, geometry: z.forma })) }
    const trazo = geoPath(geoMercator().fitExtent([[8, 8], [792, 452]], marco))
    const dibujar = (z: ReturnType<typeof juntar>) => z.map((x) => ({ codigo: x.codigo, d: trazo(x.forma) ?? '', centro: trazo.centroid(x.forma) }))
    return {
      trazo,
      zonas: dibujar(zonas),
      botones: departamento ? [] : dibujar(nivel === 1 ? zonas : juntar(1)),
      fondo: trazo(feature(topo, topo.objects.distritos)) ?? '',
      distritos: departamento && nivel < 3 ? (trazo(mesh(topo, { type: 'GeometryCollection', geometries: visibles }, (x, y) => x !== y)) ?? '') : '',
      // Un punto en el centro del distrito, solo cuando hay casos con ese detalle. Nunca es el lugar exacto.
      puntos: visibles.filter((g) => conteo.has(g.properties!.c)).map((g) => ({ codigo: g.properties!.c, n: conteo.get(g.properties!.c)!, centro: trazo.centroid(feature(topo, g)) })),
    }
  }, [topo, departamento, nivel, conteo])

  if (!dibujo) return <div className="aspect-[800/460] w-full animate-pulse bg-anil-0" aria-hidden />
  const i = capa?.indicador
  const color = (codigo: string) => {
    if (!capa) return tono(conteo.get(codigo) ?? 0)
    const v = capa.valores.get(codigo)
    return v === undefined ? SIN_DATO : TONOS[grupo(v, capa.cortes) + (TONOS.length - capa.cortes.length)]!
  }
  const rotulo = (codigo: string) => {
    const nombre = territorio(codigo)?.nombre, n = conteo.get(codigo) ?? 0
    if (!capa || !i) return `${nombre}: ${cuantos(n)}`
    const v = capa.valores.get(codigo)
    return `${nombre}: ${v === undefined ? 'sin dato' : conUnidad(v, i)}${n ? `. ${cuantos(n)}` : ''}`
  }
  const conPuntos = new Set(dibujo.puntos.flatMap((p) => ruta(p.codigo).map((t) => t.codigo)))
  const leyenda = capa && i ? rangos(capa.cortes, Math.max(...capa.valores.values()), i.decimales) : RANGOS
  const faltan = capa ? dibujo.zonas.some((z) => !capa.valores.has(z.codigo)) : false

  return (
    <figure>
      <svg viewBox="0 0 800 460" className="w-full print:max-h-[118mm]" role="group" aria-label={`Mapa de ${departamento ? territorio(departamento)?.nombre : 'El Salvador'}${i ? `: ${i.nombre.toLowerCase()}` : ` por ${departamento ? 'municipio' : 'departamento'}`}`}>
        {departamento && <path d={dibujo.fondo} className="fill-white stroke-linea" strokeWidth={0.6} />}
        {dibujo.zonas.map((z) => <path key={z.codigo} d={z.d} className={`${color(z.codigo)} stroke-white`} strokeWidth={nivel === 3 ? 0.5 : 1.5}><title>{rotulo(z.codigo)}</title></path>)}
        {agua && aguas && (
          <g className="pointer-events-none" aria-hidden>
            {aguas.features.map((f, n) => <path key={n} d={dibujo.trazo(f.geometry) ?? ''} className={f.properties.t === 'lago' ? 'fill-sky-500 stroke-sky-700' : 'fill-none stroke-sky-600'} strokeWidth={f.properties.t === 'lago' ? 0.5 : departamento ? 1.8 : 1.1} />)}
          </g>
        )}
        {dibujo.distritos && <path d={dibujo.distritos} className="pointer-events-none fill-none stroke-white/60" strokeWidth={0.6} />}
        {dibujo.botones.map((z) => (
          <path key={z.codigo} d={z.d} role="button" tabIndex={0} aria-label={`Ver ${territorio(z.codigo)?.nombre}: ${cuantos(conteo.get(z.codigo) ?? 0)}`} onClick={() => elegir(z.codigo)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); elegir(z.codigo) } }}
            className={`cursor-pointer fill-transparent outline-none hover:stroke-maiz focus-visible:stroke-maiz focus-visible:stroke-4 ${nivel === 3 ? 'stroke-anil-5/50' : 'stroke-white'}`} strokeWidth={nivel === 3 ? 1 : 1.5}><title>{rotulo(z.codigo)}</title></path>
        ))}
        {!capa && (
          <g className="pointer-events-none select-none text-[25px] font-semibold sm:text-[15px]" textAnchor="middle" aria-hidden>
            {dibujo.zonas.map((z) => {
              const n = conteo.get(z.codigo) ?? 0
              if (!departamento && (!n || conPuntos.has(z.codigo))) return null
              const nombre = departamento ? territorio(z.codigo)!.nombre.replace(`${territorio(departamento)!.nombre} `, '') : ''
              return (
                <text key={z.codigo} x={z.centro[0]} y={z.centro[1]} className={n >= 10 ? 'fill-white' : 'fill-tinta'}>
                  {nombre && <tspan x={z.centro[0]} dy="-0.2em">{nombre}</tspan>}
                  <tspan x={z.centro[0]} dy={nombre ? '1.15em' : '0.35em'}>{n}</tspan>
                </text>
              )
            })}
          </g>
        )}
        <g className="pointer-events-none" aria-hidden>
          {dibujo.puntos.map((p) => <circle key={p.codigo} cx={p.centro[0]} cy={p.centro[1]} r={radio(p.n) * (departamento ? 1.6 : 1)} className="fill-maiz stroke-anil-5" strokeWidth={1.4} />)}
        </g>
      </svg>
      <figcaption className="mt-2 text-sm text-suave print:text-xs">
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>{i ? `${i.nombre}, ${i.unidad}, ${i.periodo}` : `Publicaciones por ${departamento ? 'municipio' : 'departamento'}`}</span>
          <span className="flex flex-wrap items-center gap-x-3">
            {leyenda.map((t, n) => <Muestra key={t} clase={TONOS[n + (TONOS.length - leyenda.length)]!} texto={t} />)}
            {faltan && <Muestra clase={SIN_DATO} texto="Sin dato" />}
          </span>
          {dibujo.puntos.length > 0 && (
            <span className="flex items-center">
              <svg width="16" height="16" className="mr-1" aria-hidden><circle cx="8" cy="8" r="5.5" className="fill-maiz stroke-anil-5" strokeWidth="1.4" /></svg>Distrito con casos; más grande, más casos
            </span>
          )}
          {agua && <span className="flex items-center"><svg width="18" height="14" className="mr-1" aria-hidden><path d="M1 10C5 3 12 12 17 4" className="fill-none stroke-sky-600" strokeWidth="2" /></svg>Ríos y lagos, de <a className="ml-1" href="https://www.openstreetmap.org/copyright" rel="noreferrer">OpenStreetMap</a></span>}
        </span>
        {i && (
          <span className="mt-2 block">
            {i.descripcion} Cada color reúne una cantidad parecida de {i.nivel === 1 ? 'departamentos' : 'distritos'}. Fuente: <a href={i.enlace} rel="noreferrer">{i.fuente}</a>, {i.institucion}. {i.nota}
          </span>
        )}
      </figcaption>
    </figure>
  )
}

const Muestra = ({ clase, texto }: { clase: string; texto: string }) => (
  <span className="flex items-center"><svg width="14" height="14" className="mr-1" aria-hidden><rect width="14" height="14" className={`${clase} stroke-linea`} /></svg>{texto}</span>
)
