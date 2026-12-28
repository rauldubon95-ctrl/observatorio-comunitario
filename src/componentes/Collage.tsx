import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { INDICE, plano, useArchivo, type Topo } from '../lib/dibujo.ts'
import { colorDeTema, hayCuadro, type Indice } from '../lib/fondos.ts'
import { nombreZona } from '../lib/territorio.ts'
import { GESTION, HOGARES, type CasoPrensa, type Publicacion } from '../lib/tipos.ts'
import { fechaCorta, mes } from './ui.tsx'

/** Un reporte de comunidad o un caso de prensa, con lo que ambos tienen en común. */
export type Entrada = Omit<Publicacion, 'periodo'> & { fecha: string; prensa?: CasoPrensa }
/** Una noticia lleva marca en el mapa si se sabe el cantón, la colonia o, al menos, el distrito. */
export const conMarca = (p: Entrada) => !!p.prensa && (p.prensa.lon !== null || p.nivel === 3)
/** Cuántas piezas se ven al llegar, y cuántas se agregan cada vez. */
const TANDA = 12

/** Un pedazo de nuestro plano de calles, con la marca de la noticia en el centro: unos diez kilómetros de ancho, para que se reconozca la zona sin señalar una casa. */
const Z = 12, LADO = 384
function Recorte({ lon, lat, color, indice }: { lon: number; lat: number; color: string; indice?: Indice }) {
  const n = 2 ** Z, x = ((lon + 180) / 360) * n, y = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n
  const desde = (c: number) => Math.floor(c - 0.85), tres = [0, 1, 2]
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden bg-anil-0">
      {indice && ['plano', 'calles'].map((capa) => tres.flatMap((i) => tres.map((j) => [desde(x) + i, desde(y) + j] as const)).filter(([a, b]) => hayCuadro(indice, capa, Z, a, b)).map(([a, b]) => (
        <img key={`${capa}${a}${b}`} src={`/teselas/${capa}/${Z}/${a}/${b}.webp`} alt="" loading="lazy" decoding="async" width={LADO} height={LADO} className="absolute max-w-none" style={{ left: `calc(50% + ${Math.round((a - x) * LADO)}px)`, top: `calc(50% + ${Math.round((b - y) * LADO)}px)` }} />
      )))}
      <span className="absolute top-1/2 left-1/2 size-4 -translate-1/2 rounded-xs outline-3 outline-white" style={{ backgroundColor: color }} />
    </div>
  )
}
/** La forma del distrito, municipio o departamento, cuando no se sabe nada más preciso. */
const Silueta = ({ de, color }: { de: ReturnType<ReturnType<typeof plano>['silueta']>; color: string }) => {
  if (!de) return null
  const [[a, b], [c, d]] = de.caja
  return <svg aria-hidden viewBox={`${a} ${b} ${c - a} ${d - b}`} className="pointer-events-none absolute inset-0 size-full p-4"><path d={de.d} fill={color} fillOpacity={0.17} /></svg>
}

/** Cada pieza ocupa un espacio distinto según lo que se sabe del lugar. La más grande es la primera que tiene un punto en el mapa. */
type Forma = 'grande' | 'ancha' | 'alta' | 'chica'
const ESPACIO: Record<Forma, string> = { grande: 'sm:col-span-2 lg:row-span-2', ancha: 'sm:col-span-2', alta: 'lg:row-span-2', chica: '' }
const LINEAS: Record<Forma, string> = { grande: 'line-clamp-6 sm:text-lg', ancha: 'line-clamp-5', alta: 'line-clamp-8', chica: 'line-clamp-5' }

