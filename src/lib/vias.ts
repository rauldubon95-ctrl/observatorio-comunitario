// Las calles y las casas de cerca. No son una imagen, sino trazos de OpenStreetMap guardados en este sitio: se dibujan nítidos a cualquier acercamiento y llevan su nombre.
import type { Cuadro } from './fondos.ts'
import { LETRA } from './lienzo.ts'

type Clase = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'p' | 't'
/** Los nombres de una celda y sus trazos: clase, número del nombre (o -1) y puntos, cada uno contado desde el anterior. */
export type Vias = { n: string[]; v: [Clase, number, number[]][] }
export type Ventana = [x: number, y: number, ancho: number, alto: number]
/** Puntos por lado de cada celda. Lo mismo que PUNTOS en scripts/capas/terreno.py. */
export const PUNTOS = 16384
/** Acercamiento desde el que se dibujan así. Antes bastan los cuadros de «calles», que pesan menos. */
export const VIAS_DESDE = 13.2

const NIVELES = [13, 14, 15, 16, 17, 18]
/** De la menos a la más importante: color, desde qué acercamiento se escribe su nombre, y ancho en píxeles en cada nivel. */
const TRAZOS: Record<Clase, { color: string; nombre: number; anchos: number[]; raya?: [number, number] }> = {
  p: { color: '#b0694a', nombre: 16.2, anchos: [0, 0.7, 1.2, 1.8, 2.4, 3], raya: [3, 2] },
  t: { color: '#a5743a', nombre: 14.8, anchos: [1, 1.2, 1.6, 2.2, 3, 4], raya: [5, 3] },
  g: { color: '#ffffff', nombre: 15.6, anchos: [1, 1.8, 3, 5.5, 9, 15] },
  f: { color: '#ffffff', nombre: 14.7, anchos: [1.9, 3.2, 5.6, 9.5, 15, 25] },
  e: { color: '#ffffff', nombre: 14.3, anchos: [2.4, 4, 6.6, 11, 17, 28] },
  d: { color: '#ffffff', nombre: 13.8, anchos: [3.6, 5.4, 8.4, 13, 20, 32] },
  c: { color: '#fff1b8', nombre: 13.4, anchos: [4.6, 6.6, 9.8, 15, 22, 35] },
  b: { color: '#ffdf7e', nombre: 13.2, anchos: [5.6, 7.8, 11, 17, 25, 39] },
  a: { color: '#ffc83d', nombre: 13.2, anchos: [6.6, 9, 12.5, 19, 28, 43] },
}
const ORDEN = Object.keys(TRAZOS) as Clase[]
export const anchoDe = (c: Clase, z: number) => {
  const { anchos } = TRAZOS[c], t = Math.min(NIVELES.length - 1, Math.max(0, z - NIVELES[0]!)), n = Math.min(NIVELES.length - 2, Math.floor(t))
  return anchos[n]! + (anchos[n + 1]! - anchos[n]!) * (t - n)
}

export type Recta = { x: number; y: number; giro: number }
/** Dónde cabe un nombre de ese largo sobre una calle: tramos casi rectos y dentro del cuadro, separados entre sí. */
export function tramosRectos(p: number[], largo: number, desvio: number, [vx, vy, vw, vh]: Ventana, cada = 380): Recta[] {
  const lugares: Recta[] = [], corre = [0]
  for (let i = 2; i < p.length; i += 2) corre.push(corre.at(-1)! + Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!))
  const total = corre.at(-1)!
  if (total < largo) return []
  let n = 0
  const en = (s: number): [number, number] => {
    while (n < corre.length - 2 && corre[n + 1]! < s) n++
    while (n > 0 && corre[n]! > s) n--
    const t = (s - corre[n]!) / (corre[n + 1]! - corre[n]! || 1)
    return [p[2 * n]! + (p[2 * n + 2]! - p[2 * n]!) * t, p[2 * n + 1]! + (p[2 * n + 3]! - p[2 * n + 1]!) * t]
  }
  const paso = Math.max(10, largo / 4), dentro = ([x, y]: [number, number]) => x > vx && y > vy && x < vx + vw && y < vy + vh
  // Primero al centro de la calle, y de ahí hacia las puntas.
  const inicios = Array.from({ length: Math.floor((total - largo) / paso) + 1 }, (_, i) => i * paso).sort((a, b) => Math.abs(a + largo / 2 - total / 2) - Math.abs(b + largo / 2 - total / 2))
  for (const s of inicios) {
    const a = en(s), b = en(s + largo)
    if (!dentro(a) || !dentro(b)) continue
    const dx = b[0] - a[0], dy = b[1] - a[1], cuerda = Math.hypot(dx, dy)
    if (cuerda < largo * 0.94) continue
    if ([0.15, 0.3, 0.5, 0.7, 0.85].some((t) => { const [x, y] = en(s + largo * t); return Math.abs((x - a[0]) * dy - (y - a[1]) * dx) / cuerda > desvio })) continue
    const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2
    if (lugares.some((l) => Math.hypot(l.x - x, l.y - y) < cada)) continue
    // Que nunca quede de cabeza.
    let giro = Math.atan2(dy, dx)
    if (giro > Math.PI / 2) giro -= Math.PI; else if (giro <= -Math.PI / 2) giro += Math.PI
    lugares.push({ x, y, giro })
  }
  return lugares
}

