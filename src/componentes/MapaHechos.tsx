import { useMemo } from 'react'
import { TOPE, topeDe, useAcercar } from './acercar.ts'
import { anotar, Capas, useBase } from './Base.tsx'
import { Botones, Camino, lugarDe, Pista, useFoco } from './ControlesMapa.tsx'
import { avisosDe, CREDITOS } from '../lib/fondos.ts'
import { ALTO, ANCHO, plano, useArchivo, type Agua, type Topo } from '../lib/dibujo.ts'
import { NIVELES } from '../lib/capas.ts'
import { respaldoDe } from '../lib/historia.ts'
import { ruta, territorio } from '../lib/territorio.ts'
import type { FuenteHistorica, Hecho, Nivel } from '../lib/tipos.ts'
import { PAIS } from '../sitio.ts'

export const COLOR_RESPALDO = { 3: '#7f0d26', 2: '#cf5a3c', 1: '#f2c9a5' } as const
/** Los hechos que caen en el mismo punto se juntan en una sola marca. */
export const puntoDe = (h: Hecho) => (h.lon !== null ? `${h.lon},${h.lat}` : h.territorio && territorio(h.territorio)?.nivel === 3 ? h.territorio : null)

type Props = {
  hechos: Hecho[]; fuentes: FuenteHistorica[]; departamento: string; dibujado?: (svg: SVGSVGElement | null) => void
  /** El punto que se abrió. */ elegido: string; elegir: (punto: string) => void
  /** El departamento, municipio o distrito que se eligió, y con qué división se toca el mapa. */ escala: Nivel; lugar: string; elegirLugar: (codigo: string) => void
}
export function MapaHechos({ hechos, fuentes, departamento, elegido, elegir, escala, lugar, elegirLugar, dibujado }: Props) {
  const topo = useArchivo<Topo>('/geo/territorio.json'), aguas = useArchivo<Agua>('/geo/agua.json')
  const base = useMemo(() => {
    if (!topo) return null
    const p = plano(topo, departamento), distritos = new Map(p.zonas(3).map((z) => [z.codigo, { ...z, nombre: territorio(z.codigo)!.nombre }]))
    return { ...p, distritos, mayores: p.zonas(departamento ? 2 : 1), elegibles: p.zonas(escala), finas: p.linea(escala), bordes: p.linea(departamento ? 2 : 1) }
  }, [topo, departamento, escala])
  const marcas = useMemo(() => {
    const m = new Map<string, Hecho[]>()
    for (const h of hechos) { const k = puntoDe(h); if (k && (!departamento || (h.territorio && ruta(h.territorio)[1]?.codigo === departamento))) m.set(k, [...(m.get(k) ?? []), h]) }
    // Los puntos con más hechos van abajo, para no tapar a los demás.
    return [...m].map(([k, lista]) => ({ k, lista, respaldo: Math.max(...lista.map((h) => respaldoDe(h, fuentes))) as 1 | 2 | 3, exacto: lista[0]!.lon !== null })).sort((a, b) => b.lista.length - a.lista.length || a.respaldo - b.respaldo)
  }, [hechos, fuentes, departamento])
  const tope = base ? topeDe(base.mundo) : TOPE, { vista, viajar, pista, montar, bajar, mover, soltar, paso, seMovio } = useAcercar(departamento, tope), { k } = vista, { foco, contorno, enfocar } = useFoco(base?.silueta, viajar, vista, lugar)
  const debajo = useBase(base, vista, { hayColor: false, dentro: !!(foco || departamento) }), { fondo, aPie } = debajo, avisos = avisosDe(debajo, marcas.some((m) => !m.exacto)), foto = fondo === 'imagen' || fondo === 'suelo'
  if (!base) return <div className="aspect-[800/460] w-full animate-pulse bg-anil-0" aria-hidden />
  const agranda = (departamento ? 1.35 : 1) / k, fijo = { vectorEffect: 'non-scaling-stroke' as const }, cerca = k > 3, tamano = 12 / k
  return (
    <figure>
      <Camino departamento={departamento} foco={foco} enfocar={enfocar} ayuda={`Toque un ${NIVELES[escala].uno} para acercarse.`}><Capas base={debajo} hayColor={false} /></Camino>
      <div className="relative">
      <svg ref={(x) => { montar(x); debajo.medir(x); dibujado?.(x) }} {...anotar(debajo, [], avisos)} data-lugar={lugarDe(foco || departamento)} viewBox={[vista.x, vista.y, ANCHO / k, ALTO / k].join(' ')} className={`w-full ${k > 1 ? 'cursor-grab touch-none' : 'touch-pan-y'}`} role="img" aria-label={`Mapa de ${departamento ? territorio(departamento)!.nombre : PAIS.nombre} con ${marcas.length} lugares. Los mismos hechos están en la lista.`}
        onPointerDown={bajar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar} onPointerLeave={soltar}
        onClick={(e) => { const { c } = (e.target as SVGElement).dataset; if (c && !seMovio()) { elegirLugar(c === lugar ? '' : c); if (c === lugar && !foco) enfocar(c) } }}>
        <g data-debajo className="pointer-events-none">
          {base.fondo && fondo === 'nada' && <path d={base.fondo} className="fill-stone-100 stroke-stone-300" strokeWidth={0.6} />}
          {base.mayores.map((z) => <path key={z.codigo} d={z.d} fill="#eef1f8" />)}
          {debajo.abajo}
          {fondo !== 'nada' && (foco || departamento) && <path d={`${base.fondo || base.silueta(PAIS.codigo)!.d}${contorno ?? base.silueta(departamento)!.d}`} fill="#ffffff" fillOpacity={0.45} fillRule="evenodd" />}
          {debajo.arriba}
        </g>
        <path d={base.finas} className={`fill-none ${foto ? 'stroke-white/80' : cerca ? 'stroke-anil-3' : 'stroke-anil-2/50'}`} strokeWidth={cerca ? 0.9 : 0.5} {...fijo} />
        <path d={base.bordes} className={`fill-none ${foto ? 'stroke-white' : 'stroke-suave'}`} strokeWidth={foto ? 1.6 : 1.1} strokeLinejoin="round" {...fijo} />
        {fondo === 'nada' && aguas?.features.map((f, n) => { const d = base.trazo(f.geometry) ?? ''; return f.properties.t === 'lago' ? <path key={n} d={d} className="fill-sky-200" /> : <path key={n} d={d} className="fill-none stroke-sky-300" strokeWidth={departamento ? 1.35 : 1} {...fijo} /> })}
        <g className="fill-suave stroke-white font-semibold select-none" strokeWidth={tamano / 4} paintOrder="stroke" fontSize={tamano} textAnchor="middle">
          {!debajo.lugares && (cerca ? [...base.distritos.values()].filter((z) => z.nombre.length * tamano * 0.52 < z.ancho) : base.mayores.filter((z) => z.ancho * k > 60)).map((z) => <text key={z.codigo} x={z.centro[0]} y={z.centro[1]}>{territorio(z.codigo)!.nombre}</text>)}
        </g>
        {contorno && <><path d={contorno} className="fill-none stroke-white" strokeWidth={4.6} strokeLinejoin="round" {...fijo} /><path d={contorno} className="fill-none stroke-anil-4" strokeWidth={2.4} strokeLinejoin="round" {...fijo} /></>}
        <g className="pointer-events-none select-none">{debajo.letreros([])}</g>
        <g className="cursor-pointer fill-transparent">{base.elegibles.map((z) => <path key={z.codigo} d={z.d} data-c={z.codigo} />)}</g>
        {marcas.filter((m) => m.exacto || !aPie).map(({ k: punto, lista, respaldo, exacto }) => {
          const [x, y] = exacto ? base.punto(lista[0]!.lon!, lista[0]!.lat!) : base.distritos.get(punto)!.centro, r = (4.2 + 1.5 * Math.sqrt(lista.length - 1)) * agranda
          return (
            <g key={punto} className="cursor-pointer" onClick={() => { if (!seMovio()) elegir(punto === elegido ? '' : punto) }}>
              <title>{lista.length === 1 ? lista[0]!.nombre : `${lista.length} hechos: ${lista.map((h) => h.nombre).join(', ')}`}</title>
              <circle cx={x} cy={y} r={r + 5 / k} className="fill-transparent" />
              {exacto ? <circle cx={x} cy={y} r={r} fill={COLOR_RESPALDO[respaldo]} className="stroke-tinta" strokeWidth={punto === elegido ? 2.6 : 0.9} {...fijo} />
                : <path d={`M${x},${y - r * 1.3}L${x + r * 1.3},${y}L${x},${y + r * 1.3}L${x - r * 1.3},${y}Z`} fill={COLOR_RESPALDO[respaldo]} className="stroke-tinta" strokeWidth={punto === elegido ? 2.6 : 0.9} {...fijo} />}
              {lista.length > 1 && <text x={x} y={y + 3.6 / k} textAnchor="middle" fontSize={10.5 / k} data-claro={respaldo === 1 ? undefined : ''} data-oscuro={respaldo === 1 ? '' : undefined} className={`font-bold ${respaldo === 1 ? 'fill-tinta' : 'fill-white'}`}>{lista.length}</text>}
            </g>
          )
        })}
      </svg>
      <Botones k={k} tope={tope} paso={paso} todo={() => enfocar('')} />
      {pista && <Pista />}
      </div>
      <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-suave">
        {([[3, 'Investigación internacional'], [2, 'Informe oficial o académico'], [1, 'Solo recopilaciones']] as const).map(([n, t]) => <span key={n} className="flex items-center"><svg width="16" height="16" className="mr-1.5" aria-hidden><rect x="1" y="1" width="14" height="14" fill={COLOR_RESPALDO[n]} className="stroke-tinta" /></svg>{t}</span>)}
        <span className="flex items-center"><svg width="16" height="16" className="mr-1.5" aria-hidden><circle cx="8" cy="8" r="5.5" className="fill-white stroke-tinta" strokeWidth={1.3} /></svg>Ubicado por cantón o caserío</span>
        <span className="flex items-center"><svg width="16" height="16" className="mr-1.5" aria-hidden><rect x="4" y="4" width="8" height="8" transform="rotate(45 8 8)" className="fill-white stroke-tinta" strokeWidth={1.3} /></svg>Ubicado solo por distrito</span>
        <span>El número indica cuántos hechos hay en ese punto.</span>
        {avisos.map((t) => <span key={t} className="block w-full">{t}</span>)}
        {[...(fondo === 'nada' ? [] : [fondo]), ...(debajo.calles || debajo.lugares ? ['calles' as const] : [])].map((c) => <span key={c} className="block w-full">{CREDITOS[c].texto} <a href={CREDITOS[c].enlace} rel="noreferrer">Fuente</a></span>)}
      </figcaption>
    </figure>
  )
}
