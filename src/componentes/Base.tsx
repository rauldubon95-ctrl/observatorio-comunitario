import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { ALTO, ANCHO, useArchivo, type plano } from '../lib/dibujo.ts'
import { acomodar, cuadros, FONDOS, LETREROS, type Encima, type Fondo, type Fuerza, type Indice, type Letrero, type Lugar } from '../lib/fondos.ts'
import type { Vista } from './acercar.ts'
import { Opciones } from './ui.tsx'
import { Marcar } from './Zona.tsx'

/** Lo que la persona eligió. Lo que falta se decide según cuánto se haya acercado el mapa. */
export type Eleccion = { fondo?: Fondo; fuerza?: Fuerza; calles?: boolean; lugares?: boolean }
type Dibujo = Pick<ReturnType<typeof plano>, 'mundo' | 'tesela' | 'punto'>
type Caja = [number, number, number, number]

/** Acercamiento desde el que se escriben los nombres de cantones, caseríos y cerros. */
const CERCA = 8.9
/** La vista cuando el mapa se queda quieto. Mientras se mueve no se piden imágenes ni se acomodan nombres. */
function useQuieta(vista: Vista) {
  const [v, setV] = useState(vista)
  useEffect(() => { const t = setTimeout(() => setV(vista), 130); return () => clearTimeout(t) }, [vista])
  return v
}

/** El territorio debajo y encima de los datos: fondo, calles y nombres. Todo son archivos de este sitio. */
export function useBase(dibujo: Dibujo | null, vista: Vista, { inicial = {}, encima = [], hayColor, dentro }: { inicial?: Eleccion; encima?: Encima[]; hayColor: boolean; /** Se eligió un departamento, municipio o distrito. */ dentro: boolean }) {
  const [eleccion, setEleccion] = useState(inicial), quieta = useQuieta(vista), [pantalla, setPantalla] = useState(720), ojo = useRef<ResizeObserver>(undefined)
  const medir = useCallback((e: Element | null) => { ojo.current?.disconnect(); if (!e) return; ojo.current = new ResizeObserver(([x]) => { if (x!.contentRect.width) setPantalla(x!.contentRect.width) }); ojo.current.observe(e) }, [])
  const mundo = dibujo?.mundo ?? 1, denso = Math.log2((mundo * vista.k) / 512) >= CERCA
  // Al acercarse, aunque sea a un departamento, aparece el territorio: un color liso no lo deja ver.
  const cerca = dentro || vista.k > 1.35
  // Los recorridos de buses ya dibujan las calles por donde pasan: las dos capas juntas se confundirían.
  const fondo = eleccion.fondo ?? (cerca ? 'terreno' : 'nada'), fuerza: Fuerza = !hayColor ? 'nada' : (eleccion.fuerza ?? (fondo === 'nada' ? 'fuerte' : 'suave'))
  const calles = eleccion.calles ?? (cerca && fondo !== 'nada' && !encima.includes('rutas')), lugares = eleccion.lugares ?? (denso && fondo !== 'nada')
  const indice = useArchivo<Indice>(fondo !== 'nada' || calles || encima.length ? '/teselas/indice.json' : null), nombres = useArchivo<Lugar[]>(lugares ? '/geo/lugares.json' : null)

  const { k } = quieta, unidad = ANCHO / k / pantalla
  const imagenes = useMemo(() => {
    const margen = 0.2, w = ANCHO / k, h = ALTO / k, ventana: Caja = [quieta.x - w * margen, quieta.y - h * margen, w * (1 + 2 * margen), h * (1 + 2 * margen)]
    const de = (capa: string, nitidez?: number) => (indice && dibujo ? cuadros(indice, capa, dibujo.mundo, k, ventana, dibujo.tesela, nitidez) : [])
    const pintar = (c: ReturnType<typeof de>) => c.map((x) => <image key={x.archivo} href={x.archivo} x={x.x} y={x.y} width={x.lado + 0.4 / k} height={x.lado + 0.4 / k} preserveAspectRatio="none" />)
    // Debajo va el mismo fondo con menos detalle: pesa poco y evita huecos blancos mientras llega el bueno.
    const fino = fondo === 'nada' ? [] : de(fondo), grueso = fondo === 'nada' || k < 3 ? [] : de(fondo, 0.3).filter((x) => !fino.some((f) => f.archivo === x.archivo))
    return { abajo: <>{pintar(grueso)}{pintar(fino)}</>, arriba: <>{calles && <g>{pintar(de('calles', pantalla > 500 ? 2 : 1.4))}</g>}{encima.filter((c) => c !== 'calles').map((c) => <g key={c}>{pintar(de(c))}</g>)}</> }
  }, [indice, dibujo, fondo, calles, encima, quieta, k, pantalla])

  const puntos = useMemo<Letrero[]>(() => (dibujo && nombres ? nombres.map(([nombre, lon, lat, clase]) => { const [x, y] = dibujo.punto(lon, lat); return { nombre, x, y, clase } }).sort((a, b) => LETREROS[a.clase]!.orden - LETREROS[b.clase]!.orden) : []), [dibujo, nombres])
  /** Los nombres que caben. «ocupado» son las cajas de los rótulos que ya están puestos. */
  const letreros = useCallback((ocupado: Caja[]) => {
    if (!lugares || !dibujo) return null
    const z = Math.log2((dibujo.mundo * k * pantalla) / (512 * ANCHO)), claro = fondo === 'imagen'
    return acomodar(puntos, z, [quieta.x, quieta.y, ANCHO / k, ALTO / k], unidad, ocupado).map((l) => {
      const t = LETREROS[l.clase]!, tam = t.tamano * unidad, r = (l.clase === 1 ? 3.2 : l.clase === 2 ? 2.7 : 2) * unidad, monte = l.clase === 'v' || l.clase === 'c'
      return (
        <g key={`${l.nombre}${l.x}`}>
          {monte ? <path d={`M${l.x},${l.y - r * 1.7}L${l.x + r * 1.6},${l.y + r}L${l.x - r * 1.6},${l.y + r}Z`} className="fill-cerro stroke-white" strokeWidth={1.2} vectorEffect="non-scaling-stroke" /> : l.clase !== 'a' && <circle cx={l.x} cy={l.y} r={r} className="fill-white stroke-tinta" strokeWidth={1.4} vectorEffect="non-scaling-stroke" />}
          <text x={l.x + (l.clase === 'a' ? 0 : r + 3 * unidad)} y={l.y + tam * 0.35} fontSize={tam} strokeWidth={tam * (claro ? 0.34 : 0.28)} strokeLinejoin="round" paintOrder="stroke" textAnchor="start" className={`${t.clase} stroke-white/90`}>{l.nombre}</text>
        </g>
      )
    })
  }, [lugares, dibujo, puntos, quieta, k, pantalla, unidad, fondo])
  return { eleccion, cambiar: (x: Eleccion) => setEleccion((e) => ({ ...e, ...x })), fondo, fuerza, calles, lugares, unidad, quieta, medir, letreros, ...imagenes }
}
export type Base = ReturnType<typeof useBase>

