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

/** Un dato de los dos censos, de 0 a 100. «pais» es su valor de hoy en todo el país: vacío en la gráfica del propio país. */
export type Par = { nombre: string; antes: number; ahora: number; pais?: number }
/** El mismo cambio en varios lugares, en puntos. */
export type Movimiento = { nombre: string; cambios: (number | undefined)[] }
// Las dos gráficas de una categoría van juntas: sus renglones miden lo mismo para que cada dato quede a la misma altura en las dos.
const CABEZA = 1.9, NOMBRE = 1.45, CUERPO = 2.5, AIRE = 0.95, altoDe = (n: number, tam: number) => tam * (CABEZA + n * (NOMBRE + CUERPO + AIRE))
const renglon = (i: number, tam: number) => tam * (CABEZA + i * (NOMBRE + CUERPO + AIRE))
/** Una raya de la reja. Solo cruza las barras, nunca los nombres. */
const raya = (x: number, i: number, tam: number, cero: boolean): Trazo => ({ tipo: 'rect', x, y: redondo(renglon(i, tam) + tam * (NOMBRE - 0.12)), ancho: cero ? 1.4 : 0.8, alto: redondo(tam * (CUERPO + 0.24)), color: cero ? SUAVE : REJA })

/** Dos barras por dato, una por censo, y una marca donde está el país hoy. */
export function pares(filas: Par[], { ancho, tam }: Omit<Medida, 'alto'>): Dibujo {
  const trazos: Trazo[] = [], mayor = Math.max(...filas.flatMap((f) => [f.antes, f.ahora, f.pais ?? 0])), techo = [10, 25, 50, 100].find((v) => v >= mayor)!, derecha = tam * 3.4, alto = altoDe(filas.length, tam)
  const X = (v: number) => redondo((v / techo) * (ancho - derecha)), grosor = tam * 1.12
  for (const k of [0, 0.25, 0.5, 0.75, 1]) {
    const v = k * techo
    filas.forEach((_, i) => trazos.push(raya(X(v), i, tam, !k)))
    if (k === 0 || k === 0.5 || k === 1) trazos.push({ tipo: 'texto', x: X(v), y: tam, texto: `${numero(v, 1)}%`, tam: tam * 0.9, color: SUAVE, ancla: k === 0 ? undefined : 'medio' })
  }
  filas.forEach((f, i) => {
    const y = renglon(i, tam), y0 = y + tam * NOMBRE
    trazos.push({ tipo: 'texto', x: 0, y: y + tam * 1.05, texto: f.nombre, tam, color: TINTA })
    for (const [k, v] of [f.antes, f.ahora].entries()) {
      // Si la marca del país cae donde iría el número, el número se corre a su derecha.
      const arriba = y0 + k * (grosor + 2), marca = k && f.pais !== undefined ? X(f.pais) : -1, junto = X(v) + tam * 0.4, x = marca > junto - tam * 0.6 && marca < junto + largo(numero(v, 1), tam) + tam * 0.5 ? marca + tam * 0.5 : junto
      trazos.push({ tipo: 'rect', x: 0, y: redondo(arriba), ancho: Math.max(1.5, X(v)), alto: redondo(grosor), color: k ? AHORA : ANTES })
      trazos.push({ tipo: 'texto', x, y: redondo(arriba + grosor * 0.83), texto: numero(v, 1), tam, color: k ? TINTA : SUAVE, negrita: Boolean(k) })
    }
    // La marca del país va encima de la barra de hoy, con un borde blanco para que se vea también sobre lo oscuro.
    if (f.pais !== undefined) { const x = X(f.pais), arriba = y0 + grosor + 2; trazos.push({ tipo: 'rect', x: x - 2.6, y: redondo(arriba), ancho: 5.2, alto: redondo(grosor + 2.5), color: '#ffffff' }, { tipo: 'rect', x: x - 1.4, y: redondo(arriba), ancho: 2.8, alto: redondo(grosor + 2.5), color: PAIS_COLOR }) }
  })
  return { ancho, alto, trazos }
}

