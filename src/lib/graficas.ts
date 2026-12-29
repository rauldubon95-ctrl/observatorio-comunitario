// Las gráficas de las series, como una lista de trazos. La página los pone en un SVG y el informe, en el PDF o la imagen: es el mismo dibujo.
import { numero } from './capas.ts'
import type { Lienzo } from './lienzo.ts'

export type Trazo =
  | { tipo: 'ruta'; d: string; color: string; /** Sin grosor, se rellena. */ grosor?: number }
  | { tipo: 'rect'; x: number; y: number; ancho: number; alto: number; color: string }
  | { tipo: 'circulo'; x: number; y: number; r: number; color: string; borde?: string }
  | { tipo: 'texto'; x: number; y: number; texto: string; tam: number; color: string; negrita?: boolean; ancla?: 'medio' | 'fin' }
export type Dibujo = { ancho: number; alto: number; trazos: Trazo[]; /** Dónde queda cada año, para leerlo al tocar. */ xs?: number[] }
/** Un valor por año. Vacío: sin dato, y la línea se corta ahí. */
export type Linea = { nombre: string; color: string; grosor?: number; valores: (number | null)[]; /** Escribe el primer y el último valor. */ rotular?: boolean }

// Los cuatro colores de las líneas (el lugar, el país, su departamento y el otro lugar) se distinguen también con daltonismo.
export const TINTA = '#151c40', SUAVE = '#505a86', REJA = '#dfe4f3', ANTES = '#97a6e4', AHORA = '#1b2559', PROPIO = '#3a4dac', PAIS_COLOR = '#c97a00', DEPTO_COLOR = '#7a8bd8'
/** Lo que mide un texto, más o menos: basta para que los rótulos no se salgan ni se encimen. */
export const largo = (t: string, tam: number) => t.length * tam * 0.53
const redondo = (n: number) => Math.round(n * 10) / 10

/** Números redondos de cero al techo, unos cuatro. Las personas y los nacimientos no se parten: «enteros» evita marcas como 2.5. */
export function marcas(techo: number, enteros = false): number[] {
  const crudo = techo / 4, base = 10 ** Math.floor(Math.log10(crudo)), paso = [1, 2, 2.5, 5, 10].map((k) => k * base).find((p) => p >= crudo * 0.999 && (!enteros || Number.isInteger(p))) ?? 1
  return Array.from({ length: Math.floor(techo / paso + 1e-9) + 1 }, (_, n) => Math.round(n * paso * 1000) / 1000)
}
const abreviar = (n: number) => (Math.abs(n) >= 1e6 ? `${numero(n / 1e6, 1)} mill.` : Math.abs(n) >= 1e4 ? `${numero(n / 1e3)} mil` : numero(n, 1))

export type Medida = { ancho: number; alto: number; tam: number }
/** Líneas en el tiempo. El espacio entre años es el real: de 1992 a 2007 hay más que de 2015 a 2016. El eje empieza siempre en cero. */
export function lineas(anios: number[], series: Linea[], { ancho, alto, tam }: Medida, { unidad = '', decimales = 0 } = {}): Dibujo {
  const trazos: Trazo[] = [], rotulos: Trazo[] = [], todos = series.flatMap((s) => s.valores.filter((v): v is number => v !== null)), techo = Math.max(1, ...todos) * 1.08
  const ejes = marcas(techo, !unidad), izquierda = Math.max(...ejes.map((v) => largo(abreviar(v) + unidad, tam))) + tam * 1.3, derecha = tam * 1.6, arriba = tam * 1.5, piso = alto - tam * 1.9
  const a0 = anios[0]!, a1 = anios.at(-1)!, X = (a: number) => redondo(izquierda + ((a - a0) / (a1 - a0 || 1)) * (ancho - izquierda - derecha)), Y = (v: number) => redondo(piso - (v / techo) * (piso - arriba))
  for (const v of ejes) { trazos.push({ tipo: 'rect', x: izquierda, y: Y(v), ancho: ancho - izquierda - derecha, alto: v ? 0.8 : 1.4, color: v ? REJA : SUAVE }, { tipo: 'texto', x: izquierda - tam * 0.5, y: Y(v) + tam * 0.35, texto: abreviar(v) + unidad, tam, color: SUAVE, ancla: 'fin' }) }
  // Los años que caben sin encimarse, siempre con el primero y el último.
  let ultimo = -Infinity
  for (const a of anios) {
    const x = X(a), fin = a === a1
    if (!fin && (x - ultimo < tam * 3 || X(a1) - x < tam * 3)) continue
    trazos.push({ tipo: 'texto', x, y: piso + tam * 1.5, texto: String(a), tam, color: SUAVE, ancla: 'medio' }); ultimo = x
  }
  // La primera serie es el lugar: se dibuja al final, encima de las que solo sirven para comparar.
  const puestos: { x: number; y: number }[] = []
  for (const s of [...series].reverse()) {
    const p = anios.map((a, i) => (s.valores[i] === null || s.valores[i] === undefined ? null : { x: X(a), y: Y(s.valores[i]), v: s.valores[i] }))
    let d = ''
    p.forEach((q, i) => { if (q) d += `${p[i - 1] ? 'L' : 'M'}${q.x},${q.y}` })
    trazos.push({ tipo: 'ruta', d, color: s.color, grosor: s.grosor ?? 2 })
    // Un año suelto entre dos huecos, o una serie con pocos años, se marca con puntos: sin ellos no se vería.
    p.forEach((q, i) => { if (q && (anios.length <= 8 || (!p[i - 1] && !p[i + 1]) || q === p.find(Boolean) || q === p.findLast(Boolean))) trazos.push({ tipo: 'circulo', x: q.x, y: q.y, r: (s.grosor ?? 2) + 1, color: s.color }) })
    if (s.rotular) for (const [q, ancla] of [[p.find(Boolean), undefined], [p.findLast(Boolean), 'fin']] as const) {
      if (!q) continue
      // El número va arriba del punto, o abajo si justo arriba pasa otra línea.
      const n = p.indexOf(q), tapado = series.some((o) => { const v = o.valores[n]; return o !== s && v !== null && v !== undefined && Y(v) <= q.y && q.y - Y(v) < tam * 2.4 })
      const y = tapado ? Math.min(piso - tam * 0.3, q.y + tam * 1.5) : Math.max(tam, q.y - tam * 0.8), x = ancla ? q.x + derecha * 0.7 : q.x + tam * 0.1
      if (puestos.some((o) => Math.abs(o.x - x) < tam * 4 && Math.abs(o.y - y) < tam)) continue
      puestos.push({ x, y }); rotulos.push({ tipo: 'texto', x, y, texto: numero(q.v, decimales) + unidad, tam, color: TINTA, negrita: true, ancla })
    }
  }
  return { ancho, alto, trazos: [...trazos, ...rotulos], xs: anios.map(X) }
}

