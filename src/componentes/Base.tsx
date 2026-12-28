import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { ALTO, ANCHO, cargar, INDICE, useArchivo, type plano } from '../lib/dibujo.ts'
import { acomodar, cuadros, FONDOS, LETREROS, type Encima, type Fondo, type Fuerza, type Indice, type Letrero, type Lugar } from '../lib/fondos.ts'
import { cargarLetra } from '../lib/lienzo.ts'
import { CASAS_DESDE, dibujarVias, enPantalla, entornoEnPantalla, PUBLICOS_DESDE, VIAS_DESDE, type Casas, type Vias } from '../lib/vias.ts'
import { A_PIE, medida, metros, type Vista } from './acercar.ts'
import { Opciones } from './ui.tsx'
import { Marcar } from './Zona.tsx'

/** Lo que la persona eligió. Lo que falta se decide según cuánto se haya acercado el mapa. */
export type Eleccion = { fondo?: Fondo; fuerza?: Fuerza; calles?: boolean; lugares?: boolean }
type Dibujo = Pick<ReturnType<typeof plano>, 'mundo' | 'tesela' | 'punto' | 'coordenada'>
type Caja = [number, number, number, number]

/** Acercamiento desde el que se escriben los nombres de cantones, caseríos y cerros. */
const CERCA = 8.9
/** La vista cuando el mapa se queda quieto. Mientras se mueve no se piden imágenes ni se acomodan nombres. */
function useQuieta(vista: Vista) {
  const [v, setV] = useState(vista)
  useEffect(() => { const t = setTimeout(() => setV(vista), 130); return () => clearTimeout(t) }, [vista])
  return v
}

/** Cuánto se ve de más a cada lado del dibujo, como parte de su ancho y de su alto. */
type Orilla = { x: number; y: number }
const SIN_ORILLA: Orilla = { x: 0, y: 0 }
/** Todo lo que se ve en el cuadro, con un margen si se pide. */
const seVe = ({ k, x, y }: Vista, o: Orilla, margen = 0): Caja => { const w = ANCHO / k, h = ALTO / k, a = o.x + margen, b = o.y + margen; return [x - w * a, y - h * b, w * (1 + 2 * a), h * (1 + 2 * b)] }

type Trazado = { archivo: string; mundo: number; x: number; y: number; ancho: number; alto: number }
/** Los nombres del país con su lugar en el dibujo. Los mapitas comparten el mismo dibujo: se calculan una vez. */
const yaPuestos = new WeakMap<Dibujo, { nombres: Lugar[]; letreros: Letrero[] }>()
const letrerosDe = (dibujo: Dibujo, nombres: Lugar[]) => {
  let x = yaPuestos.get(dibujo)
  if (x?.nombres !== nombres) yaPuestos.set(dibujo, (x = { nombres, letreros: nombres.map(([nombre, lon, lat, clase]) => { const [a, b] = dibujo.punto(lon, lat); return { nombre, x: a, y: b, clase } }).sort((a, b) => LETREROS[a.clase]!.orden - LETREROS[b.clase]!.orden) }))
  return x!.letreros
}

