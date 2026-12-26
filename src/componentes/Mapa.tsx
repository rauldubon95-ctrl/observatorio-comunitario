import { geoMercator, geoPath, type GeoPermissibleObjects } from 'd3-geo'
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { feature, merge, mesh } from 'topojson-client'
import type { GeometryCollection, MultiPolygon, Polygon, Topology } from 'topojson-specification'
import { CASOS, grupo, PALETAS, rangos, SIN_DATO, type Capa, type DatosMapa } from '../lib/capas.ts'
import { ruta, territorio } from '../lib/territorio.ts'
import { ResumenDistrito } from './Distrito.tsx'

type Topo = Topology<{ distritos: GeometryCollection<{ c: string }>; otros: GeometryCollection }>
type Agua = { features: { properties: { n: string; t: 'rio' | 'lago' }; geometry: GeoPermissibleObjects }[] }
const recordados = new Map<string, Promise<unknown>>()
function cargar<T>(archivo: string): Promise<T> {
  if (!recordados.has(archivo)) recordados.set(archivo, fetch(archivo).then((r) => r.json()).catch((e) => { recordados.delete(archivo); throw e }))
  return recordados.get(archivo) as Promise<T>
}

const CORTES = [0, 1, 3, 10, 30]
const RANGOS = ['0', '1 a 2', '3 a 9', '10 a 29', '30 o más']
const radio = (n: number) => 4.5 * Math.sqrt(n)
const VINETA = 272

type Props = { conteo: Map<string, number>; departamento: string; distrito: string; elegir: (c: string) => void; capa?: Capa; datos?: DatosMapa; rios?: boolean }
type Sobre = { codigo: string; x: number; y: number; ancho: number; alto: number }