type Via = { clase: Clase; nombre: string; p: number[] }
/** Pasa las celdas a píxeles de la pantalla y deja solo lo que toca el cuadro. */
export function enPantalla(celdas: { cuadro: Cuadro; vias: Vias }[], [vx, vy, vw, vh]: Ventana, porPixel: number): Via[] {
  const ancho = vw / porPixel, alto = vh / porPixel, salida: Via[] = []
  for (const { cuadro, vias } of celdas) {
    const k = cuadro.lado / PUNTOS / porPixel, ox = (cuadro.x - vx) / porPixel, oy = (cuadro.y - vy) / porPixel
    for (const [clase, nombre, d] of vias.v) {
      let x = 0, y = 0, a = Infinity, b = Infinity, c = -Infinity, e = -Infinity
      const p = new Array<number>(d.length)
      for (let i = 0; i < d.length; i += 2) {
        x += d[i]!; y += d[i + 1]!
        const X = ox + x * k, Y = oy + y * k
        p[i] = X; p[i + 1] = Y
        if (X < a) a = X; if (X > c) c = X; if (Y < b) b = Y; if (Y > e) e = Y
      }
      if (c > -50 && e > -50 && a < ancho + 50 && b < alto + 50) salida.push({ clase, nombre: vias.n[nombre] ?? '', p })
    }
  }
  return salida
}

type Publico = 's' | 'e' | 'm' | 'i' | 'b' | 'g' | 'c'
/** Lo que hay entre las calles: casas en una sola lista, ríos con su grosor y lugares públicos con nombre. Lo arma «casas» en scripts/capas/terreno.py. */
export type Casas = { c: number[]; r: [number, number[]][]; l: [Publico, string, number, number][] }
/** Puntos por lado de cada celda. Lo mismo que LADO_CASA en scripts/capas/terreno.py. */
export const PUNTOS_CASA = 8192
/** Acercamiento desde el que se dibuja cada casa: el mismo de las calles, para que los ríos dejen de verse borrosos a la vez. */
export const CASAS_DESDE = VIAS_DESDE
/** Color del punto y desde qué acercamiento se escribe el nombre. */
const PUBLICOS: Record<Publico, [color: string, desde: number]> = { s: ['#b3261e', 15.2], e: ['#7a4a00', 15.4], m: ['#8a3b12', 15.2], b: ['#1b2559', 15.2], g: ['#1b2559', 15.6], c: ['#5b3b8c', 16], i: ['#5b5f73', 16] }
/** Para la leyenda, cuando ya se ven. */
export const COLORES_PUBLICOS = [['s', 'Salud'], ['e', 'Escuela'], ['m', 'Mercado'], ['g', 'Oficina pública o terminal'], ['c', 'Cultura'], ['i', 'Iglesia']].map(([c, texto]) => ({ color: PUBLICOS[c as Publico][0], texto: texto! }))
export const PUBLICOS_DESDE = Math.min(...Object.values(PUBLICOS).map(([, desde]) => desde))
export type Entorno = { casas: Path2D; rios: [ancho: number, d: Path2D][]; lugares: { nombre: string; clase: Publico; x: number; y: number }[] }