/** Una columna por año y, encima, el promedio de cada tres años: así se ve la tendencia y no el salto de un solo año. */
export function columnas(anios: number[], valores: (number | null)[], { ancho, alto, tam }: Medida, { color = '#a9b6e8', promedio = false } = {}): Dibujo {
  const trazos: Trazo[] = [], techo = Math.max(1, ...valores.map((v) => v ?? 0)) * 1.1, ejes = marcas(techo, true), izquierda = Math.max(...ejes.map((v) => largo(abreviar(v), tam))) + tam * 1.1, piso = alto - tam * 1.9, arriba = tam * 1.4
  const paso = (ancho - izquierda) / anios.length, X = (i: number) => izquierda + i * paso, Y = (v: number) => redondo(piso - (v / techo) * (piso - arriba)), pocas = anios.length <= 8
  for (const v of ejes) trazos.push({ tipo: 'rect', x: izquierda, y: Y(v), ancho: ancho - izquierda, alto: v ? 0.8 : 1.4, color: v ? REJA : SUAVE }, { tipo: 'texto', x: izquierda - tam * 0.5, y: Y(v) + tam * 0.35, texto: abreviar(v), tam, color: SUAVE, ancla: 'fin' })
  let ultimo = -Infinity
  anios.forEach((a, i) => {
    const v = valores[i], medio = redondo(X(i) + paso / 2), fin = i === anios.length - 1
    if (v !== null && v !== undefined) {
      trazos.push({ tipo: 'rect', x: redondo(X(i) + paso * 0.12), y: Y(v), ancho: redondo(paso * 0.76), alto: redondo(piso - Y(v)), color })
      if (pocas) trazos.push({ tipo: 'texto', x: medio, y: Y(v) - tam * 0.4, texto: numero(v), tam, color: TINTA, negrita: true, ancla: 'medio' })
    }
    if (fin || (medio - ultimo >= tam * 3 && X(anios.length - 1) + paso / 2 - medio >= tam * 4.6)) { trazos.push({ tipo: 'texto', x: medio, y: piso + tam * 1.5, texto: String(a), tam, color: SUAVE, ancla: fin && !pocas ? 'fin' : 'medio' }); ultimo = medio }
  })
  if (promedio) {
    let d = ''
    for (let i = 1; i < anios.length - 1; i++) { const t = [valores[i - 1], valores[i], valores[i + 1]]; if (t.every((v): v is number => typeof v === 'number')) d += `${d ? 'L' : 'M'}${redondo(X(i) + paso / 2)},${Y((t[0]! + t[1]! + t[2]!) / 3)}` }
    trazos.push({ tipo: 'ruta', d, color: AHORA, grosor: 2.4 })
  }
  return { ancho, alto, trazos, xs: anios.map((_, i) => redondo(X(i) + paso / 2)) }
}