/** Mapa propio: no pide imágenes a terceros, así nadie más sabe qué zona se está mirando. */
export function Mapa({ conteo, departamento, distrito, elegir, capa, datos, rios }: Props) {
  const [topo, setTopo] = useState<Topo>()
  const [aguas, setAguas] = useState<Agua>()
  const [sobre, setSobre] = useState<Sobre>()
  const marco = useRef<HTMLDivElement>(null)
  const conDedo = useRef(false)
  useEffect(() => { void cargar<Topo>('/geo/sv.json').then(setTopo, () => {}); void cargar<Agua>('/geo/agua.json').then(setAguas, () => {}) }, [])
  useEffect(() => setSobre(undefined), [departamento])
  useEffect(() => {
    if (!sobre) return
    const quitar = (e: Event) => { if (!(e instanceof KeyboardEvent) || e.key === 'Escape') setSobre(undefined) }
    const fuera = (e: Event) => { if (!marco.current?.contains(e.target as Node)) quitar(e) }
    document.addEventListener('keydown', quitar); document.addEventListener('pointerdown', fuera)
    return () => { document.removeEventListener('keydown', quitar); document.removeEventListener('pointerdown', fuera) }
  }, [sobre])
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
      return [...m].map(([codigo, g]) => ({ codigo, forma: merge(topo, g) as GeoPermissibleObjects }))
    }
    const todo = { type: 'GeometryCollection' as const, geometries: visibles }
    const trazo = geoPath(geoMercator().fitExtent([[8, 8], [792, 452]], feature(topo, todo)))
    const dibujar = (z: { codigo: string; forma: GeoPermissibleObjects }[]) => z.map((x) => { const [[a], [b]] = trazo.bounds(x.forma); return { codigo: x.codigo, d: trazo(x.forma) ?? '', centro: trazo.centroid(x.forma), ancho: b - a } })
    const distritos = dibujar(visibles.map((g) => ({ codigo: g.properties!.c, forma: feature(topo, g) })))
    const mayores = dibujar(juntar(departamento ? 2 : 1))
    const linea = (n: number) => trazo(mesh(topo, todo, (x, y) => x === y || zonaDe((x as (typeof formas)[0]).properties!.c, n) !== zonaDe((y as (typeof formas)[0]).properties!.c, n))) ?? ''
    return {
      trazo, distritos, mayores, bordes: linea(departamento ? 2 : 1), finas: trazo(mesh(topo, todo)) ?? '',
      zonas: nivel === 3 ? distritos : nivel === (departamento ? 2 : 1) ? mayores : dibujar(juntar(nivel)),
      fondo: departamento ? (trazo(feature(topo, topo.objects.distritos)) ?? '') : '',
    }
  }, [topo, departamento, nivel])

  const colores = capa ? (PALETAS[capa.indicador.tema] ?? CASOS) : CASOS
  const capas = useMemo(() => {
    if (!dibujo) return null
    const color = (codigo: string) => {
      if (!capa) return colores[grupo(conteo.get(codigo) ?? 0, CORTES)]
      const v = capa.valores.get(codigo)
      return v === undefined ? SIN_DATO : colores[grupo(v, capa.cortes) + (colores.length - capa.cortes.length)]
    }
    const rotulos = (departamento && nivel === 3 ? dibujo.distritos : dibujo.mayores).map((z) => ({ ...z, nombre: territorio(z.codigo)!.nombre }))
    // Un punto en el centro del distrito. Nunca es el lugar exacto.
    const puntos = dibujo.distritos.filter((d) => conteo.has(d.codigo))
    return (
      <>
        {dibujo.fondo && <path d={dibujo.fondo} className="fill-stone-100 stroke-stone-300" strokeWidth={0.6} />}
        {dibujo.zonas.map((z) => <path key={z.codigo} d={z.d} fill={color(z.codigo)} />)}
        <path d={dibujo.finas} className="fill-none stroke-white/60" strokeWidth={1.3} />
        <path d={dibujo.finas} className="fill-none stroke-tinta/70" strokeWidth={0.45} />
        <path d={dibujo.bordes} className="fill-none stroke-tinta" strokeWidth={1.2} strokeLinejoin="round" />
        {aguas?.features.filter((f) => f.properties.t === 'lago' || rios).map((f, n) => { const d = dibujo.trazo(f.geometry) ?? ''; return f.properties.t === 'lago'
          ? <path key={n} d={d} className="fill-sky-200 stroke-sky-800" strokeWidth={0.8} />
          : <g key={n} className="fill-none"><path d={d} className="stroke-white/80" strokeWidth={departamento ? 4 : 2.6} /><path d={d} className="stroke-sky-600" strokeWidth={departamento ? 2 : 1.3} /></g> })}
        {puntos.map((p) => <circle key={p.codigo} cx={p.centro[0]} cy={p.centro[1]} r={radio(conteo.get(p.codigo)!) * (departamento ? 1.6 : 1)} className="fill-tinta stroke-white" strokeWidth={1.6} />)}
        {([['hidden sm:block print:block', 12.5], ['sm:hidden print:hidden', 24]] as const).map(([clase, tamano]) => (
          <g key={clase} className={`${clase} fill-tinta stroke-white font-bold select-none`} strokeWidth={tamano / 4} strokeLinejoin="round" paintOrder="stroke" fontSize={tamano} textAnchor="middle">
            {rotulos.filter((z) => z.nombre.length * tamano * 0.52 < z.ancho * (nivel === 3 && departamento ? 0.85 : 1.1)).map((z) => <text key={z.codigo} x={z.centro[0]} y={z.centro[1]! + tamano * (conteo.has(z.codigo) && nivel === 3 ? 1.6 : 0.35)}>{z.nombre}</text>)}
          </g>
        ))}
      </>
    )
  }, [dibujo, capa, conteo, departamento, nivel, aguas, rios, colores])

  if (!dibujo) return <div className="aspect-[800/460] w-full animate-pulse bg-anil-0" aria-hidden />
  const seguir = (e: MouseEvent<SVGSVGElement>) => {
    const codigo = (e.target as SVGElement).dataset.c, caja = marco.current?.getBoundingClientRect()
    setSobre(codigo && caja ? { codigo, x: e.clientX - caja.left, y: e.clientY - caja.top, ancho: caja.width, alto: caja.height } : undefined)
  }
  const contorno = (codigo: string | undefined, clase: string, grosor: number) => { const z = codigo && dibujo.distritos.find((x) => x.codigo === codigo); return z ? <><path d={z.d} className="fill-none stroke-white" strokeWidth={grosor + 2.5} /><path d={z.d} className={`fill-none ${clase}`} strokeWidth={grosor} /></> : null }
  const i = capa?.indicador
  const leyenda = capa && i ? rangos(capa.cortes, capa.maximo, i.decimales) : RANGOS
  const faltan = capa ? dibujo.zonas.some((z) => !capa.valores.has(z.codigo)) : false
  const donde = departamento ? territorio(departamento)!.nombre : 'El Salvador'

  return (
    <figure>
      <div ref={marco} className="relative">
        <svg viewBox="0 0 800 460" className="w-full print:max-h-[118mm]" role="img" aria-label={`Mapa de ${donde}: ${i ? i.nombre.toLowerCase() : `casos por ${departamento ? 'municipio' : 'departamento'}`}. Con el teclado, elija un distrito en la lista «Distrito» para ver sus datos.`}
          onPointerDown={(e) => { conDedo.current = e.pointerType === 'touch' }} onPointerMove={(e) => { if (e.pointerType !== 'touch') seguir(e) }} onPointerLeave={(e) => { if (e.pointerType !== 'touch') setSobre(undefined) }}
          onClick={(e) => { const c = (e.target as SVGElement).dataset.c; if (conDedo.current) seguir(e); if (c) elegir(c) }}>
          <g className="pointer-events-none">{capas}</g>
          <g className="pointer-events-none">{contorno(distrito, 'stroke-tinta', 2.6)}{sobre?.codigo !== distrito && contorno(sobre?.codigo, 'stroke-tinta', 1.6)}</g>
          <g className="cursor-pointer fill-transparent">{dibujo.distritos.map((z) => <path key={z.codigo} d={z.d} data-c={z.codigo} />)}</g>
        </svg>
        {sobre && (
          <div aria-hidden data-testid="vineta" className="pointer-events-none absolute z-10 rounded-md border border-suave bg-white px-3 py-2.5 text-sm shadow-lg print:hidden"
            style={{ width: VINETA, left: Math.max(0, Math.min(sobre.ancho - VINETA, sobre.x + (sobre.x + VINETA + 18 < sobre.ancho ? 18 : -VINETA - 18))), ...(sobre.y > sobre.alto / 2 ? { bottom: sobre.alto - sobre.y + 14 } : { top: sobre.y + 14 }) }}>
            <ResumenDistrito codigo={sobre.codigo} datos={datos} capa={capa} casos={conteo.get(sobre.codigo) ?? 0} />
          </div>
        )}
      </div>
      <figcaption className="mt-3 text-sm text-suave print:text-xs">
        <span className="block font-semibold text-tinta">{i ? `${i.nombre}, ${i.unidad}, ${i.periodo}` : `Casos por ${departamento ? 'municipio' : 'departamento'}`}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
          {leyenda.map((t, n) => <Muestra key={t} color={colores[n + (colores.length - leyenda.length)]!} texto={t} />)}
          {faltan && <Muestra color={SIN_DATO} texto="Sin dato" />}
          {dibujo.distritos.some((d) => conteo.has(d.codigo)) && <span className="flex items-center"><svg width="16" height="16" className="mr-1" aria-hidden><circle cx="8" cy="8" r="5.5" className="fill-tinta" /></svg>Distrito con casos; más grande, más casos</span>}
          <span className="flex items-center"><svg width="18" height="14" className="mr-1" aria-hidden><rect x="1" y="1" width="16" height="12" className="fill-sky-200 stroke-sky-800" /></svg>{rios ? 'Lagos y ríos' : 'Lagos'}, de <a className="ml-1" href="https://www.openstreetmap.org/copyright" rel="noreferrer">OpenStreetMap</a></span>
        </span>
        {i && (
          <span className="mt-2 block">
            {i.descripcion} Cada color reúne una cantidad parecida de {i.nivel === 1 ? 'departamentos' : capa.zona ? `distritos de ${donde}: compara solo dentro del departamento` : 'distritos'}. Fuente: <a href={i.enlace} rel="noreferrer">{i.fuente}</a>, {i.institucion}. {i.nota}
          </span>
        )}
      </figcaption>
    </figure>
  )
}

const Muestra = ({ color, texto }: { color: string; texto: string }) => (
  <span className="flex items-center"><svg width="18" height="14" className="mr-1" aria-hidden><rect x="0.5" y="0.5" width="17" height="13" fill={color} className="stroke-tinta/40" /></svg>{texto}</span>
)
