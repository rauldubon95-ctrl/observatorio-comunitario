import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { CASOS, grupo, NIVELES, PALETAS, rangos, SIN_DATO, rotulo, type Capa, type DatosMapa } from '../lib/capas.ts'
import { plano, useArchivo, type Agua, type Topo } from '../lib/dibujo.ts'
import type { Escuela } from '../lib/escuelas.ts'
import { territorio } from '../lib/territorio.ts'
import type { Nivel } from '../lib/tipos.ts'
import { ResumenTerritorio } from './Territorio.tsx'

const CORTES = [0, 1, 3, 10, 30]
const RANGOS = ['0', '1 a 2', '3 a 9', '10 a 29', '30 o más']
const radio = (n: number) => 4.5 * Math.sqrt(n)
const VINETA = 272
const titulo = (s: string) => s[0]!.toUpperCase() + s.slice(1)

type Props = { conteo: Map<string, number>; departamento: string; elegido: string; elegir: (c: string) => void; escala: Nivel; capa?: Capa; datos?: DatosMapa; rios?: boolean; escuelas?: Escuela[]; dibujado?: (svg: SVGSVGElement | null) => void }
type Sobre = { codigo: string; x: number; y: number; ancho: number; alto: number }

/** Mapa propio: no pide imágenes a terceros, así nadie más sabe qué zona se está mirando. */
export function Mapa({ conteo, departamento, elegido, elegir, escala, capa, datos, rios, escuelas, dibujado }: Props) {
  const topo = useArchivo<Topo>('/geo/sv.json'), aguas = useArchivo<Agua>('/geo/agua.json')
  const [sobre, setSobre] = useState<Sobre>()
  const marco = useRef<HTMLDivElement>(null)
  const conDedo = useRef(false)
  useEffect(() => setSobre(undefined), [departamento, escala])
  useEffect(() => {
    if (!sobre) return
    const quitar = (e: Event) => { if (!(e instanceof KeyboardEvent) || e.key === 'Escape') setSobre(undefined) }
    const fuera = (e: Event) => { if (!marco.current?.contains(e.target as Node)) quitar(e) }
    document.addEventListener('keydown', quitar); document.addEventListener('pointerdown', fuera)
    return () => { document.removeEventListener('keydown', quitar); document.removeEventListener('pointerdown', fuera) }
  }, [sobre])
  // Sin capa se colorean los casos: por departamento, y por municipio al acercarse. Con capa, el nivel en que existe el dato.
  const grande: Nivel = departamento ? 2 : 1, nivel: Nivel = capa ? capa.nivel : escala === 3 ? grande : escala

  const dibujo = useMemo(() => {
    if (!topo) return null
    const p = plano(topo, departamento), porNivel = new Map(([1, 2, 3] as const).filter((n) => [3, grande, nivel, escala].includes(n)).map((n) => [n, p.zonas(n)]))
    return { ...p, distritos: porNivel.get(3)!, mayores: porNivel.get(grande)!, zonas: porNivel.get(nivel)!, elegibles: porNivel.get(escala)!, bordes: p.linea(grande), finas: p.linea(escala) }
  }, [topo, departamento, nivel, escala, grande])

  const colores = capa ? (PALETAS[capa.indicador.tema] ?? CASOS) : CASOS
  const capas = useMemo(() => {
    if (!dibujo) return null
    const color = (codigo: string) => {
      if (!capa) return colores[grupo(conteo.get(codigo) ?? 0, CORTES)]
      const v = capa.valores.get(codigo)
      return v === undefined ? SIN_DATO : colores[grupo(v, capa.cortes) + (colores.length - capa.cortes.length)]
    }
    const rotulos = (departamento && escala === 3 && nivel === 3 ? dibujo.distritos : dibujo.mayores).map((z) => ({ ...z, nombre: territorio(z.codigo)!.nombre }))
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
        {escuelas?.map((e) => { const [x, y] = dibujo.punto(e.lon, e.lat); return <circle key={e.codigo} cx={x} cy={y} r={2.6} className={e.osm ? 'fill-white stroke-anil-5' : 'fill-maiz stroke-anil-5'} strokeWidth={0.9} /> })}
        {puntos.map((p) => <circle key={p.codigo} cx={p.centro[0]} cy={p.centro[1]} r={radio(conteo.get(p.codigo)!) * (departamento ? 1.6 : 1)} className="fill-tinta stroke-white" strokeWidth={1.6} />)}
        {([['hidden sm:block print:block', 12.5], ['sm:hidden print:hidden', 24]] as const).map(([clase, tamano]) => (
          <g key={clase} data-angosto={tamano > 20 || undefined} className={`${clase} fill-tinta stroke-white font-bold select-none`} strokeWidth={tamano / 4} strokeLinejoin="round" paintOrder="stroke" fontSize={tamano} textAnchor="middle">
            {rotulos.filter((z) => z.nombre.length * tamano * 0.52 < z.ancho * (nivel === 3 && escala === 3 && departamento ? 0.85 : 1.1)).map((z) => <text key={z.codigo} x={z.centro[0]} y={z.centro[1]! + tamano * (conteo.has(z.codigo) && nivel === 3 && escala === 3 ? 1.6 : 0.35)}>{z.nombre}</text>)}
          </g>
        ))}
      </>
    )
  }, [dibujo, capa, conteo, departamento, nivel, escala, aguas, rios, colores, escuelas])

  if (!dibujo) return <div className="aspect-[800/460] w-full animate-pulse bg-anil-0" aria-hidden />
  const seguir = (e: MouseEvent<SVGSVGElement>) => {
    const codigo = (e.target as SVGElement).dataset.c, caja = marco.current?.getBoundingClientRect()
    setSobre(codigo && caja ? { codigo, x: e.clientX - caja.left, y: e.clientY - caja.top, ancho: caja.width, alto: caja.height } : undefined)
  }
  const contorno = (codigo: string | undefined, clase: string, grosor: number) => { const z = codigo && dibujo.elegibles.find((x) => x.codigo === codigo); return z ? <><path d={z.d} className="fill-none stroke-white" strokeWidth={grosor + 2.5} /><path d={z.d} className={`fill-none ${clase}`} strokeWidth={grosor} /></> : null }
  const i = capa?.indicador
  const leyenda = capa && i ? rangos(capa.cortes, capa.maximo, i.decimales) : RANGOS
  const faltan = capa ? dibujo.zonas.some((z) => !capa.valores.has(z.codigo)) : false
  const donde = departamento ? territorio(departamento)!.nombre : 'El Salvador'

  return (
    <figure>
      <div ref={marco} className="relative">
        <svg ref={dibujado} viewBox="0 0 800 460" className="w-full print:max-h-[118mm]" role="img" aria-label={`Mapa de ${donde}: ${i ? i.nombre.toLowerCase() : `casos por ${NIVELES[nivel].uno}`}. Con el teclado, elija un ${NIVELES[escala].uno} en la lista «${titulo(NIVELES[escala].uno)}» para ver sus datos.`}
          onPointerDown={(e) => { conDedo.current = e.pointerType === 'touch' }} onPointerMove={(e) => { if (e.pointerType !== 'touch') seguir(e) }} onPointerLeave={(e) => { if (e.pointerType !== 'touch') setSobre(undefined) }}
          onClick={(e) => { const c = (e.target as SVGElement).dataset.c; if (conDedo.current) seguir(e); if (c) elegir(c) }}>
          <g className="pointer-events-none">{capas}</g>
          <g className="pointer-events-none">{contorno(elegido, 'stroke-tinta', 2.6)}{sobre?.codigo !== elegido && contorno(sobre?.codigo, 'stroke-tinta', 1.6)}</g>
          <g className="cursor-pointer fill-transparent">{dibujo.elegibles.map((z) => <path key={z.codigo} d={z.d} data-c={z.codigo} />)}</g>
        </svg>
        {sobre && (
          <div aria-hidden data-testid="vineta" className="pointer-events-none absolute z-10 rounded-md border border-suave bg-white px-3 py-2.5 text-sm shadow-lg print:hidden"
            style={{ width: VINETA, left: Math.max(0, Math.min(sobre.ancho - VINETA, sobre.x + (sobre.x + VINETA + 18 < sobre.ancho ? 18 : -VINETA - 18))), ...(sobre.y > sobre.alto / 2 ? { bottom: sobre.alto - sobre.y + 14 } : { top: sobre.y + 14 }) }}>
            <ResumenTerritorio codigo={sobre.codigo} datos={datos} capa={capa} casos={conteo.get(sobre.codigo) ?? 0} />
          </div>
        )}
      </div>
      <figcaption className="mt-3 text-sm text-suave print:text-xs">
        <span className="block font-semibold text-tinta">{i ? rotulo(i) : `Casos por ${NIVELES[nivel].uno}`}{i && nivel !== escala && ` (solo existe por ${NIVELES[nivel].uno})`}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
          {leyenda.map((t, n) => <Muestra key={t} color={colores[n + (colores.length - leyenda.length)]!} texto={t} />)}
          {faltan && <Muestra color={SIN_DATO} texto="Sin dato" />}
          {dibujo.distritos.some((d) => conteo.has(d.codigo)) && <span className="flex items-center"><svg width="16" height="16" className="mr-1" aria-hidden><circle cx="8" cy="8" r="5.5" className="fill-tinta" /></svg>Distrito con casos; más grande, más casos</span>}
          {escuelas && escuelas.length > 0 && <>
            <span className="flex items-center"><svg width="14" height="14" className="mr-1" aria-hidden><circle cx="7" cy="7" r="4.5" className="fill-white stroke-anil-5" strokeWidth={1.4} /></svg>Escuela que también está en OpenStreetMap</span>
            <span className="flex items-center"><svg width="14" height="14" className="mr-1" aria-hidden><circle cx="7" cy="7" r="4.5" className="fill-maiz stroke-anil-5" strokeWidth={1.4} /></svg>Escuela que falta en OpenStreetMap o tiene otro nombre</span>
          </>}
          <span className="flex items-center"><svg width="18" height="14" className="mr-1" aria-hidden><rect x="1" y="1" width="16" height="12" className="fill-sky-200 stroke-sky-800" /></svg>{rios ? 'Lagos y ríos' : 'Lagos'}, de <a className="ml-1" href="https://www.openstreetmap.org/copyright" rel="noreferrer">OpenStreetMap</a></span>
        </span>
        {i && (
          <span className="mt-2 block">
            {i.descripcion} Cada color reúne una cantidad parecida de {NIVELES[nivel].varios}{capa.zona && ` de ${donde}: compara solo dentro del departamento`}. Fuente: <a href={i.enlace} rel="noreferrer">{i.fuente}</a>, {i.institucion}. {i.nota}
          </span>
        )}
      </figcaption>
    </figure>
  )
}

const Muestra = ({ color, texto }: { color: string; texto: string }) => (
  <span className="flex items-center"><svg width="18" height="14" className="mr-1" aria-hidden><rect x="0.5" y="0.5" width="17" height="13" fill={color} className="stroke-tinta/40" /></svg>{texto}</span>
)
