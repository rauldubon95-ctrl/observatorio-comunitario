import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { ALTO, ANCHO, type Caja } from '../lib/dibujo.ts'
import { PAIS } from '../sitio.ts'

export type Vista = { k: number; x: number; y: number }
export const TODO: Vista = { k: 1, x: 0, y: 0 }
/** Cuántos metros mide de ancho el país entero dibujado en el cuadro, y cuántos se ven al acercarse todo lo posible: unas tres cuadras. */
const METROS_DEL_MUNDO = 40_075_017 * Math.cos((PAIS.latitud * Math.PI) / 180), LO_MAS_CERCA = 300
/** El ancho de lo que se ve, en metros. «mundo» es el ancho del planeta en la escala del mapa. */
export const metros = (mundo: number, k: number) => (ANCHO / k / mundo) * METROS_DEL_MUNDO
/** Hasta dónde acerca el mapa. Un departamento ya empieza más cerca que el país, así que su tope es menor: los dos llegan a la misma calle. */
export const topeDe = (mundo: number) => Math.round(metros(mundo, 1) / LO_MAS_CERCA)
/** Con menos metros que estos a la vista ya se distinguen las casas: ahí no se dibuja nada que solo se sepa por distrito, porque parecería señalar una. */
export const A_PIE = 2500
/** El del país entero. */
export const TOPE = 900
const entre = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
export const ajustar = (k: number, x: number, y: number, tope = TOPE): Vista => { const z = entre(k, 1, tope); return { k: z, x: entre(x, 0, ANCHO - ANCHO / z), y: entre(y, 0, ALTO - ALTO / z) } }
/** Acerca o aleja sin que se mueva el punto (px, py) del mapa. */
export const hacia = (v: Vista, por: number, px: number, py: number, tope = TOPE): Vista => { const k = entre(v.k * por, 1, tope), r = v.k / k; return ajustar(k, px - (px - v.x) * r, py - (py - v.y) * r, tope) }

/** Cuánto mide el dibujo dentro de su cuadro. Si el cuadro es más ancho o más alto, el dibujo queda al centro y a los lados se ve más territorio. */
export const medida = (ancho: number, alto: number) => { const s = Math.min(ancho / ANCHO, alto / ALTO) || 1; return { s, dx: (ancho - ANCHO * s) / 2, dy: (alto - ALTO * s) / 2 } }
/** La vista que pone un punto en el centro, con esos metros de ancho. */
export const alrededor = (mundo: number, [x, y]: [number, number], ancho: number): Vista => { const k = metros(mundo, 1) / ancho; return ajustar(k, x - ANCHO / k / 2, y - ALTO / k / 2) }
/** La vista que muestra un territorio completo, con un poco de lo que tiene alrededor. */
export const encuadre = ([[a, b], [c, d]]: Caja, aire = 1.25): Vista => { const k = entre(Math.min(ANCHO / ((c - a) * aire), ALTO / ((d - b) * aire)), 1, TOPE); return ajustar(k, (a + c) / 2 - ANCHO / k / 2, (b + d) / 2 - ALTO / k / 2) }
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches
let avisado = false

