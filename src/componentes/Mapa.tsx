import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { CASOS, grupo, NIVELES, PALETAS, rangos, SIN_DATO, rotulo, type Capa, type DatosMapa } from '../lib/capas.ts'
import { ALTO, ANCHO, plano, useArchivo, useContornos, type Agua, type Topo } from '../lib/dibujo.ts'
import type { Escuela } from '../lib/escuelas.ts'
import { avisosDe, CREDITOS, leyendaDe, LEYENDAS, type Encima, type Muestra as Color, type Punto } from '../lib/fondos.ts'
import { ruta, territorio } from '../lib/territorio.ts'
import { COLORES_PUBLICOS } from '../lib/vias.ts'
import type { Nivel } from '../lib/tipos.ts'
import { ajustar, TOPE, topeDe, useAcercar } from './acercar.ts'
import { anotar, Capas, useBase, type Eleccion } from './Base.tsx'
import { Botones, Camino, lugarDe, Pista, useFoco } from './ControlesMapa.tsx'
import { ResumenTerritorio } from './Territorio.tsx'
import { PAIS } from '../sitio.ts'

const CORTES = [0, 1, 3, 10, 30]
export const RANGOS = ['0', '1 a 2', '3 a 9', '10 a 29', '30 o más']
/** Con los recorridos encima, el dato va en grises azulados para que no compitan los colores. */
const NEUTRA = ['#f2f4f8', '#dfe4ec', '#c8d0de', '#aab5ca', '#8593b0']
export const coloresDe = (capa: Capa | undefined, encima: Encima[] = []) => (!capa ? CASOS : encima.includes('rutas') ? NEUTRA : (PALETAS[capa.indicador.tema] ?? CASOS))
const radio = (n: number) => 4.5 * Math.sqrt(n)
const VINETA = 272
const NADA: Encima[] = []

/** Los lugares que coinciden se juntan en una sola marca. */
export const claveDe = (p: Pick<Punto, 'lon' | 'lat' | 'territorio'>) => (p.lon !== null ? `${p.lon},${p.lat}` : territorio(p.territorio)?.nivel === 3 ? p.territorio : null)

type Props = {
  conteo?: Map<string, number>; departamento: string; elegido: string; elegir: (c: string) => void; escala: Nivel; capa?: Capa; datos?: DatosMapa; rios?: boolean; escuelas?: Escuela[]; dibujado?: (svg: SVGSVGElement | null) => void
  encima?: Encima[]; ramsar?: boolean; protegidas?: boolean; terminales?: [string, number, number][]
  /** Con qué capas empieza. */ inicial?: Eleccion; /** No hay ningún dato que colorear. */ sinColor?: boolean; /** Casillas propias de la página, dentro de «Capas». */ capas?: ReactNode
  /** Qué datos resume la viñeta. */ vineta?: readonly (readonly [string, string])[]
  /** Qué casos llevan un círculo en su distrito, si no son todos: los que ya tienen su propia marca no se repiten. */ circulos?: Map<string, number>
  puntos?: Punto[]; punto?: string; elegirPunto?: (clave: string) => void; familias?: Color[]
  /** Ocupa todo el ancho de la página, y sus pies van en dos columnas. */ amplio?: boolean
  /** Lleva el mapa a la marca de ese lugar. Cada objeto nuevo es una orden nueva. */ llevar?: { clave: string }
}
type Sobre = { codigo: string; x: number; y: number; ancho: number; alto: number; dedo: boolean }
const SIN_CASOS = new Map<string, number>()