/** Las calles de cerca, dibujadas para lo que se está viendo y un poco más. Mientras se mueve el mapa sigue el dibujo anterior. */
function useVias(pedir: boolean, dibujo: Dibujo | null, indice: Indice | undefined, vista: Vista, orilla: Orilla, pantalla: number, ocupado: (ventana: Caja) => Caja[], /** Con el plano se dibujan también las casas, los ríos y los lugares públicos. */ conCasas: boolean, /** Sobre la foto de satélite las calles van finas, para no taparla. */ sobreFoto: boolean) {
  const [trazados, setTrazados] = useState<Trazado[]>([]), vigentes = useRef<Trazado[]>([])
  const poner = useCallback((t: Trazado[]) => { for (const v of vigentes.current) if (!t.includes(v)) URL.revokeObjectURL(v.archivo); vigentes.current = t; setTrazados(t) }, [])
  useEffect(() => () => { for (const v of vigentes.current) URL.revokeObjectURL(v.archivo); vigentes.current = [] }, [])
  useEffect(() => {
    if (!pedir || !dibujo || !indice) { if (vigentes.current.length) poner([]); return }
    let sigue = true
    const { k } = vista, ventana = seVe(vista, orilla, 0.2), [x, y, ancho, alto] = ventana, [vx, vy, vw, vh] = seVe(vista, orilla), unidad = ANCHO / k / pantalla
    void (async () => {
      const z = Math.log2((dibujo.mundo * k * pantalla) / (512 * ANCHO)), de = (capa: string) => cuadros(indice, capa, dibujo.mundo, k, ventana, dibujo.tesela)
      const [celdas, casas] = await Promise.all([Promise.all(de('vias').map(async (cuadro) => ({ cuadro, vias: await cargar<Vias>(cuadro.archivo).catch((): Vias => ({ n: [], v: [] })) }))),
        conCasas && z >= CASAS_DESDE ? Promise.all(de('casas').map(async (cuadro) => ({ cuadro, casas: await cargar<Casas>(cuadro.archivo).catch((): Casas => ({ c: [], r: [], l: [] })) }))) : undefined, cargarLetra()])
      if (!sigue) return
      const a = ancho / unidad, b = alto / unidad
      // Al doble de la pantalla, para que se lea nítido y sirva para descargar, sin pasar de 5 millones de puntos.
      const densidad = Math.min(Math.max(2, devicePixelRatio, 1400 / pantalla), Math.sqrt(5e6 / (a * b)))
      const lienzo = dibujarVias(enPantalla(celdas, ventana, unidad), a, b, z, densidad, [(vx - x) / unidad, (vy - y) / unidad, vw / unidad, vh / unidad], ocupado(ventana).map(([m, n, o, p]) => [(m - x) / unidad, (n - y) / unidad, (o - m) / unidad, (p - n) / unidad]), casas && entornoEnPantalla(casas, ventana, unidad), sobreFoto)
      lienzo.toBlob((blob) => { if (sigue && blob) poner([...vigentes.current.slice(-1), { archivo: URL.createObjectURL(blob), mundo: dibujo.mundo, x, y, ancho, alto }]) })
    })()
    return () => { sigue = false }
  }, [pedir, dibujo, indice, vista, orilla, pantalla, ocupado, poner, conCasas, sobreFoto])
  // El dibujo anterior se quita cuando el nuevo ya se ve, para que no parpadee.
  return pedir ? trazados.filter((t) => t.mundo === dibujo?.mundo).map((t, n) => <image key={t.archivo} href={t.archivo} x={t.x} y={t.y} width={t.ancho} height={t.alto} preserveAspectRatio="none" data-vias onLoad={() => { if (n && vigentes.current.at(-1) === t) poner([t]) }} />) : []
}

