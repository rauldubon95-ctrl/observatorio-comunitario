import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ALTO, ANCHO, plano, type Topo, useArchivo } from '../lib/dibujo.ts'
import { CREDITOS, type Fondo } from '../lib/fondos.ts'
import { nombreZona, territorio } from '../lib/territorio.ts'
import { A_PIE, alrededor, encuadre, medida, metros, topeDe, useAcercar, type Vista } from './acercar.ts'
import { useBase } from './Base.tsx'
import { PAIS } from '../sitio.ts'

export type Pais = ReturnType<typeof plano>
/** El país dibujado una sola vez para todos los mapitas de la página. */
export const usePais = () => { const topo = useArchivo<Topo>('/geo/territorio.json'); return useMemo(() => (topo ? paisDe(topo) : undefined), [topo]) }
const dibujados = new WeakMap<Topo, Pais>()
const paisDe = (t: Topo) => { let p = dibujados.get(t); if (!p) dibujados.set(t, (p = plano(t, ''))); return p }

export type Sitio = { /** Para reconocerlo. */ codigo: string; titulo: string; territorio: string; color: string; punto?: { lon: number; lat: number } }
/** Lo que se veía en el mapita: al abrirlo en grande sigue igual. */
export type Viendo = { fondo: Fondo; vista: Vista }
/** Con cuántos metros de ancho empieza, y cuántos se ven al acercarse todo. Más cerca, el punto parecería señalar una casa. */
const AL_LLEGAR = 9000, LO_MAS_CERCA = 900
/** El círculo que reemplaza a la marca de cerca, en metros. Es una referencia: nadie midió la zona. */
const CIRCULO = 250
const REDONDOS = [100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000]

/** Una línea con una distancia redonda, para saber qué tan lejos queda una cosa de otra. */
function Escala({ porPixel, cabe }: { porPixel: number; cabe: number }) {
  const largo = REDONDOS.findLast((m) => m / porPixel <= cabe) ?? REDONDOS[0]!
  return (
    <span className="flex flex-col items-end text-xs leading-tight font-semibold text-tinta [text-shadow:0_0_3px_#fff,0_0_3px_#fff,0_0_2px_#fff]">
      {largo < 1000 ? `${largo} m` : `${largo / 1000} km`}
      <span aria-hidden className="h-1.5 border-x-2 border-b-2 border-tinta shadow-[0_1px_0_#fff]" style={{ width: largo / porPixel }} />
    </span>
  )
}
/** En qué parte del país queda lo que se está viendo. */
const Donde = ({ pais, vista }: { pais: Pais; vista: Vista }) => {
  const contorno = useMemo(() => pais.silueta(PAIS.codigo)!.d, [pais]), x = vista.x + ANCHO / vista.k / 2, y = vista.y + ALTO / vista.k / 2, w = Math.max(26, ANCHO / vista.k), h = Math.max(20, ALTO / vista.k)
  return <svg aria-hidden viewBox="0 0 800 460" className="w-24 rounded-sm border border-suave bg-white/90 sm:w-32"><path d={contorno} className="fill-anil-1 stroke-tinta" strokeWidth={5} /><rect x={x - w / 2} y={y - h / 2} width={w} height={h} className="fill-alerta/40 stroke-alerta" strokeWidth={9} /></svg>
}

const BOTON = 'flex size-10 items-center justify-center rounded-md border border-suave bg-white text-xl font-bold text-tinta shadow-sm hover:bg-anil-0 disabled:text-suave/50 sm:size-8'