function Pieza({ p, tema, forma, indice, silueta, ver }: { p: Entrada; tema: string; forma: Forma; indice?: Indice; silueta: ReturnType<ReturnType<typeof plano>['silueta']>; ver?: () => void }) {
  const color = colorDeTema(p.categoria), nota = p.prensa, punto = nota && nota.lon !== null && nota.lat !== null ? { lon: nota.lon, lat: nota.lat } : undefined
  const situacion = [p.hogares !== 'no_se' && HOGARES[p.hogares], p.gestion !== 'sin_gestion' && GESTION[p.gestion]].filter(Boolean).join('. ')
  return (
    <article className={`relative flex h-full flex-col ${forma === 'ancha' ? 'sm:flex-row' : ''}`} style={{ backgroundColor: `${color}14` }}>
      {punto ? <div className={`relative shrink-0 ${forma === 'ancha' ? 'h-36 sm:h-auto sm:w-2/5' : forma === 'grande' ? 'h-48 lg:h-auto lg:min-h-56 lg:flex-1' : 'h-36 lg:h-auto lg:min-h-36 lg:flex-1'}`}><Recorte {...punto} color={color} indice={indice} /></div>
        : <Silueta de={silueta} color={color} />}
      <div className={`relative flex min-w-0 flex-1 flex-col p-4 ${punto && forma !== 'ancha' ? 'lg:flex-none' : ''}`}>
        <p className="flex items-center gap-1.5 text-sm font-semibold"><span aria-hidden className="size-3 shrink-0 rounded-xs" style={{ backgroundColor: color }} />{tema}</p>
        <h3 className={`mt-1.5 ${forma === 'grande' ? 'sm:text-2xl' : ''}`}><Link to={`/publicacion/${p.codigo}`} className="text-tinta decoration-anil-2 hover:decoration-anil-5">{nota?.lugar || nombreZona(p.territorio)}</Link></h3>
        <p className="mt-1 text-sm text-suave">{nota?.lugar && `${nombreZona(p.territorio)}, `}{nota ? fechaCorta(p.fecha) : mes(p.fecha)}</p>
        <p className={`mt-2 ${LINEAS[forma]}`}>{p.resumen}</p>
        {situacion && <p className="mt-2 text-sm text-suave">{situacion}.</p>}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 pt-2 text-sm">
          {nota ? <a href={nota.enlace} rel="noreferrer" className="inline-flex min-h-11 items-center">{nota.medio}</a> : <span className="inline-flex min-h-11 items-center text-suave">Reporte de una comunidad</span>}
          {ver && <button type="button" className="min-h-11 font-semibold text-anil-4 underline underline-offset-3" onClick={ver}>Ver en el mapa</button>}
        </div>
      </div>
    </article>
  )
}

/** Las publicaciones como un mosaico: se ve de un vistazo de qué trata cada una y dónde queda. */
export function Collage({ lista, temas, ver }: { lista: Entrada[]; temas: Map<string, string>; /** Lleva el mapa hasta esa noticia. */ ver: (p: Entrada) => void }) {
  const topo = useArchivo<Topo>('/geo/sv.json'), indice = useArchivo<Indice>(INDICE), piezas = useRef<HTMLUListElement>(null), [cuantas, setCuantas] = useState(TANDA)
  const pais = useMemo(() => (topo ? plano(topo, '') : undefined), [topo])
  const visibles = useMemo(() => {
    let conPlano = 0
    return lista.slice(0, cuantas).map((p) => {
      const punto = !!p.prensa && p.prensa.lon !== null, forma: Forma = !punto ? 'chica' : !conPlano++ ? 'grande' : conPlano % 2 ? 'alta' : 'ancha'
      return { p, forma, silueta: punto ? null : (pais?.silueta(p.territorio) ?? null) }
    })
  }, [lista, cuantas, pais])
  const faltan = lista.length - visibles.length
  // El botón ocupa lo que sobra de la última fila, para que el mosaico cierre parejo: en cuatro columnas y en dos.
  const llenas = (medidas: Record<Forma, number>) => visibles.reduce((n, v) => n + medidas[v.forma], 0), cierre = `${['sm:col-span-2', ''][llenas({ grande: 2, ancha: 2, alta: 1, chica: 1 }) % 2]} ${['lg:col-span-4', 'lg:col-span-3', 'lg:col-span-2', 'lg:col-span-1'][llenas({ grande: 4, ancha: 2, alta: 2, chica: 1 }) % 4]}`
  const mas = () => {
    const primera = visibles.length
    setCuantas(primera + TANDA)
    // Quien usa el teclado sigue en la primera pieza nueva, no al final de todas.
    requestAnimationFrame(() => piezas.current?.children[primera]?.querySelector('a')?.focus({ preventScroll: true }))
  }
  return (
    <ul ref={piezas} className="mt-5 grid grid-flow-dense auto-rows-[minmax(13rem,auto)] gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
      {visibles.map(({ p, forma, silueta }): ReactNode => <li key={p.codigo} className={ESPACIO[forma]}><Pieza p={p} tema={temas.get(p.categoria) ?? ''} forma={forma} indice={indice} silueta={silueta} ver={conMarca(p) ? () => ver(p) : undefined} /></li>)}
      {faltan > 0 && <li className={cierre}><button type="button" onClick={mas} className="flex size-full min-h-24 flex-col items-start justify-end bg-anil-5 p-4 text-left text-white hover:bg-anil-4"><span className="text-xl font-bold underline decoration-maiz decoration-3 underline-offset-4">Ver {Math.min(TANDA, faltan)} más</span><span className="mt-1 text-sm">{faltan === 1 ? 'Falta 1' : `Faltan ${faltan}`} de {lista.length}</span></button></li>}
    </ul>
  )
}