/** El territorio debajo y encima de los datos: fondo, calles y nombres. Todo son archivos de este sitio. */
export function useBase(dibujo: Dibujo | null, vista: Vista, { inicial = {}, encima = [], hayColor, dentro }: { inicial?: Eleccion; encima?: Encima[]; hayColor: boolean; /** Se eligió un departamento, municipio o distrito. */ dentro: boolean }) {
  const [eleccion, setEleccion] = useState(inicial), quieta = useQuieta(vista), [{ pantalla, orilla }, setMide] = useState({ pantalla: 720, orilla: SIN_ORILLA }), ojo = useRef<ResizeObserver>(undefined)
  const medir = useCallback((e: Element | null) => { ojo.current?.disconnect(); if (!e) return; ojo.current = new ResizeObserver(([x]) => {
    const { width, height } = x!.contentRect
    if (!width) return
    const { s, dx, dy } = medida(width, height), pantalla = s * ANCHO, orilla = { x: dx / pantalla, y: dy / (s * ALTO) }
    // Un cuadro con la forma del dibujo da orillas de menos de un punto: se cuentan como ninguna.
    const nueva = orilla.x < 0.005 && orilla.y < 0.005 ? SIN_ORILLA : orilla
    // Si mide lo mismo se deja como estaba: un valor nuevo cada vez volvería a dibujar las calles sin parar.
    setMide((m) => (m.pantalla === pantalla && m.orilla.x === nueva.x && m.orilla.y === nueva.y ? m : { pantalla, orilla: nueva }))
  }); ojo.current.observe(e) }, [])
  const mundo = dibujo?.mundo ?? 1, denso = Math.log2((mundo * vista.k) / 512) >= CERCA
  // Al acercarse, aunque sea a un departamento, aparece el territorio: un color liso no lo deja ver.
  const cerca = dentro || vista.k > 1.35
  // Los recorridos de buses ya dibujan las calles por donde pasan: las dos capas juntas se confundirían.
  const fondo = eleccion.fondo ?? (cerca ? 'terreno' : 'nada'), esPlano = fondo === 'plano'
  // Quien pone el plano quiere ver calles: el color del dato se quita, y se puede volver a poner en el mismo panel.
  const fuerza: Fuerza = !hayColor ? 'nada' : (eleccion.fuerza ?? (fondo === 'nada' ? 'fuerte' : esPlano ? 'nada' : 'suave'))
  const z = Math.log2((mundo * quieta.k * pantalla) / (512 * ANCHO)), alMetro = metros(mundo, quieta.k), deCalle = z >= VIAS_DESDE
  const calles = eleccion.calles ?? (esPlano || cerca && fondo !== 'nada' && (deCalle || !encima.includes('rutas'))), lugares = eleccion.lugares ?? (denso && fondo !== 'nada')
  const indice = useArchivo<Indice>(fondo !== 'nada' || calles || encima.length ? INDICE : null), nombres = useArchivo<Lugar[]>(lugares ? '/geo/lugares.json' : null)

  const { k } = quieta, unidad = ANCHO / k / pantalla
  const puntos = useMemo<Letrero[]>(() => (dibujo && nombres ? letrerosDe(dibujo, nombres) : []), [dibujo, nombres])
  /** Donde van los nombres de lugares, para que el de una calle no los tape. */
  const ocupado = useCallback((v: Caja) => (lugares ? acomodar(puntos, z, v, unidad).map((l): Caja => { const t = LETREROS[l.clase]!; return [l.x - 8 * unidad, l.y - t.tamano * 0.7 * unidad, l.x + (l.nombre.length * t.tamano * 0.56 + 12) * unidad, l.y + t.tamano * 0.7 * unidad] }) : []), [lugares, puntos, z, unidad])
  const vias = useVias(calles && deCalle, dibujo, indice, quieta, orilla, pantalla, ocupado, esPlano, fondo === 'imagen'), hayVias = vias.length > 0
  const imagenes = useMemo(() => {
    const ventana = seVe(quieta, orilla, 0.2)
    const de = (capa: string, nitidez?: number) => (indice && dibujo ? cuadros(indice, capa, dibujo.mundo, k, ventana, dibujo.tesela, nitidez) : [])
    const pintar = (c: ReturnType<typeof de>) => c.map((x) => <image key={x.archivo} href={x.archivo} x={x.x} y={x.y} width={x.lado + 0.4 / k} height={x.lado + 0.4 / k} preserveAspectRatio="none" />)
    // Debajo va el mismo fondo con menos detalle: pesa poco y evita huecos blancos mientras llega el bueno.
    const debajo = esPlano && hayVias && z >= CASAS_DESDE ? 'llano' : fondo, fino = fondo === 'nada' ? [] : de(debajo), grueso = fondo === 'nada' || k < 3 || debajo === 'llano' ? [] : de(fondo, 0.3).filter((x) => !fino.some((f) => f.archivo === x.archivo))
    return { abajo: <>{pintar(grueso)}{pintar(fino)}</>, arriba: <>{calles && !hayVias && <g>{pintar(de('calles', pantalla > 500 ? 2 : 1.4))}</g>}{encima.filter((c) => c !== 'calles').map((c) => <g key={c}>{pintar(de(c))}</g>)}</> }
  }, [indice, dibujo, fondo, esPlano, z, calles, hayVias, encima, quieta, orilla, k, pantalla])

  /** Los nombres que caben. «ocupado» son las cajas de los rótulos que ya están puestos. */
  const letreros = useCallback((ocupado: Caja[]) => {
    if (!lugares || !dibujo) return null
    const claro = fondo === 'imagen'
    return acomodar(puntos, z, seVe(quieta, orilla), unidad, ocupado).map((l) => {
      const t = LETREROS[l.clase]!, tam = t.tamano * unidad, r = (l.clase === 1 ? 3.2 : l.clase === 2 ? 2.7 : 2) * unidad, monte = l.clase === 'v' || l.clase === 'c'
      return (
        <g key={`${l.nombre}${l.x}`}>
          {monte ? <path d={`M${l.x},${l.y - r * 1.7}L${l.x + r * 1.6},${l.y + r}L${l.x - r * 1.6},${l.y + r}Z`} className="fill-cerro stroke-white" strokeWidth={1.2} vectorEffect="non-scaling-stroke" /> : l.clase !== 'a' && <circle cx={l.x} cy={l.y} r={r} className="fill-white stroke-tinta" strokeWidth={1.4} vectorEffect="non-scaling-stroke" />}
          <text x={l.x + (l.clase === 'a' ? 0 : r + 3 * unidad)} y={l.y + tam * 0.35} fontSize={tam} strokeWidth={tam * (claro ? 0.34 : 0.28)} strokeLinejoin="round" paintOrder="stroke" textAnchor="start" className={`${t.clase} stroke-white/90`}>{l.nombre}</text>
        </g>
      )
    })
  }, [lugares, dibujo, puntos, quieta, orilla, z, unidad, fondo])
  /** El mismo lugar en el sitio de OpenStreetMap, por si la persona quiere ver más o corregir algo. */
  const enOsm = () => { const [lon, lat] = dibujo!.coordenada(quieta.x + ANCHO / k / 2, quieta.y + ALTO / k / 2); return `https://www.openstreetmap.org/#map=${Math.min(19, Math.round(z + 1))}/${lat.toFixed(4)}/${lon.toFixed(4)}` }
  return { eleccion, enOsm, /** Ya se escriben los lugares públicos. */ publicos: esPlano && hayVias && z >= PUBLICOS_DESDE, cambiar: (x: Eleccion) => setEleccion((e) => ({ ...e, ...x })), fondo, fuerza, calles, lugares, unidad, quieta, /** Todo lo que se ve, también a los lados del dibujo. */ visible: useMemo(() => seVe(quieta, orilla), [quieta, orilla]), medir, letreros, abajo: imagenes.abajo, /** Las calles de cerca van sobre las demás capas, que a esa distancia ya son manchas. */ arriba: <>{imagenes.arriba}{vias}</>, /** Se ven las casas de una zona, no un distrito. */ aPie: alMetro < A_PIE, aviso: alMetro < A_PIE * 2 }
}
export type Base = ReturnType<typeof useBase>

/** Qué capas están puestas, anotado en el mapa: la lámina que se descarga cita sus fuentes sin volver a preguntar. */
export const anotar = (b: Base, encima: Encima[], avisos: string[]) => ({ 'data-avisos': avisos.join('\n') || undefined, 'data-fondo': b.fondo, 'data-fuerza': b.fuerza, 'data-capas': [...(b.fondo === 'nada' ? [] : [b.fondo]), ...encima, ...(b.calles || b.lugares ? ['calles'] : [])].join(' ') })

const MUESTRAS: Record<Exclude<Fondo, 'nada'>, string> = { plano: '/teselas/muestra-plano.webp', terreno: '/teselas/terreno/11/517/945.webp', imagen: '/teselas/imagen/11/517/945.webp', suelo: '/teselas/suelo/11/517/945.webp' }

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