/** Qué capas están puestas, anotado en el mapa: la lámina que se descarga cita sus fuentes sin volver a preguntar. */
export const anotar = (b: Base, encima: Encima[]) => ({ 'data-fondo': b.fondo, 'data-fuerza': b.fuerza, 'data-capas': [...(b.fondo === 'nada' ? [] : [b.fondo]), ...encima, ...(b.calles || b.lugares ? ['calles'] : [])].join(' ') })

const MUESTRAS: Record<Exclude<Fondo, 'nada'>, string> = { terreno: '/teselas/terreno/11/517/945.webp', imagen: '/teselas/imagen/11/517/945.webp', suelo: '/teselas/suelo/11/517/945.webp' }

/** El botón «Capas» y su panel: qué se ve debajo, cuánto tapa el color y qué va encima. */
export function Capas({ base, hayColor, children }: { base: Base; hayColor: boolean; children?: ReactNode }) {
  const [abierto, setAbierto] = useState(false), id = useId(), caja = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!abierto) return
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [abierto])
  return (
    <div ref={caja} className="relative z-20 shrink-0 print:hidden">
      <button type="button" aria-expanded={abierto} aria-controls={id} onClick={() => setAbierto(!abierto)} className="flex min-h-11 items-center gap-2 rounded-md border border-anil-5 bg-anil-5 px-3 font-semibold text-white hover:bg-anil-4 sm:min-h-9">
        <svg viewBox="0 0 20 20" width="18" height="18" className="fill-none stroke-current" strokeWidth={1.8} strokeLinejoin="round" aria-hidden><path d="M10 2.500L18 7l-8 4.500L2 7zM2.500 10.500L10 14.700l7.500-4.200M2.500 13.800L10 18l7.500-4.200" /></svg>Capas
      </button>
      {abierto && (
        <div id={id} role="group" aria-label="Capas del mapa" className="absolute top-full right-0 mt-1.5 w-[min(21rem,calc(100vw-2rem))] space-y-4 rounded-md border border-suave bg-white p-4 shadow-lg">
          <fieldset>
            <legend className="mb-1.5 font-semibold">Fondo</legend>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(FONDOS) as Fondo[]).map((f) => (
                <label key={f} className="block cursor-pointer overflow-hidden rounded-md border border-suave text-sm has-checked:border-anil-5 has-checked:ring-2 has-checked:ring-anil-5 has-focus-visible:outline-3 has-focus-visible:outline-maiz">
                  {f === 'nada' ? <span className="block h-14 bg-[linear-gradient(115deg,#fdf0c4_0_38%,#f2a65a_38%_66%,#a3231b_66%)]" aria-hidden /> : <img src={MUESTRAS[f]} alt="" className="h-14 w-full object-cover" loading="lazy" />}
                  <span className="flex min-h-9 items-center gap-1.5 px-2"><input type="radio" name={`${id}-fondo`} className="accent-anil-5" checked={base.fondo === f} onChange={() => base.cambiar({ fondo: f })} />{f === 'nada' && hayColor ? 'Solo el dato' : FONDOS[f]}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {hayColor && <Opciones nombre={`${id}-color`} leyenda="Color del dato" valores={{ fuerte: 'Fuerte', suave: 'Suave', nada: 'Sin color' }} valor={base.fuerza} cambiar={(v) => base.cambiar({ fuerza: v as Fuerza })} />}
          <fieldset><legend className="mb-0.5 font-semibold">Encima</legend>
            <Marcar texto="Calles y caminos" valor={base.calles} cambiar={(calles) => base.cambiar({ calles })} />
            <Marcar texto="Nombres de cantones, caseríos y cerros" valor={base.lugares} cambiar={(lugares) => base.cambiar({ lugares })} />
            {children}
          </fieldset>
          <button type="button" className="boton-normal w-full" onClick={() => setAbierto(false)}>Listo</button>
        </div>
      )}
    </div>
  )
}