/** Pasa las celdas de casas a píxeles de la pantalla. */
export function entornoEnPantalla(celdas: { cuadro: Cuadro; casas: Casas }[], [vx, vy, vw, vh]: Ventana, porPixel: number): Entorno {
  const ancho = vw / porPixel, alto = vh / porPixel, casas = new Path2D(), rios: Entorno['rios'] = [], lugares: Entorno['lugares'] = []
  for (const { cuadro, casas: { c, r, l } } of celdas) {
    const k = cuadro.lado / PUNTOS_CASA / porPixel, ox = (cuadro.x - vx) / porPixel, oy = (cuadro.y - vy) / porPixel
    for (let i = 0, x = 0, y = 0; i < c.length;) {
      const n = c[i]!; x += c[i + 1]!; y += c[i + 2]!
      let X = ox + x * k, Y = oy + y * k
      if (X > -60 && Y > -60 && X < ancho + 60 && Y < alto + 60) {
        casas.moveTo(X, Y)
        for (let j = i + 3; j < i + 1 + n * 2; j += 2) { X += c[j]! * k; Y += c[j + 1]! * k; casas.lineTo(X, Y) }
        casas.closePath()
      }
      i += 1 + n * 2
    }
    for (const [grosor, d] of r) {
      const p = new Path2D(); let X = ox + d[0]! * k, Y = oy + d[1]! * k
      p.moveTo(X, Y); for (let i = 2; i < d.length; i += 2) { X += d[i]! * k; Y += d[i + 1]! * k; p.lineTo(X, Y) }
      rios.push([grosor, p])
    }
    for (const [clase, nombre, x, y] of l) { const X = ox + x * k, Y = oy + y * k; if (X > 0 && Y > 0 && X < ancho && Y < alto) lugares.push({ nombre, clase, x: X, y: Y }) }
  }
  return { casas, rios, lugares }
}