/** Un mapa pequeño que funciona: se mueve, se acerca y cambia entre calles y satélite. Todo sale de los archivos de este sitio. */
export function MapaLugar({ pais, sitio, grande = false, viendo, ampliar, className = '' }: { pais: Pais; sitio: Sitio; /** Ocupa casi toda la pantalla: lleva más ayudas para orientarse. */ grande?: boolean; viendo?: Viendo; /** Lo abre en grande. */ ampliar?: (v: Viendo) => void; className?: string }) {
  const zona = useMemo(() => pais.silueta(sitio.territorio), [pais, sitio.territorio]), punto = useMemo(() => (sitio.punto ? pais.punto(sitio.punto.lon, sitio.punto.lat) : undefined), [pais, sitio.punto])
  const inicio = useMemo(() => (punto ? alrededor(pais.mundo, punto, AL_LLEGAR) : encuadre(zona!.caja, 1.3)), [pais, punto, zona]), tope = Math.round((topeDe(pais.mundo) * 300) / LO_MAS_CERCA)
  const { vista, viajar, montar, bajar, mover, soltar, paso } = useAcercar(sitio.codigo, tope, viendo?.vista ?? inicio), { k } = vista
  const base = useBase(pais, vista, { inicial: { fondo: viendo?.fondo ?? 'plano', calles: true, lugares: true }, hayColor: false, dentro: true }), foto = base.fondo === 'imagen', cerca = metros(pais.mundo, k) < A_PIE
  const [caja, setCaja] = useState({ ancho: 300, s: 0.375 }), marco = useRef<HTMLDivElement>(null)
  useEffect(() => { const o = new ResizeObserver(([e]) => { const { width, height } = e!.contentRect; if (width) setCaja({ ancho: width, s: medida(width, height).s }) }); o.observe(marco.current!); return () => o.disconnect() }, [])
  const px = 1 / (k * caja.s), lado = (grande ? 9 : 7) * px, radio = CIRCULO / (metros(pais.mundo, k) / (ANCHO / k)), nombre = `Mapa de ${sitio.titulo}, ${nombreZona(sitio.territorio)}`
  return (
    <div ref={marco} role="group" aria-label={nombre} className={`relative overflow-hidden bg-anil-0 ${className}`}>
      {/* En la página, un dedo sigue desplazando la página y dos dedos mueven el mapa. En grande, basta con uno. */}
      <svg ref={(e) => { montar(e); base.medir(e) }} role="img" aria-label={`${nombre}, sobre ${foto ? 'imagen de satélite' : 'plano de calles'}`} viewBox={[vista.x, vista.y, ANCHO / k, ALTO / k].join(' ')} className={`absolute inset-0 size-full cursor-grab active:cursor-grabbing ${grande ? 'touch-none' : 'touch-pan-y'}`}
        onPointerDown={bajar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar} onDoubleClick={() => paso(2)}>
        <g className="pointer-events-none">
          {base.abajo}{base.arriba}
          {zona && <><path d={zona.d} className="fill-none stroke-white/80" strokeWidth={3.5} vectorEffect="non-scaling-stroke" /><path d={zona.d} className={`fill-none ${punto ? 'stroke-tinta/60' : 'stroke-tinta'}`} strokeWidth={punto ? 1.2 : 2} strokeDasharray={punto ? '6 4' : undefined} vectorEffect="non-scaling-stroke" /></>}
          <g className="select-none">{base.letreros(punto ? [[punto[0] - lado * 1.6, punto[1] - lado * 1.6, punto[0] + lado * 1.6, punto[1] + lado * 1.6]] : [])}</g>
          {punto && (cerca
            ? <><circle cx={punto[0]} cy={punto[1]} r={radio} fill={sitio.color} fillOpacity={0.12} stroke="#ffffff" strokeWidth={5} vectorEffect="non-scaling-stroke" /><circle cx={punto[0]} cy={punto[1]} r={radio} fill="none" stroke={sitio.color} strokeWidth={2.5} strokeDasharray="7 5" vectorEffect="non-scaling-stroke" /></>
            : <rect x={punto[0] - lado} y={punto[1] - lado} width={lado * 2} height={lado * 2} rx={lado * 0.3} fill={sitio.color} stroke="#ffffff" strokeWidth={6} paintOrder="stroke" vectorEffect="non-scaling-stroke" />)}
        </g>
      </svg>
      <div className="absolute top-2 right-2 flex flex-col gap-1">
        <button type="button" className={BOTON} aria-label="Acercar" disabled={k >= tope} onClick={() => paso(2)}>+</button>
        <button type="button" className={BOTON} aria-label="Alejar" disabled={k <= 1} onClick={() => paso(1 / 2)}>−</button>
        {grande && <button type="button" className={BOTON} aria-label="Volver al lugar de la noticia" onClick={() => viajar(inicio)}><svg viewBox="0 0 16 16" width="16" height="16" className="fill-none stroke-current" strokeWidth={2} aria-hidden><circle cx="8" cy="8" r="4" /><path d="M8 1v4M8 11v4M1 8h4M11 8h4" /></svg></button>}
      </div>
      <div className="absolute top-2 left-2 flex flex-col items-start gap-1.5">
        {ampliar && <button type="button" className={BOTON} aria-label="Ver el mapa en grande" onClick={() => ampliar({ fondo: base.fondo, vista })}><svg viewBox="0 0 16 16" width="16" height="16" className="fill-none stroke-current" strokeWidth={2} aria-hidden><path d="M10 2h4v4M14 2 9 7M6 14H2v-4M2 14l5-5" /></svg></button>}
        {grande && <Donde pais={pais} vista={vista} />}
      </div>
      <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-end justify-between gap-2">
        <fieldset className="pointer-events-auto flex overflow-hidden rounded-md border border-suave bg-white text-sm font-semibold shadow-sm">
          <legend className="sr-only">Qué se ve en el mapa</legend>
          {([['plano', 'Calles'], ['imagen', 'Satélite']] as const).map(([f, texto]) => <label key={f} className="flex min-h-10 cursor-pointer items-center px-2.5 has-checked:bg-anil-5 has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-maiz sm:min-h-8"><input type="radio" className="sr-only" name={`capa-${sitio.codigo}${grande ? '-g' : ''}`} checked={base.fondo === f} onChange={() => base.cambiar({ fondo: f })} />{texto}</label>)}
        </fieldset>
        <Escala porPixel={metros(pais.mundo, k) / (ANCHO * caja.s)} cabe={Math.min(120, caja.ancho * 0.28)} />
      </div>
    </div>
  )
}

