import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { ALTO, ANCHO, type Caja } from '../lib/dibujo.ts'

export type Vista = { k: number; x: number; y: number }
export const TODO: Vista = { k: 1, x: 0, y: 0 }
/** Alcanza para que casi todos los distritos llenen el cuadro. El más pequeño, Mercedes La Ceiba, queda a la mitad. */
export const TOPE = 40
const entre = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
export const ajustar = (k: number, x: number, y: number): Vista => { const z = entre(k, 1, TOPE); return { k: z, x: entre(x, 0, ANCHO - ANCHO / z), y: entre(y, 0, ALTO - ALTO / z) } }
/** Acerca o aleja sin que se mueva el punto (px, py) del mapa. */
export const hacia = (v: Vista, por: number, px: number, py: number): Vista => { const k = entre(v.k * por, 1, TOPE), r = v.k / k; return ajustar(k, px - (px - v.x) * r, py - (py - v.y) * r) }

/** La vista que muestra un territorio completo, con un poco de lo que tiene alrededor. */
export const encuadre = ([[a, b], [c, d]]: Caja, aire = 1.25): Vista => { const k = entre(Math.min(ANCHO / ((c - a) * aire), ALTO / ((d - b) * aire)), 1, TOPE); return ajustar(k, (a + c) / 2 - ANCHO / k / 2, (b + d) / 2 - ALTO / k / 2) }
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches
let avisado = false

/** Acercar con botones, con dos dedos o con Ctrl y la rueda; mover arrastrando. Con un dedo y sin acercar, la página se desplaza como siempre. */
export function useAcercar(reinicio: string) {
  const [vista, setVista] = useState(TODO), svg = useRef<SVGSVGElement | null>(null), dedos = useRef(new Map<number, [number, number]>()), movido = useRef(false), viaje = useRef(0), actual = useRef(TODO), [pista, setPista] = useState(false)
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
  useEffect(() => { parar(); setVista(TODO); return parar }, [reinicio, parar])
  /** De la pantalla al mapa. */
  const lugar = (v: Vista, px: number, py: number): [number, number] => { const c = svg.current!.getBoundingClientRect(); return [v.x + ((px - c.left) / c.width) * (ANCHO / v.k), v.y + ((py - c.top) / c.height) * (ALTO / v.k)] }
  const montar = useCallback((e: SVGSVGElement | null) => { svg.current = e }, [])
  useEffect(() => {
    const e = svg.current
    if (!e) return
    // La rueda sola desplaza la página: solo acerca con Ctrl, o con el gesto de dos dedos del panel táctil, que llega igual.
    const rueda = (r: WheelEvent) => {
      if (!r.ctrlKey && !r.metaKey) { if (!avisado) { avisado = true; setPista(true); setTimeout(() => setPista(false), 3500) } return }
      r.preventDefault(); parar(); setVista((v) => hacia(v, Math.exp(-r.deltaY / 200), ...lugar(v, r.clientX, r.clientY)))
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
      setVista((v) => hacia(v, d(ahora) / Math.max(1, d([ax, ay])), ...lugar(v, (ahora[0] + otro[0]) / 2, (ahora[1] + otro[1]) / 2)))
    } else if (movido.current || Math.hypot(ahora[0] - ax, ahora[1] - ay) > 4) {
      if (!movido.current) svg.current?.setPointerCapture(e.pointerId)
      movido.current = true
      const c = svg.current!.getBoundingClientRect()
      setVista((v) => ajustar(v.k, v.x - ((ahora[0] - ax) / c.width) * (ANCHO / v.k), v.y - ((ahora[1] - ay) / c.height) * (ALTO / v.k)))
    } else return
    dedos.current.set(e.pointerId, ahora)
  }
  const soltar = (e: PointerEvent) => { dedos.current.delete(e.pointerId) }
  const paso = (por: number) => { const v = actual.current; viajar(hacia(v, por, v.x + ANCHO / v.k / 2, v.y + ALTO / v.k / 2)) }
  return { vista, viajar, pista, montar, bajar, mover, soltar, paso, /** Verdadero si el último gesto movió el mapa: entonces no fue un clic. */ seMovio: () => movido.current }
}
