import { useMemo } from 'react'
import { plano, useArchivo, type Agua, type Topo } from '../lib/dibujo.ts'
import { respaldoDe } from '../lib/historia.ts'
import { ruta, territorio } from '../lib/territorio.ts'
import type { FuenteHistorica, Hecho } from '../lib/tipos.ts'

export const COLOR_RESPALDO = { 3: '#7f0d26', 2: '#cf5a3c', 1: '#f2c9a5' } as const
/** Los hechos que caen en el mismo punto se juntan en una sola marca. */
export const puntoDe = (h: Hecho) => (h.lon !== null ? `${h.lon},${h.lat}` : h.territorio && territorio(h.territorio)?.nivel === 3 ? h.territorio : null)

export function MapaHechos({ hechos, fuentes, departamento, elegido, elegir, dibujado }: { dibujado?: (svg: SVGSVGElement | null) => void; hechos: Hecho[]; fuentes: FuenteHistorica[]; departamento: string; elegido: string; elegir: (punto: string) => void }) {
  const topo = useArchivo<Topo>('/geo/sv.json'), aguas = useArchivo<Agua>('/geo/agua.json')
  const base = useMemo(() => {
    if (!topo) return null
    const p = plano(topo, departamento), distritos = new Map(p.zonas(3).map((z) => [z.codigo, z]))
    return { ...p, distritos, mayores: p.zonas(departamento ? 2 : 1), finas: p.linea(3), bordes: p.linea(departamento ? 2 : 1) }
  }, [topo, departamento])
  const marcas = useMemo(() => {
    const m = new Map<string, Hecho[]>()
    for (const h of hechos) { const k = puntoDe(h); if (k && (!departamento || (h.territorio && ruta(h.territorio)[1]?.codigo === departamento))) m.set(k, [...(m.get(k) ?? []), h]) }
    // Los puntos con más hechos van abajo, para no tapar a los demás.
    return [...m].map(([k, lista]) => ({ k, lista, respaldo: Math.max(...lista.map((h) => respaldoDe(h, fuentes))) as 1 | 2 | 3, exacto: lista[0]!.lon !== null })).sort((a, b) => b.lista.length - a.lista.length || a.respaldo - b.respaldo)
  }, [hechos, fuentes, departamento])
  if (!base) return <div className="aspect-[800/460] w-full animate-pulse bg-anil-0" aria-hidden />
  const k = departamento ? 1.35 : 1
  return (
    <figure>
      <svg ref={dibujado} viewBox="0 0 800 460" className="w-full" role="img" aria-label={`Mapa de ${departamento ? territorio(departamento)!.nombre : 'El Salvador'} con ${marcas.length} lugares. Los mismos hechos están en la lista.`}>
        {base.fondo && <path d={base.fondo} className="fill-stone-100 stroke-stone-300" strokeWidth={0.6} />}
        {base.mayores.map((z) => <path key={z.codigo} d={z.d} fill="#eef1f8" />)}
        <path d={base.finas} className="fill-none stroke-anil-2/50" strokeWidth={0.5} />
        <path d={base.bordes} className="fill-none stroke-suave" strokeWidth={1.1} strokeLinejoin="round" />
        {aguas?.features.map((f, n) => { const d = base.trazo(f.geometry) ?? ''; return f.properties.t === 'lago' ? <path key={n} d={d} className="fill-sky-200" /> : <path key={n} d={d} className="fill-none stroke-sky-300" strokeWidth={k} /> })}
        <g className="fill-suave stroke-white font-semibold select-none" strokeWidth={3} paintOrder="stroke" fontSize={12} textAnchor="middle">
          {base.mayores.filter((z) => z.ancho > 60).map((z) => <text key={z.codigo} x={z.centro[0]} y={z.centro[1]}>{territorio(z.codigo)!.nombre}</text>)}
        </g>
        {marcas.map(({ k: punto, lista, respaldo, exacto }) => {
          const [x, y] = exacto ? base.punto(lista[0]!.lon!, lista[0]!.lat!) : base.distritos.get(punto)!.centro, r = (4.2 + 1.5 * Math.sqrt(lista.length - 1)) * k
          return (
            <g key={punto} className="cursor-pointer" onClick={() => elegir(punto === elegido ? '' : punto)}>
              <title>{lista.length === 1 ? lista[0]!.nombre : `${lista.length} hechos: ${lista.map((h) => h.nombre).join(', ')}`}</title>
              <circle cx={x} cy={y} r={r + 5} className="fill-transparent" />
              {exacto ? <circle cx={x} cy={y} r={r} fill={COLOR_RESPALDO[respaldo]} className="stroke-tinta" strokeWidth={punto === elegido ? 2.6 : 0.9} />
                : <path d={`M${x},${y - r * 1.3}L${x + r * 1.3},${y}L${x},${y + r * 1.3}L${x - r * 1.3},${y}Z`} fill={COLOR_RESPALDO[respaldo]} className="stroke-tinta" strokeWidth={punto === elegido ? 2.6 : 0.9} />}
              {lista.length > 1 && <text x={x} y={y + 3.6} textAnchor="middle" fontSize={10.5} data-claro={respaldo === 1 ? undefined : ''} data-oscuro={respaldo === 1 ? '' : undefined} className={`font-bold ${respaldo === 1 ? 'fill-tinta' : 'fill-white'}`}>{lista.length}</text>}
            </g>
          )
        })}
      </svg>
      <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-suave">
        {([[3, 'Investigación internacional'], [2, 'Informe oficial o académico'], [1, 'Solo recopilaciones']] as const).map(([n, t]) => <span key={n} className="flex items-center"><svg width="16" height="16" className="mr-1.5" aria-hidden><rect x="1" y="1" width="14" height="14" fill={COLOR_RESPALDO[n]} className="stroke-tinta" /></svg>{t}</span>)}
        <span className="flex items-center"><svg width="16" height="16" className="mr-1.5" aria-hidden><circle cx="8" cy="8" r="5.5" className="fill-white stroke-tinta" strokeWidth={1.3} /></svg>Ubicado por cantón o caserío</span>
        <span className="flex items-center"><svg width="16" height="16" className="mr-1.5" aria-hidden><rect x="4" y="4" width="8" height="8" transform="rotate(45 8 8)" className="fill-white stroke-tinta" strokeWidth={1.3} /></svg>Ubicado solo por distrito</span>
        <span>El número indica cuántos hechos hay en ese punto.</span>
      </figcaption>
    </figure>
  )
}