/** Cuántos puntos se movió cada dato aquí, en el departamento y en el país. A la derecha del cero subió; a la izquierda, bajó. */
export function movimientos(filas: Movimiento[], colores: string[], { ancho, tam }: Omit<Medida, 'alto'>): Dibujo {
  const trazos: Trazo[] = [], v = filas.flatMap((f) => f.cambios.filter((x) => x !== undefined)), alto = altoDe(filas.length, tam), lado = tam * 3.4
  const paso = marcas(Math.max(5, Math.max(0, ...v) - Math.min(0, ...v)))[1]!, desde = Math.floor(Math.min(0, ...v) / paso) * paso, hasta = Math.max(paso, Math.ceil(Math.max(0, ...v) / paso) * paso)
  const X = (n: number) => redondo(lado + ((n - desde) / (hasta - desde)) * (ancho - 2 * lado))
  for (let n = desde; n <= hasta + 1e-9; n += paso) trazos.push(...filas.map((_, i) => raya(X(n), i, tam, Math.abs(n) < 1e-9)), { tipo: 'texto', x: X(n), y: tam, texto: `${n > 0 ? '+' : ''}${numero(n, 1)}`, tam: tam * 0.9, color: SUAVE, ancla: 'medio' })
  filas.forEach((f, i) => {
    const y = renglon(i, tam), y0 = y + tam * NOMBRE, otras = f.cambios.length - 1, propia = tam * 1.12, delgada = otras ? (tam * CUERPO - propia) / otras - 2 : 0
    trazos.push({ tipo: 'texto', x: 0, y: y + tam * 1.05, texto: f.nombre, tam, color: TINTA })
    f.cambios.forEach((n, k) => {
      if (n === undefined) return
      const a = X(Math.min(0, n)), b = X(Math.max(0, n)), arriba = k ? y0 + propia + 2 + (k - 1) * (delgada + 2) : y0, grosor = k ? delgada : propia
      trazos.push({ tipo: 'rect', x: a, y: redondo(arriba), ancho: Math.max(1.5, b - a), alto: redondo(grosor), color: colores[k]! })
      // La barra del lugar es la gruesa y la única con su número; los otros están en el cuadro.
      if (!k) trazos.push({ tipo: 'texto', x: n < 0 ? a - tam * 0.4 : b + tam * 0.4, y: redondo(y0 + tam * 0.93), texto: `${n > 0 ? '+' : ''}${numero(n, 1)}`, tam, color: TINTA, negrita: true, ancla: n < 0 ? 'fin' : undefined })
    })
  })
  return { ancho, alto, trazos }
}

/** Hombres a la izquierda y mujeres a la derecha, de cada 100 habitantes. Barra ancha y clara, el primer censo; delgada y oscura, el último. */
export function piramide(grupos: number[], antes: { hombres: number[]; mujeres: number[] }, ahora: { hombres: number[]; mujeres: number[] }, { ancho, alto, tam }: Medida): Dibujo {
  const trazos: Trazo[] = [], techo = Math.ceil(Math.max(...antes.hombres, ...antes.mujeres, ...ahora.hombres, ...ahora.mujeres)), centro = tam * 2.9, mitad = ancho / 2 - centro - tam, arriba = tam * 1.8, piso = alto - tam * 1.9, h = (piso - arriba) / grupos.length
  const eje = [ancho / 2 - centro, ancho / 2 + centro] as const, X = (v: number, lado: 0 | 1) => redondo(eje[lado] + (lado ? 1 : -1) * (v / techo) * mitad), Y = (i: number) => piso - (i + 1) * h
  for (const lado of [0, 1] as const) {
    for (let v = 0; v <= techo; v += techo > 6 ? 2 : 1) trazos.push({ tipo: 'rect', x: X(v, lado), y: arriba, ancho: v ? 0.8 : 1.4, alto: piso - arriba, color: v ? REJA : SUAVE }, { tipo: 'texto', x: X(v, lado), y: piso + tam * 1.4, texto: `${v}%`, tam: tam * 0.9, color: SUAVE, ancla: 'medio' })
    trazos.push({ tipo: 'texto', x: X(techo / 2, lado), y: tam, texto: lado ? 'Mujeres' : 'Hombres', tam, color: TINTA, negrita: true, ancla: 'medio' })
    for (const [serie, color, parte] of [[antes, ANTES, 0.9], [ahora, AHORA, 0.42]] as const) (lado ? serie.mujeres : serie.hombres).forEach((v, i) => { const x = X(v, lado), alto = h * parte; trazos.push({ tipo: 'rect', x: Math.min(x, eje[lado]), y: redondo(Y(i) + (h - alto) / 2), ancho: Math.abs(x - eje[lado]), alto: redondo(alto), color }) })
  }
  grupos.forEach((g, i) => trazos.push({ tipo: 'texto', x: ancho / 2, y: Y(i) + h / 2 + tam * 0.33, texto: i === grupos.length - 1 ? `${g} o más` : `${g} a ${g + 4}`, tam: Math.min(tam * 0.9, h * 0.95), color: SUAVE, ancla: 'medio' }))
  return { ancho, alto, trazos }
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