/** Mapa propio: no pide imágenes a terceros, así nadie más sabe qué zona se está mirando. */
export function Mapa({ conteo = SIN_CASOS, circulos = conteo, departamento, elegido, elegir, escala, capa, datos, rios, escuelas, dibujado, inicial, sinColor = false, capas, encima = NADA, ramsar, protegidas, terminales, puntos: lugares, punto = '', elegirPunto, familias, vineta, amplio, llevar }: Props) {
  const topo = useArchivo<Topo>('/geo/territorio.json'), aguas = useArchivo<Agua>('/geo/agua.json'), contornos = useContornos(!!ramsar || !!protegidas)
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
    return { ...p, distritos: porNivel.get(3)!, centros: new Map(porNivel.get(3)!.map((z) => [z.codigo, z.centro])), mayores: porNivel.get(grande)!, zonas: porNivel.get(nivel)!, elegibles: porNivel.get(escala)!, bordes: p.linea(grande), finas: p.linea(escala) }
  }, [topo, departamento, nivel, escala, grande])

  const tope = dibujo ? topeDe(dibujo.mundo) : TOPE, { vista, viajar, pista, montar, bajar, mover, soltar, paso, seMovio } = useAcercar(departamento, tope), { k } = vista
  const { foco, contorno: borde, enfocar } = useFoco(dibujo?.silueta, viajar, vista, elegido)
  const base = useBase(dibujo, vista, { inicial, encima, hayColor: !sinColor, dentro: !!(foco || departamento) }), { fondo, fuerza, aPie, aviso } = base, satelite = fondo === 'imagen' || fondo === 'suelo', conNombres = base.lugares
  const colores = coloresDe(capa, encima)
  // El lugar elegido queda limpio, para que se vea: su dato ya está en la viñeta y en la ficha.
  const limpio = fondo !== 'nada' && fuerza !== 'nada' && base.eleccion.fuerza === undefined && foco ? ruta(foco).find((t) => t.nivel === nivel)?.codigo : undefined
  const suelos = useMemo(() => {
    if (!dibujo || fuerza === 'nada') return null
    const color = (codigo: string) => {
      if (!capa) return colores[grupo(conteo.get(codigo) ?? 0, CORTES)]
      const v = capa.valores.get(codigo)
      return v === undefined ? SIN_DATO : colores[grupo(v, capa.cortes) + (colores.length - capa.cortes.length)]
    }
    // Con un fondo debajo, el color deja ver el territorio. Entre las calles baja más: ahí toda la pantalla es del mismo distrito.
    const suave = aviso && base.eleccion.fuerza === undefined ? 0.22 : 0.46
    return dibujo.zonas.map((z) => <path key={z.codigo} d={z.d} fill={color(z.codigo)} fillOpacity={fondo === 'nada' ? undefined : z.codigo === limpio ? 0 : fuerza === 'suave' ? suave : 0.82} />)
  }, [dibujo, capa, conteo, colores, fondo, fuerza, limpio, aviso, base.eleccion.fuerza])
  // Lo de afuera se aclara cuando se mira un departamento, o un lugar elegido sin colores alrededor.
  const velo = useMemo(() => {
    if (!dibujo || fondo === 'nada' || !(departamento || (foco && fuerza === 'nada'))) return null
    const dentro = fuerza === 'nada' && foco ? foco : departamento
    return <path d={`${dibujo.fondo || dibujo.silueta(PAIS.codigo)!.d}${dibujo.silueta(dentro)?.d ?? ''}`} fill="#ffffff" fillOpacity={fondo === 'plano' ? 0.3 : 0.55} fillRule="evenodd" />
  }, [dibujo, fondo, fuerza, foco, departamento])

  const lineas = useMemo(() => {
    if (!dibujo) return null
    // El grosor no cambia al acercar.
    const fijo = { vectorEffect: 'non-scaling-stroke' as const }, claro = satelite, juntos = k > 3 || (departamento && escala === 3 && nivel === 3), conLugares = conNombres
    const rotulos = (juntos ? dibujo.distritos : dibujo.mayores).map((z) => ({ ...z, nombre: territorio(z.codigo)!.nombre }))
    // Un punto en el centro del distrito. Nunca es el lugar exacto.
    const casos = aPie ? [] : dibujo.distritos.filter((d) => circulos.has(d.codigo)), agranda = departamento ? 1.6 : 1
    return (
      <>
        <path d={dibujo.finas} className={`fill-none ${claro ? 'stroke-black/45' : 'stroke-white/60'}`} strokeWidth={1.3} {...fijo} />
        <path d={dibujo.finas} className={`fill-none ${claro ? 'stroke-white/80' : 'stroke-tinta/70'}`} strokeWidth={claro ? 0.6 : 0.45} {...fijo} />
        {claro && <path d={dibujo.bordes} className="fill-none stroke-black/60" strokeWidth={3} strokeLinejoin="round" {...fijo} />}
        <path d={dibujo.bordes} className={`fill-none ${claro ? 'stroke-white' : 'stroke-tinta'}`} strokeWidth={claro ? 1.5 : 1.2} strokeLinejoin="round" {...fijo} />
        {fondo === 'nada' && aguas?.features.filter((f) => f.properties.t === 'lago').map((f, n) => <path key={n} d={dibujo.trazo(f.geometry) ?? ''} className="fill-sky-200 stroke-sky-800" strokeWidth={0.8} {...fijo} />)}
        {rios && aguas?.features.filter((f) => f.properties.t !== 'lago').map((f, n) => { const d = dibujo.trazo(f.geometry) ?? ''; return <g key={n} className="fill-none"><path d={d} className="stroke-white/80" strokeWidth={departamento ? 4 : 2.6} {...fijo} /><path d={d} className="stroke-sky-600" strokeWidth={departamento ? 2 : 1.3} {...fijo} /></g> })}
        {contornos?.features.filter((f) => (f.properties.t === 'ramsar' ? ramsar : protegidas)).map((f, n) => { const d = dibujo.trazo(f.geometry) ?? ''; return f.properties.t === 'ramsar'
          ? <g key={n}><path d={d} fill="#17c3d6" fillOpacity={0.2} stroke="#ffffff" strokeWidth={3.4} {...fijo} /><path d={d} className="fill-none" stroke="#00738a" strokeWidth={2} {...fijo} /></g>
          : <path key={n} d={d} fill="#2e8b4a" fillOpacity={0.22} stroke={claro ? '#c9f27a' : '#1f6b36'} strokeWidth={1.1} {...fijo} /> })}
        {escuelas?.map((e) => { const [x, y] = dibujo.punto(e.lon, e.lat); return <circle key={e.codigo} cx={x} cy={y} r={Math.min(2.6 / Math.sqrt(k), 9 / k)} className={e.osm ? 'fill-white stroke-anil-5' : 'fill-maiz stroke-anil-5'} strokeWidth={0.9} {...fijo} /> })}
        {terminales?.map(([nombre, lon, lat]) => { const [x, y] = dibujo.punto(lon, lat), r = 3.4 / k; return <path key={nombre + lon} d={`M${x - r},${y - r}L${x + r},${y - r}L${x + r},${y + r}L${x - r},${y + r}Z`} className="fill-white stroke-tinta" strokeWidth={1.6} {...fijo} /> })}
        {casos.map((p) => <circle key={p.codigo} cx={p.centro[0]} cy={p.centro[1]} r={(radio(circulos.get(p.codigo)!) * agranda) / k} className="fill-tinta stroke-white" strokeWidth={1.6} {...fijo} />)}
        {!conLugares && ([['hidden sm:block print:block', 12.5], ['sm:hidden print:hidden', 24]] as const).map(([clase, base]) => { const tamano = base / k; return (
          <g key={clase} data-angosto={base > 20 || undefined} className={`${clase} fill-tinta stroke-white font-bold select-none`} strokeWidth={tamano / 4} strokeLinejoin="round" paintOrder="stroke" fontSize={tamano} textAnchor="middle">
            {rotulos.filter((z) => z.nombre.length * tamano * 0.52 < z.ancho * (juntos ? 0.85 : 1.1)).map((z) => <text key={z.codigo} x={z.centro[0]} y={z.centro[1]! + tamano * (circulos.has(z.codigo) && juntos ? 1.6 : 0.35)}>{z.nombre}</text>)}
          </g>
        ) })}
      </>
    )
  }, [dibujo, circulos, departamento, nivel, escala, aguas, rios, escuelas, satelite, fondo, conNombres, k, contornos, ramsar, protegidas, terminales, aPie])

  // De cerca, el distrito se rotula en mayúsculas, como área, y encima se acomodan los nombres de los lugares.
  const { letreros, visible, unidad } = base
  const nombres = useMemo(() => {
    if (!dibujo || !conNombres) return null
    const tam = 11 * unidad, [vx, vy, w, h] = visible
    const areas = dibujo.distritos.map((d) => ({ ...d, nombre: territorio(d.codigo)!.nombre.toUpperCase() })).map((d) => ({ ...d, mitad: d.nombre.length * tam * 0.36 }))
      .filter((d) => d.codigo !== foco && d.mitad * 2 < d.ancho * 0.8 && d.centro[0] - d.mitad > vx && d.centro[0] + d.mitad < vx + w && d.centro[1] > vy + tam && d.centro[1] < vy + h - tam)
    type Area = (typeof areas)[number]
    // Si dos se enciman, queda el del distrito más ancho.
    const libres = areas.sort((a, b) => b.ancho - a.ancho).reduce<Area[]>((ya, d) => (ya.some((o) => Math.abs(o.centro[1] - d.centro[1]) < tam * 1.5 && Math.abs(o.centro[0] - d.centro[0]) < o.mitad + d.mitad) ? ya : [...ya, d]), [])
    return <g className="select-none">
      {letreros(libres.map((d) => [d.centro[0] - d.mitad, d.centro[1] - tam, d.centro[0] + d.mitad, d.centro[1] + tam * 0.6]))}
      <g className="fill-anil-4 stroke-white/85 font-bold" fontSize={tam} letterSpacing={tam * 0.08} strokeWidth={tam * 0.3} strokeLinejoin="round" paintOrder="stroke" textAnchor="middle">{libres.map((d) => <text key={d.codigo} x={d.centro[0]} y={d.centro[1]}>{d.nombre}</text>)}</g>
    </g>
  }, [dibujo, conNombres, foco, letreros, visible, unidad])

  const marcas = useMemo(() => {
    if (!dibujo || !lugares) return []
    const m = new Map<string, Punto[]>()
    for (const p of lugares) { const c = claveDe(p); if (c && (!departamento || ruta(p.territorio)[1]?.codigo === departamento)) m.set(c, [...(m.get(c) ?? []), p]) }
    return [...m].map(([clave, lista]) => ({ clave, lista, exacto: lista[0]!.lon !== null, cuadro: lista.every((p) => p.forma === 'cuadro'), zona: lista.every((p) => p.zona), en: lista[0]!.lon !== null ? dibujo.punto(lista[0]!.lon, lista[0]!.lat!) : dibujo.centros.get(clave)!, color: lista.every((p) => p.color === lista[0]!.color) ? lista[0]!.color : '#151c40' })).sort((a, b) => b.lista.length - a.lista.length)
  }, [dibujo, lugares, departamento])

  useEffect(() => {
    const m = llevar && marcas.find((x) => x.clave === llevar.clave)
    if (m) viajar(ajustar(7, m.en[0] - ANCHO / 14, m.en[1] - ALTO / 14))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llevar])

  if (!dibujo) return <div className={`aspect-[800/460] w-full animate-pulse bg-anil-0 ${amplio ? 'alto-mapa' : ''}`} aria-hidden />
  const ventana: [number, number, number, number] = [vista.x, vista.y, ANCHO / k, ALTO / k]
  const aLaVista = marcas.filter((m) => !aPie || (m.exacto && !m.zona)).map((m) => ({ ...m, r: (((m.cuadro ? 5.6 : 5) + 1.6 * Math.sqrt(m.lista.length - 1)) * (departamento ? 1.25 : 1)) / k }))
  const seguir = (e: MouseEvent<SVGSVGElement>) => {
    const codigo = (e.target as SVGElement).dataset.c, caja = marco.current?.getBoundingClientRect()
    setSobre(codigo && caja ? { codigo, x: e.clientX - caja.left, y: e.clientY - caja.top, ancho: caja.width, alto: caja.height, dedo: conDedo.current } : undefined)
  }
  const avisos = avisosDe(base, dibujo.distritos.some((d) => circulos.has(d.codigo)) || marcas.some((m) => !m.exacto || m.zona))
  const contorno = (codigo: string | undefined, clase: string, grosor: number) => { const z = codigo && dibujo.elegibles.find((x) => x.codigo === codigo); return z ? <><path d={z.d} className="fill-none stroke-white" strokeWidth={grosor + 2.5} vectorEffect="non-scaling-stroke" /><path d={z.d} className={`fill-none ${clase}`} strokeWidth={grosor} vectorEffect="non-scaling-stroke" /></> : null }
  const i = fuerza === 'nada' ? undefined : capa?.indicador
  const leyenda = capa && i ? rangos(capa.cortes, capa.maximo, i.decimales) : RANGOS
  const faltan = i && capa ? dibujo.zonas.some((z) => !capa.valores.has(z.codigo)) : false
  const donde = departamento ? territorio(departamento)!.nombre : PAIS.nombre
  const creditos = [...(fondo === 'nada' ? [] : [fondo]), ...encima, ...(base.calles || base.lugares ? ['calles' as const] : [])]

  return (
    <figure>
      <Camino departamento={departamento} foco={foco} enfocar={enfocar} ayuda={`Toque un ${NIVELES[escala].uno} para acercarse y ver sus datos.`}><Capas base={base} hayColor={!sinColor}>{capas}</Capas></Camino>
      <div ref={marco} className="relative">
        <svg ref={(x) => { montar(x); base.medir(x); dibujado?.(x) }} {...anotar(base, encima, avisos)} data-lugar={lugarDe(foco || departamento)} data-limpio={limpio && territorio(limpio)!.nombre} viewBox={ventana.join(' ')} className={`w-full print:max-h-[118mm] ${amplio ? 'alto-mapa' : ''} ${amplio && fondo !== 'nada' ? 'bg-anil-0' : ''} ${k > 1 ? 'cursor-grab touch-none' : 'touch-pan-y'}`} role="img" aria-label={`Mapa de ${donde}: ${i ? i.nombre.toLowerCase() : fuerza !== 'nada' ? `casos por ${NIVELES[nivel].uno}` : lugares ? `${lugares.length} lugares` : 'referencia'}. Con el teclado, use las listas y los cuadros de la página para ver los mismos datos.`}
          onPointerDown={(e) => { conDedo.current = e.pointerType === 'touch'; bajar(e) }} onPointerMove={(e) => { mover(e); if (e.pointerType !== 'touch') { if (seMovio() && e.buttons) setSobre(undefined); else seguir(e) } }} onPointerUp={soltar} onPointerCancel={soltar} onPointerLeave={(e) => { soltar(e); if (e.pointerType !== 'touch') setSobre(undefined) }}
          onClick={(e) => {
            if (seMovio()) return
            const { c, p } = (e.target as SVGElement).dataset
            if (p !== undefined) { setSobre(undefined); return elegirPunto?.(p === punto ? '' : p) }
            // Con el dedo, los datos salen debajo del mapa; con el cursor se quitan, porque el mapa se mueve.
            if (conDedo.current) seguir(e); else setSobre(undefined)
            if (c) { elegir(c); if (c === elegido && !foco) enfocar(c) }
          }}>
          <g data-debajo className="pointer-events-none">{dibujo.fondo && fondo === 'nada' && <path d={dibujo.fondo} className="fill-stone-100 stroke-stone-300" strokeWidth={0.6} />}{(fondo !== 'nada' || fuerza === 'nada') && dibujo.mayores.map((z) => <path key={z.codigo} d={z.d} fill="#eef1f6" />)}{base.abajo}{velo}{suelos}{base.arriba}{lineas}</g>
          <g className="pointer-events-none">{borde && foco !== elegido && <><path d={borde} className="fill-none stroke-white" strokeWidth={5} vectorEffect="non-scaling-stroke" /><path d={borde} className="fill-none stroke-anil-4" strokeWidth={2.6} vectorEffect="non-scaling-stroke" /></>}{contorno(elegido, 'stroke-tinta', 2.6)}{sobre?.codigo !== elegido && contorno(sobre?.codigo, 'stroke-tinta', 1.6)}{nombres}</g>
          <g className="cursor-pointer fill-transparent">{dibujo.elegibles.map((z) => <path key={z.codigo} d={z.d} data-c={z.codigo} />)}</g>
          {/* Primero lo que se puede tocar alrededor de cada marca y después las marcas: donde están juntas, se elige la que se ve. */}
          <g className="cursor-pointer fill-transparent">{aLaVista.map(({ clave, en: [x, y], r }) => <circle key={clave} cx={x} cy={y} r={r + 5 / k} data-p={clave} data-toque />)}</g>
          <g className="cursor-pointer">
            {aLaVista.map(({ clave, lista, exacto, cuadro, en: [x, y], color, r }) => {
              const pinta = { 'data-p': clave, fill: color, stroke: '#ffffff', strokeWidth: 3.6, strokeLinejoin: 'round' as const, paintOrder: 'stroke', vectorEffect: 'non-scaling-stroke' as const }, lado = r * 0.85, punta = r * 1.25
              return (
                <g key={clave} data-marca={clave}>
                  <title>{lista.length === 1 ? lista[0]!.nombre : `${lista.length} ${cuadro ? 'noticias' : 'casos'}: ${lista.map((p) => p.nombre).join('; ')}`}</title>
                  {!exacto ? <path d={`M${x},${y - punta}L${x + punta},${y}L${x},${y + punta}L${x - punta},${y}Z`} {...pinta} /> : cuadro ? <path d={`M${x - lado},${y - lado}L${x + lado},${y - lado}L${x + lado},${y + lado}L${x - lado},${y + lado}Z`} {...pinta} /> : <circle cx={x} cy={y} r={r} {...pinta} />}
                  {clave === punto && <circle cx={x} cy={y} r={r + 4 / k} className="pointer-events-none fill-none stroke-tinta" strokeWidth={2.4} vectorEffect="non-scaling-stroke" />}
                  {lista.length > 1 && <text x={x} y={y + 3.4 / k} textAnchor="middle" fontSize={10 / k} data-claro className="pointer-events-none fill-white font-bold">{lista.length}</text>}
                </g>
              )
            })}
          </g>
        </svg>
        <Botones k={k} tope={tope} paso={paso} todo={() => enfocar('')} />
        {pista && <Pista />}
        {sobre && (
          <div aria-hidden data-testid="vineta" className={`rounded-md border border-suave bg-white px-3 py-2.5 text-sm print:hidden ${sobre.dedo ? 'mt-2' : 'pointer-events-none absolute z-10 shadow-lg'}`}
            style={sobre.dedo ? undefined : { width: VINETA, left: Math.max(0, Math.min(sobre.ancho - VINETA, sobre.x + (sobre.x + VINETA + 18 < sobre.ancho ? 18 : -VINETA - 18))), ...(sobre.y > sobre.alto / 2 ? { bottom: sobre.alto - sobre.y + 14 } : { top: sobre.y + 14 }) }}>
            <ResumenTerritorio codigo={sobre.codigo} datos={datos} capa={capa} casos={conteo.get(sobre.codigo) ?? 0} lista={vineta} />
          </div>
        )}
      </div>
      <figcaption className={`mt-3 text-sm text-suave print:text-xs ${amplio ? 'gap-10 lg:columns-2 lg:*:break-inside-avoid print:columns-1' : ''}`}>
        {fuerza !== 'nada' && <>
          <span className="block font-semibold text-tinta">{i ? rotulo(i) : `Casos por ${NIVELES[nivel].uno}`}{i && nivel !== escala && ` (solo existe por ${NIVELES[nivel].uno})`}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
            {leyenda.map((t, n) => <Muestra key={t} color={colores[n + (colores.length - leyenda.length)]!} texto={t} />)}
            {faltan && <Muestra color={SIN_DATO} texto="Sin dato" />}
          </span>
        </>}
        {leyendaDe(fondo).length > 0 && <span className="flex flex-wrap items-center gap-x-4 gap-y-1">{leyendaDe(fondo).map((m) => <Muestra key={m.texto} {...m} />)}</span>}
        {limpio && <span className="mt-1 block">{territorio(limpio)!.nombre} se deja sin color para que se vea el terreno.</span>}
        {[...encima, ...(base.calles ? ['calles' as const] : [])].map((c) => <span key={c} className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">{LEYENDAS[c].map((m) => <Muestra key={m.texto} {...m} />)}</span>)}
        <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
          {[...(base.publicos ? COLORES_PUBLICOS : []), ...(familias ?? [])].map((m: Color) => <span key={m.texto} className="flex items-center"><svg width="16" height="16" className="mr-1" aria-hidden>{m.forma ? <rect x="2.5" y="2.5" width="11" height="11" rx="2" fill={m.color} /> : <circle cx="8" cy="8" r="5.5" fill={m.color} />}</svg>{m.texto}</span>)}
          {marcas.some((m) => !m.exacto) && <span className="flex items-center"><svg width="16" height="16" className="mr-1" aria-hidden><path d="M8,1.5L14.5,8L8,14.5L1.5,8Z" className="fill-white stroke-tinta" strokeWidth={1.3} /></svg>Se sabe solo el distrito</span>}
          {ramsar && <Muestra color="#a9e4ea" borde="#00738a" texto="Sitio Ramsar" />}
          {protegidas && <Muestra color="#bcdcc4" borde="#1f6b36" texto="Área natural protegida" />}
          {terminales && <Muestra color="#ffffff" borde="#151c40" texto="Terminal de buses" />}
          {dibujo.distritos.some((d) => circulos.has(d.codigo)) && <span className="flex items-center"><svg width="16" height="16" className="mr-1" aria-hidden><circle cx="8" cy="8" r="5.5" className="fill-tinta" /></svg>Distrito con reportes de comunidades; más grande, más reportes</span>}
          {escuelas && escuelas.length > 0 && <>
            <span className="flex items-center"><svg width="14" height="14" className="mr-1" aria-hidden><circle cx="7" cy="7" r="4.5" className="fill-white stroke-anil-5" strokeWidth={1.4} /></svg>Escuela que también está en OpenStreetMap</span>
            <span className="flex items-center"><svg width="14" height="14" className="mr-1" aria-hidden><circle cx="7" cy="7" r="4.5" className="fill-maiz stroke-anil-5" strokeWidth={1.4} /></svg>Escuela que falta en OpenStreetMap o tiene otro nombre</span>
          </>}
          {(fondo === 'nada' || rios) && <span className="flex items-center"><svg width="18" height="14" className="mr-1" aria-hidden><rect x="1" y="1" width="16" height="12" className="fill-sky-200 stroke-sky-800" /></svg>{fondo !== 'nada' ? 'Ríos' : rios ? 'Lagos y ríos' : 'Lagos'}, de <a className="ml-1" href="https://www.openstreetmap.org/copyright" rel="noreferrer">OpenStreetMap</a></span>}
        </span>
        {i && capa && (
          <span className="mt-2 block">
            {i.descripcion} Cada color reúne una cantidad parecida de {NIVELES[nivel].varios}{capa.zona && ` de ${donde}: compara solo dentro del departamento`}. Fuente: <a href={i.enlace} rel="noreferrer">{i.fuente}</a>, {i.institucion}. {i.nota}
          </span>
        )}
        {avisos.map((t) => <span key={t} className="mt-2 block">{t}</span>)}
        {fondo === 'plano' && <span className="mt-2 block"><a href={base.enOsm()} rel="noreferrer">Ver este lugar en openstreetmap.org</a></span>}
        {creditos.map((c) => <span key={c} className="mt-2 block">{CREDITOS[c].texto} <a href={CREDITOS[c].enlace} rel="noreferrer">Fuente</a></span>)}
      </figcaption>
    </figure>
  )
}

export const Muestra = ({ color, texto, borde }: Color & { borde?: string }) => (
  <span className="flex items-center"><svg width="18" height="14" className="mr-1" aria-hidden><rect x="0.5" y="0.5" width="17" height="13" fill={color} className="stroke-tinta/40" style={borde ? { stroke: borde, strokeWidth: 2 } : undefined} /></svg>{texto}</span>
)