export type Pesa = { tema: string; nombre: string; antes: number; ahora: number; /** Vacío en la gráfica del propio país. */ pais?: number }
/** Un renglón por dato: círculo claro para el primer censo, oscuro para el último, y debajo un triángulo donde está el país hoy. De 0 a 100. */
export function pesas(filas: Pesa[], { ancho, tam }: Omit<Medida, 'alto'>, todas = filas): Dibujo {
  const trazos: Trazo[] = [], angosto = ancho < 560, margen = angosto ? 0 : Math.min(ancho * 0.42, Math.max(...todas.map((f) => largo(f.nombre, tam))) + tam), x0 = margen + tam * 3, x1 = ancho - tam * 3.2
  const X = (v: number) => redondo(x0 + (v / 100) * (x1 - x0)), renglon = angosto ? tam * 3.1 : tam * 2.1
  let y = tam * 1.4
  const reja: number[] = [0, 25, 50, 75, 100], desde = y
  for (const v of reja) trazos.push({ tipo: 'texto', x: X(v), y, texto: `${v}%`, tam: tam * 0.9, color: SUAVE, ancla: 'medio' })
  const lineasDe = trazos.length
  y += tam * 0.4
  let tema = ''
  for (const f of filas) {
    if (f.tema !== tema) { y += tam * 1.9; trazos.push({ tipo: 'texto', x: 0, y, texto: f.tema, tam, color: PROPIO, negrita: true }); tema = f.tema; y += tam * 0.4 }
    if (angosto) trazos.push({ tipo: 'texto', x: 0, y: y + tam * 1.25, texto: f.nombre, tam, color: TINTA })
    const cy = y + (angosto ? tam * 2.35 : renglon / 2), a = X(f.antes), b = X(f.ahora), r = tam * 0.42
    if (!angosto) trazos.push({ tipo: 'texto', x: margen, y: cy + tam * 0.35, texto: f.nombre, tam, color: TINTA, ancla: 'fin' })
    trazos.push({ tipo: 'rect', x: Math.min(a, b), y: cy - 1.4, ancho: Math.abs(a - b), alto: 2.8, color: ANTES })
    const p = X(f.pais ?? 0), punta = redondo(cy + tam * 0.5), base = redondo(cy + tam * 0.98)
    if (f.pais !== undefined) trazos.push({ tipo: 'ruta', d: `M${p},${punta}L${redondo(p + tam * 0.34)},${base}L${redondo(p - tam * 0.34)},${base}Z`, color: PAIS_COLOR })
    trazos.push({ tipo: 'circulo', x: a, y: cy, r, color: '#ffffff', borde: DEPTO_COLOR }, { tipo: 'circulo', x: b, y: cy, r: r * 1.15, color: AHORA })
    // Cada número va del lado de afuera de su círculo.
    const sube = f.ahora >= f.antes, t = (v: number) => numero(v, 1), izq = Math.min(a, b) - r * 1.8, der = Math.max(a, b) + r * 1.8
    trazos.push({ tipo: 'texto', x: izq, y: cy + tam * 0.35, texto: t(sube ? f.antes : f.ahora), tam, color: sube ? SUAVE : TINTA, negrita: !sube, ancla: 'fin' }, { tipo: 'texto', x: der, y: cy + tam * 0.35, texto: t(sube ? f.ahora : f.antes), tam, color: sube ? TINTA : SUAVE, negrita: sube })
    y += renglon
  }
  trazos.splice(lineasDe, 0, ...reja.map((v): Trazo => ({ tipo: 'rect', x: X(v), y: desde + tam * 0.5, ancho: 0.8, alto: y - desde, color: REJA })))
  return { ancho, alto: y + tam * 0.6, trazos }
}

/** Pone un dibujo en la ficha. */
export function pintar(l: Lienzo, { trazos }: Dibujo, x0: number, y0: number) {
  for (const t of trazos) {
    if (t.tipo === 'ruta') { if (t.d) l.ruta(t.d, x0, y0, 1, t.grosor ? { trazo: t.color, grosor: t.grosor } : { relleno: t.color }) }
    else if (t.tipo === 'rect') l.rect(x0 + t.x, y0 + t.y, t.ancho, t.alto, { relleno: t.color })
    else if (t.tipo === 'circulo') l.circulo(x0 + t.x, y0 + t.y, t.r, { relleno: t.color, ...(t.borde ? { trazo: t.borde, grosor: 2 } : {}) })
    else { const w = t.ancla ? l.medir(t.texto, t.tam, t.negrita) : 0; l.texto(t.texto, x0 + t.x - (t.ancla === 'fin' ? w : t.ancla ? w / 2 : 0), y0 + t.y, t.tam, t.color, t.negrita, t.negrita ? 4 : undefined) }
  }
}