/** Acercar con botones, con dos dedos o con Ctrl y la rueda; mover arrastrando. Con un dedo y sin acercar, la página se desplaza como siempre. */
export function useAcercar(reinicio: string, tope = TOPE, /** Con qué vista empieza. */ inicio = TODO) {
  const [vista, setVista] = useState(inicio), svg = useRef<SVGSVGElement | null>(null), dedos = useRef(new Map<number, [number, number]>()), movido = useRef(false), viaje = useRef(0), actual = useRef(inicio), [pista, setPista] = useState(false)
  useEffect(() => { actual.current = vista }, [vista])
  const parar = useCallback(() => cancelAnimationFrame(viaje.current), [])
  /** Lleva el mapa hasta esa vista, de forma continua para que la persona no pierda de vista dónde está. */
  const viajar = useCallback((hasta: Vista) => {
    parar()
    if (quieto()) return setVista(hasta)
    const desde = actual.current, inicio = performance.now()
    const cuadro = (ahora: number) => {
      const t = Math.min(1, (ahora - inicio) / 380), s = 1 - (1 - t) ** 3
      if (t === 1) return setVista(hasta)
      // El acercamiento crece por igual en cada instante; el centro va en línea recta sobre lo que se ve.
      const k = desde.k * (hasta.k / desde.k) ** s, r = Math.abs(hasta.k - desde.k) < 0.01 ? s : (1 / desde.k - 1 / k) / (1 / desde.k - 1 / hasta.k), medio = (a: number, b: number, l: number) => (a + l / desde.k / 2) * (1 - r) + (b + l / hasta.k / 2) * r - l / k / 2
      setVista(ajustar(k, medio(desde.x, hasta.x, ANCHO), medio(desde.y, hasta.y, ALTO)))
      viaje.current = requestAnimationFrame(cuadro)
    }
    viaje.current = requestAnimationFrame(cuadro)
  }, [parar])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { parar(); setVista(inicio); return parar }, [reinicio, parar])
  /** De la pantalla al mapa. */
  const lugar = (v: Vista, px: number, py: number): [number, number] => { const c = svg.current!.getBoundingClientRect(), { s, dx, dy } = medida(c.width, c.height); return [v.x + (px - c.left - dx) / s / v.k, v.y + (py - c.top - dy) / s / v.k] }
  const montar = useCallback((e: SVGSVGElement | null) => { svg.current = e }, [])
  useEffect(() => {
    const e = svg.current
    if (!e) return
    // La rueda sola desplaza la página: solo acerca con Ctrl, o con el gesto de dos dedos del panel táctil, que llega igual.
    const rueda = (r: WheelEvent) => {
      if (!r.ctrlKey && !r.metaKey) { if (!avisado) { avisado = true; setPista(true); setTimeout(() => setPista(false), 3500) } return }
      r.preventDefault(); parar(); setVista((v) => hacia(v, Math.exp(-r.deltaY / 200), ...lugar(v, r.clientX, r.clientY), tope))
    }
    e.addEventListener('wheel', rueda, { passive: false })
    return () => e.removeEventListener('wheel', rueda)
  })
  const bajar = (e: PointerEvent) => { parar(); if (!dedos.current.size) movido.current = false; dedos.current.set(e.pointerId, [e.clientX, e.clientY]) }
  const mover = (e: PointerEvent) => {
    const antes = dedos.current.get(e.pointerId)
    if (!antes) return
    const [ax, ay] = antes, ahora: [number, number] = [e.clientX, e.clientY], otro = [...dedos.current].find(([id]) => id !== e.pointerId)?.[1]
    if (otro) {
      const d = (p: [number, number]) => Math.hypot(p[0] - otro[0], p[1] - otro[1])
      movido.current = true
      setVista((v) => hacia(v, d(ahora) / Math.max(1, d([ax, ay])), ...lugar(v, (ahora[0] + otro[0]) / 2, (ahora[1] + otro[1]) / 2), tope))
    } else if (movido.current || Math.hypot(ahora[0] - ax, ahora[1] - ay) > 4) {
      if (!movido.current) svg.current?.setPointerCapture(e.pointerId)
      movido.current = true
      const c = svg.current!.getBoundingClientRect(), { s } = medida(c.width, c.height)
      setVista((v) => ajustar(v.k, v.x - (ahora[0] - ax) / s / v.k, v.y - (ahora[1] - ay) / s / v.k))
    } else return
    dedos.current.set(e.pointerId, ahora)
  }
  const soltar = (e: PointerEvent) => { dedos.current.delete(e.pointerId) }
  const paso = (por: number) => { const v = actual.current; viajar(hacia(v, por, v.x + ANCHO / v.k / 2, v.y + ALTO / v.k / 2, tope)) }
  return { vista, viajar, pista, montar, bajar, mover, soltar, paso, /** Verdadero si el último gesto movió el mapa: entonces no fue un clic. */ seMovio: () => movido.current }
}