/** Dibuja las calles y sus nombres en un lienzo transparente del tamaño del cuadro. «vista» es la parte que se ve: ahí se busca primero dónde cabe cada nombre, para que no salga cortado. «ocupado» son las cajas, en píxeles, que ya tienen otro rótulo. */
export function dibujarVias(vias: Via[], ancho: number, alto: number, z: number, densidad: number, vista: Ventana, ocupado: Ventana[] = [], entorno?: Entorno, sobreFoto = false): HTMLCanvasElement {
  const lienzo = Object.assign(document.createElement('canvas'), { width: Math.round(ancho * densidad), height: Math.round(alto * densidad) }), c = lienzo.getContext('2d')!
  c.scale(lienzo.width / ancho, lienzo.height / alto); c.lineJoin = 'round'; c.lineCap = 'round'
  if (entorno) {
    c.strokeStyle = '#7fb9dc'; for (const [grosor, d] of entorno.rios) { c.lineWidth = grosor * 1.3 * 2 ** Math.max(0, (z - 14.5) * 0.7); c.stroke(d) }
    c.fillStyle = '#d9cdc2'; c.fill(entorno.casas); if (z > 15) { c.strokeStyle = '#b8a797'; c.lineWidth = 0.7; c.stroke(entorno.casas) }
  }
  const juntas = new Map<Clase, Path2D>()
  for (const { clase, p } of vias) {
    const d = juntas.get(clase) ?? new Path2D()
    d.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) d.lineTo(p[i]!, p[i + 1]!)
    juntas.set(clase, d)
  }
  // Todos los bordes primero: así las esquinas quedan abiertas, como en la calle.
  for (const borde of [true, false]) for (const clase of ORDEN) {
    const d = juntas.get(clase), w = anchoDe(clase, z), { color, raya } = TRAZOS[clase]
    if (!d || !w || (borde && raya && z < 14)) continue
    c.setLineDash(raya && !borde ? raya.map((n) => n * Math.max(1, w * 0.7)) : [])
    c.strokeStyle = borde ? (raya ? 'rgba(255,255,255,0.75)' : 'rgba(58,62,92,0.72)') : color
    c.lineWidth = w + (borde ? (raya ? 2 : z > 15.5 ? 2.4 : 1.8) : 0)
    if (sobreFoto) { c.globalAlpha = borde ? 0.45 : 0.8; c.lineWidth = Math.min(w * 0.4, 5) + (borde ? 1.6 : 0) }
    c.stroke(d)
  }
  c.globalAlpha = 1; c.setLineDash([]); c.textAlign = 'center'; c.textBaseline = 'middle'
  const cajas = [...ocupado], puestos = new Map<string, Recta[]>(), medidos = new Map<string, number>()
  for (const clase of ORDEN.toReversed()) {
    if (z < TRAZOS[clase].nombre) continue
    const tam = ('abc'.includes(clase) ? 12 : 11) + Math.min(2, Math.max(0, z - 15.5)), largoDe = (p: number[]) => p.reduce((s, _, i) => (i > 1 && i % 2 === 0 ? s + Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!) : s), 0)
    c.font = `600 ${tam}px ${LETRA}`
    for (const { via } of vias.filter((v) => v.clase === clase && v.nombre).map((via) => ({ via, largo: largoDe(via.p) })).sort((a, b) => b.largo - a.largo)) {
      const clave = `${tam} ${via.nombre}`, largo = medidos.get(clave) ?? c.measureText(via.nombre).width; medidos.set(clave, largo)
      const ya = puestos.get(via.nombre) ?? []
      for (const r of [vista, [0, 0, ancho, alto] as Ventana].flatMap((v) => tramosRectos(via.p, largo + 6, tam * 0.32, [v[0] + 6, v[1] + 6, v[2] - 12, v[3] - 12]))) {
        if (ya.some((o) => Math.hypot(o.x - r.x, o.y - r.y) < 300)) continue
        // Un rótulo inclinado ocupa varias cajas pequeñas a lo largo, no un rectángulo grande.
        const n = Math.max(1, Math.ceil(largo / tam)), lado = tam * 1.15, suyas = Array.from({ length: n + 1 }, (_, i): Ventana => { const t = (i / n - 0.5) * largo; return [r.x + Math.cos(r.giro) * t - lado / 2, r.y + Math.sin(r.giro) * t - lado / 2, lado, lado] })
        if (suyas.some(([x, y, w, h]) => cajas.some(([a, b, e, f]) => x < a + e && x + w > a && y < b + f && y + h > b))) continue
        cajas.push(...suyas); ya.push(r)
        c.save(); c.translate(r.x, r.y); c.rotate(r.giro)
        c.lineWidth = tam * 0.3; c.strokeStyle = 'rgba(255,255,255,0.95)'; c.strokeText(via.nombre, 0, 0); c.fillStyle = '#2b3157'; c.fillText(via.nombre, 0, 0)
        c.restore()
      }
      puestos.set(via.nombre, ya)
    }
  }
  if (entorno) {
    c.textAlign = 'left'
    for (const l of entorno.lugares.filter((l) => z >= PUBLICOS[l.clase][1]).sort((a, b) => PUBLICOS[a.clase][1] - PUBLICOS[b.clase][1] || a.nombre.length - b.nombre.length)) {
      const [color] = PUBLICOS[l.clase], tam = 11; c.font = `600 ${tam}px ${LETRA}`
      const nombre = l.nombre.length > 34 ? `${l.nombre.slice(0, 32).trimEnd()}…` : l.nombre, caja: Ventana = [l.x - 5, l.y - 8, c.measureText(nombre).width + 15, 16]
      if (caja[0] + caja[2] > vista[0] + vista[2] || cajas.some(([a, b, e, f]) => caja[0] < a + e && caja[0] + caja[2] > a && caja[1] < b + f && caja[1] + caja[3] > b)) continue
      cajas.push(caja)
      c.beginPath(); c.arc(l.x, l.y, 3.6, 0, 7); c.fillStyle = color; c.fill(); c.lineWidth = 1.4; c.strokeStyle = '#ffffff'; c.stroke()
      c.lineWidth = tam * 0.3; c.strokeStyle = 'rgba(255,255,255,0.95)'; c.strokeText(nombre, l.x + 7, l.y); c.fillStyle = color; c.fillText(nombre, l.x + 7, l.y)
    }
  }
  return lienzo
}