/** Espera a que el mapita esté por verse: con decenas en la página, dibujarlos todos al llegar gastaría datos y batería. */
export function AlVerse({ children, className }: { children: ReactNode; className?: string }) {
  const [visto, setVisto] = useState(false), caja = useRef<HTMLDivElement>(null)
  useEffect(() => { if (visto) return; const o = new IntersectionObserver(([e]) => { if (e!.isIntersecting) setVisto(true) }, { rootMargin: '250px' }); o.observe(caja.current!); return () => o.disconnect() }, [visto])
  return <div ref={caja} className={className}>{visto && children}</div>
}

/** De dónde salen el plano y la foto, qué tan preciso es el punto y dónde ver más. */
export function PieMapa({ sitio }: { sitio: Sitio }) {
  const p = sitio.punto, nivel = territorio(sitio.territorio)?.nivel, lugar = p && `${p.lat},${p.lon}`
  return (
    <div className="space-y-1.5 text-sm text-suave">
      <p className="text-tinta">{p ? 'La marca está en el centro del cantón, caserío o colonia que nombra la nota, o en su escuela: no es el lugar exacto. De cerca se cambia por un círculo, que es solo una referencia.' : `De esta noticia solo se sabe el ${nivel === 3 ? 'distrito' : nivel === 2 ? 'municipio' : 'departamento'}: el mapa muestra su contorno.`}</p>
      {lugar && <p>Para ver casas desde arriba hace falta otro sitio, con sus propias reglas de privacidad: <a href={`https://www.google.com/maps/@?api=1&map_action=map&center=${encodeURIComponent(lugar)}&zoom=17&basemap=satellite`} rel="noreferrer">foto en Google Maps</a> o <a href={`https://www.openstreetmap.org/#map=16/${p.lat}/${p.lon}`} rel="noreferrer">plano en OpenStreetMap</a>.</p>}
      <p>{CREDITOS.plano.texto} <a href={CREDITOS.plano.enlace} rel="noreferrer">Fuente</a></p>
      <p>{CREDITOS.imagen.texto} <a href={CREDITOS.imagen.enlace} rel="noreferrer">Fuente</a></p>
    </div>
  )
}

/** El mismo mapita, a casi toda la pantalla. */
export function MapaEnGrande({ pais, sitio, viendo, cerrar }: { pais: Pais; sitio: Sitio; viendo: Viendo; cerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = dialogo.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={dialogo} aria-labelledby="en-grande" onClose={cerrar} onClick={(e) => { if (e.target === e.currentTarget) dialogo.current!.close() }} className="m-auto h-[min(94dvh,60rem)] w-[min(96vw,75rem)] max-w-none overflow-hidden rounded-md p-0 text-tinta backdrop:bg-tinta/60">
      <div className="flex h-full flex-col">
        <div className="flex items-start justify-between gap-4 px-4 py-3">
          <div><h2 id="en-grande">{sitio.titulo}</h2><p className="text-sm text-suave">{nombreZona(sitio.territorio)}</p></div>
          <button type="button" className="boton-normal shrink-0" onClick={() => dialogo.current!.close()}>Cerrar</button>
        </div>
        <MapaLugar pais={pais} sitio={sitio} viendo={viendo} grande className="min-h-0 flex-1" />
        <details className="max-h-[40%] shrink-0 overflow-y-auto px-4 py-2 text-sm"><summary className="min-h-11 cursor-pointer content-center font-semibold">Qué tan exacto es el punto y de dónde sale el mapa</summary><div className="pb-3"><PieMapa sitio={sitio} /></div></details>
      </div>
    </dialog>
  )
}
