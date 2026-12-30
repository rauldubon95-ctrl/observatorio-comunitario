import type { DatosMapa } from './capas.ts'
import { numero } from './capas.ts'
import { cargar, cargarTopo } from './dibujo.ts'
import { archivoDe, descargar, M, SUAVE, type Documento, type Fila, type Formato } from './fichas.ts'
import { AHORA, ANTES, columnas, DEPTO_COLOR, lineas, movimientos, PAIS_COLOR, pares, piramide, pintar, PROPIO, type Dibujo, type Linea, type Movimiento, type Par } from './graficas.ts'
import { mapasDe } from './mapaficha.ts'
import { arribaDe, avisos, cambioAnual, cambioCensal, categorias, cuadroCensos, dondeHay, edadesDe, equivalencia, JUICIOS, leerCategoria, leerSeries, nombreCorto, puntos, textoCambio, valorDe, type ArchivoEdades, type ArchivoSeries, type DatosSeries, type Serie } from './series.ts'
import { hijos, nombreZona, ruta, territorio } from './territorio.ts'
import { PAIS } from '../sitio.ts'

export const archivoSeries = () => cargar<ArchivoSeries>('/geo/series.json')
export const EDADES = '/geo/edades.json'
const LLAVE = { pais: PAIS_COLOR, departamento: DEPTO_COLOR, propio: PROPIO, otro: '#1f8a70' }
/** Con quién se compara un lugar: el que se eligió, su departamento y el país. */
export const comparadosDe = (t: string, otro = '') => [...(otro && otro !== t ? [otro] : []), ...arribaDe(t).filter((z) => z !== otro)]
export const rotulo = (t: string) => { const x = territorio(t)!; return x.nivel === 1 ? `${x.nombre} (departamento)` : x.nivel === 2 ? `${x.nombre} (municipio)` : x.nombre }
const colorDe = (z: string, otro: string) => (z === otro ? LLAVE.otro : z === PAIS.codigo ? LLAVE.pais : LLAVE.departamento)

/** Las dos gráficas de una categoría. Solo entran los datos que van de 0 a 100: un conteo no cabe en la misma escala. */
export function graficasDe(d: DatosSeries, tema: string, t: string, otro = ''): { pares: Par[]; movimientos: Movimiento[]; colores: string[]; lugares: string[] } {
  const filas = cuadroCensos(d, tema, t).filas.filter((f) => f.s.forma === 'porcentaje' && !f.s.solo_niveles), lugares = [t, ...comparadosDe(t, otro)], nombre = (s: Serie) => s.corto ?? s.nombre
  return {
    pares: filas.map(({ s, c }) => ({ nombre: nombre(s), antes: c.desde.valor, ahora: c.hasta.valor, pais: t === PAIS.codigo ? undefined : cambioCensal(d, s.codigo, PAIS.codigo)?.hasta.valor })),
    movimientos: filas.map(({ s }) => ({ nombre: nombre(s), cambios: lugares.map((z) => cambioCensal(d, s.codigo, z)?.dif) })),
    colores: lugares.map((z) => (z === t ? AHORA : colorDe(z, otro))), lugares,
  }
}
/** Lo que explica una gráfica de una categoría. */
export const llavePares = (t: string) => [{ color: ANTES, texto: '2007' }, { color: AHORA, texto: '2024' }, ...(t === PAIS.codigo ? [] : [{ color: PAIS_COLOR, texto: 'El país en 2024' }])]
/** El mismo dato en varios lugares, una línea por lugar. Las series por departamento usan el departamento de cada uno. */
export function lineasDe(d: DatosSeries, codigo: string, t: string, otro = ''): { anios: number[]; lineas: Linea[]; lugares: string[] } {
  const s = d.serie(codigo), propio = dondeHay(s, t), segundo = otro ? dondeHay(s, otro) : '', lugares = [...new Set([propio, ...comparadosDe(propio, segundo)])]
  return { anios: s.periodos, lugares, lineas: lugares.map((z, i) => ({ nombre: rotulo(z), color: i ? colorDe(z, segundo) : LLAVE.propio, grosor: i ? 2 : 3.4, valores: d.de(codigo, z), rotular: !i })) }
}
const ANUALES_PROPIAS = ['nacimientos', 'defunciones', 'perdida_arboles', 'fallecidos_viales'], ANUALES_DEPARTAMENTO = ['pobreza', 'pobreza_extrema', 'ingreso_real', 'ingreso_hogar', 'desempleo', 'remesas_encuesta']
/** Nacen y mueren en el mismo cuadro: la distancia entre las dos líneas es cuánto crece la población sin contar a quien llega o se va. */
export const vidaDe = (d: DatosSeries, t: string): Linea[] => [{ nombre: 'Nacimientos', color: LLAVE.propio, grosor: 3, valores: d.de('nacimientos', t), rotular: true }, { nombre: 'Defunciones', color: '#b5391f', grosor: 3, valores: d.de('defunciones', t), rotular: true }]

/** Más o menos cuánto mide una categoría, para empezarla en otra hoja si no cabe entera. */
function altoCategoria(doc: Documento, d: DatosSeries, tema: string, t: string) {
  const { filas, notas, general } = cuadroCensos(d, tema, t), barras = filas.filter((f) => f.s.forma === 'porcentaje' && !f.s.solo_niveles).length
  return 190 + filas.length * 42 + (barras ? 120 + barras * 73.5 : 0) + [...notas, general].reduce((n, x) => n + doc.partir(x, doc.util, 15).length * 20 + 3, 0) + (tema === d.serie('ninez').tema ? 510 : 0)
}
/** Una categoría de los dos censos en una hoja: lo que dice, el cuadro, las dos gráficas y las notas al pie. Es la misma en el informe completo y suelta. */
function pintarCategoria(doc: Documento, d: DatosSeries, tema: string, t: string, otro: string, edades?: ArchivoEdades, titular = true) {
  const { l } = doc, { filas, notas, general } = cuadroCensos(d, tema, t), otros = comparadosDe(t, otro), g = graficasDe(d, tema, t, otro), califica = filas.some((f) => f.s.mejor), medio = (doc.util - 56) / 2, tam = titular ? 15 : 13.8
  const dibujos = [pares(g.pares, { ancho: medio, tam }), movimientos(g.movimientos, g.colores, { ancho: medio, tam })] as const
  if (titular) doc.titulo(tema, 27, 60)
  doc.parrafo(leerCategoria(d, tema, t).join(' '), { tam: 19.5, despues: 6 })
  const ancho = { dato: otros.length > 2 ? 0.3 : 0.35, valor: 0.095, cambio: 0.13, juicio: califica ? 0.11 : 0 }, resto = otros.length ? (1 - ancho.dato - 2 * ancho.valor - ancho.cambio - ancho.juicio) / otros.length : 0
  doc.tabla([{ titulo: 'Dato', ancho: otros.length ? ancho.dato : 0.45 }, { titulo: '2007', ancho: ancho.valor, derecha: true }, { titulo: '2024', ancho: ancho.valor, derecha: true }, { titulo: 'Cambio aquí', ancho: ancho.cambio, derecha: true }, ...(califica ? [{ titulo: 'Lectura', ancho: ancho.juicio, derecha: true }] : []), ...otros.map((z) => ({ titulo: z === otro ? `Cambio en ${rotulo(z)}` : `Cambio en el ${z === PAIS.codigo ? 'país' : 'departamento'}`, ancho: resto, derecha: true }))],
    [{ filas: filas.map(({ s, c, juicio, notas: n }): Fila => ({ celdas: [`${s.nombre}${n.length ? ` (${n.join(', ')})` : ''}`, valorDe(c.desde.valor, s), valorDe(c.hasta.valor, s), textoCambio(c, s), ...(califica ? [JUICIOS[juicio]] : []), ...otros.map((z) => textoCambio(cambioCensal(d, s.codigo, z), s))], fuerte: 3, nota: s.base || s.forma === 'conteo' || /^(Hogares|Viviendas|Personas por|Mujeres, de)/.test(s.nombre) || s.unidad === s.nombre ? undefined : s.unidad })) }], 18)
  if (g.pares.length) {
    // Las dos gráficas van lado a lado, a la misma altura: cada dato queda en el mismo renglón.
    const llaves = [llavePares(t), g.lugares.map((z, i) => ({ color: g.colores[i]!, texto: z === t ? 'Aquí' : z === PAIS.codigo ? 'El país' : rotulo(z) }))]
    doc.cabe(dibujos[0].alto + 92)
    const arriba = doc.y, fondo = [0, 1].map((k) => {
      const x = M + k * (medio + 56); doc.y = arriba
      doc.parrafo(k ? 'Cuánto cambió, en puntos' : 'Cómo estaba y cómo está, de cada 100', { tam: 18, negrita: true, x, ancho: medio, despues: 4 }); doc.leyenda(llaves[k]!, { desde: x, hasta: x + medio, tam: 14.5 })
      return doc.y
    }), y = Math.max(...fondo) + 4
    dibujos.forEach((g, k) => pintar(l, g, M + k * (medio + 56), y)); doc.y = y + dibujos[0].alto + 4
  }
  if (edades && tema === d.serie('ninez').tema) {
    doc.cabe(560); doc.parrafo('Edades de la población, de cada 100 habitantes', { tam: 18, negrita: true, despues: 4 }); doc.leyenda(llavePares(PAIS.codigo), { tam: 14.5 })
    pintar(l, piramide(edades.grupos, edadesDe(edades, t, 2007), edadesDe(edades, t, 2024), { ancho: doc.util, alto: 440, tam: 15 }), M, doc.y); doc.y += 452
  }
  notas.forEach((n, i) => doc.parrafo(`(${i + 1}) ${n}`, { tam: 15, color: SUAVE, despues: 3 })); if (general) doc.parrafo(general, { tam: 15, color: SUAVE, despues: 3 })
  doc.y += 6
}
const COMO_LEER = '«Cambio» va en puntos cuando el dato es un porcentaje: de 10% a 15% son 5 puntos. «Mejoró» o «Empeoró» solo se escribe donde hay acuerdo sobre qué es mejor, como tener agua o saber leer; en lo demás el cambio se muestra sin calificarlo.'
const subtitulo = (t: string) => { const x = territorio(t)!, c = ruta(t); return x.nivel === 0 ? 'Departamentos, municipios y distritos' : x.nivel === 1 ? `Departamento de ${PAIS.nombre}` : x.nivel === 2 ? `Municipio de ${c[1]!.nombre}` : `Distrito de ${c[2]!.nombre}, ${c[1]!.nombre}` }

/** Una sola categoría, para llevarla a una reunión o pegarla en un documento. */
export function informeCategoria(formato: Formato, d: DatosSeries, tema: string, t: string, otro = '', edades?: ArchivoEdades) {
  const x = territorio(t)!, usadas = [...new Set(cuadroCensos(d, tema, t).filas.flatMap((f) => f.s.fuentes))].map((f) => d.fuentes[f]!.nombre)
  return descargar(formato, `2007-y-2024-${archivoDe(tema)}-${archivoDe(x.nombre)}`, `${tema} en ${x.nombre}, 2007 y 2024`, (doc) => {
    doc.cabecera(x.nombre, `${tema}, 2007 y 2024. ${subtitulo(t)}`)
    pintarCategoria(doc, d, tema, t, otro, edades, false)
    doc.parrafo(COMO_LEER, { tam: 15, color: SUAVE, despues: 6 }); doc.parrafo(`${equivalencia(t)} Fuentes: ${usadas.join('; ')}.`, { tam: 15, color: SUAVE })
  }, { crece: true })
}

/** El informe de series de un lugar. La imagen trae la lectura y las categorías de los dos censos, con sus cuadros y gráficas; el PDF agrega lo de cada año, los valores y cómo se comparó. */
export async function informeSeries(formato: Formato, d: DatosSeries, mapa: DatosMapa, t: string, otro = '', edades?: ArchivoEdades) {
  const x = territorio(t)!, otros = comparadosDe(t, otro), frases = leerSeries(d, t), donde = x.nivel ? (await mapasDe(await cargarTopo(), mapa, t)).ubicacion(300, 172) : undefined
  const c = (codigo: string, z = t) => cambioCensal(d, codigo, z)
  const marca = (s: Serie) => `${s.nombre}${s.comparable ? '' : ' *'}`

  return descargar(formato, `series-${archivoDe(x.nombre)}`, `Series de tiempo de ${x.nombre}`, (doc: Documento) => {
    const { l } = doc, ancho = doc.util
    const grafica = (g: Dibujo) => { doc.cabe(g.alto + 6); pintar(l, g, M, doc.y); doc.y += g.alto + 6 }
    const llave = (partes: { color: string; texto: string }[]) => doc.leyenda(partes, { tam: 17 })
    const nota = (texto: string) => doc.parrafo(texto, { tam: 15.5, color: SUAVE })
    doc.cabecera(x.nombre, `Cómo ha cambiado. ${subtitulo(t)}`)

    // Dónde queda, qué era en 2007 y tres cifras.
    const y = doc.y, izquierda = donde ? 336 : 0
    if (donde) { l.imagen(donde, M, y, 300, 172); l.rect(M, y, 300, 172, { trazo: '#cdd4ea', grosor: 1.2 }) }
    const lineasTexto = doc.partir(equivalencia(t), ancho - izquierda, 20)
    lineasTexto.forEach((r, i) => l.texto(r, M + izquierda, y + 20 + i * 27, 20, '#151c40'))
    const cifras = (['poblacion', 'hogares', 'mayores'] as const).flatMap((k) => { const v = c(k), s = d.serie(k); return v ? [[k === 'mayores' ? 'tiene 60 años o más' : s.unidad, valorDe(v.hasta.valor, s), `${valorDe(v.desde.valor, s)} en ${v.desde.anio} (${textoCambio(v, s)})`]] : [] })
    const yc = y + Math.max(lineasTexto.length * 27 + 22, donde ? 84 : 0), paso = (ancho - izquierda) / 3
    cifras.forEach(([que, hoy, antes], i) => { const a = M + izquierda + i * paso; l.texto(hoy!, a, yc + 36, 36, '#151c40', true); l.texto(que!, a, yc + 62, 18, SUAVE); l.texto(antes!, a, yc + 86, 16.5, SUAVE) })
    doc.y = Math.max(y + (donde ? 172 : 0), yc + 92) + 18

    doc.titulo('Qué cambió', 27, 80)
    for (const f of frases) {
      const r = doc.partir(f, ancho - 26, 19.5)
      doc.cabe(r.length * 26 + 8)
      l.circulo(M + 6, doc.y + 17, 4, { relleno: DEPTO_COLOR })
      r.forEach((texto, i) => l.texto(texto, M + 26, doc.y + 23 + i * 26, 19.5, '#151c40')); doc.y += r.length * 26 + 9
    }
    nota('Estas frases salen de reglas fijas aplicadas a los datos: dicen qué cambió, no por qué.')

    doc.titulo('2007 y 2024, por categoría', 27, 330)
    doc.tabla([{ titulo: 'Categoría', ancho: 0.2 }, { titulo: 'En pocas palabras', ancho: 0.8 }], [{ filas: categorias(d).map((tema) => ({ celdas: [tema, leerCategoria(d, tema, t).join(' ')], fuerte: 0 })) }], 18)
    nota(COMO_LEER)
    // Una categoría no se parte entre dos hojas: su cuadro y sus gráficas se leen juntos.
    for (const tema of categorias(d)) { doc.cabe(altoCategoria(doc, d, tema, t)); pintarCategoria(doc, d, tema, t, otro, edades) }
    if (formato !== 'pdf') return nota(`Fuentes: ${Object.values(d.fuentes).map((f) => f.nombre).join('; ')}.`)

    const adentro = hijos(t)
    if (adentro.length > 1) {
      const agua = d.serie('agua_chorro'), red = d.serie('internet'), gente = d.serie('poblacion')
      doc.titulo(x.nivel === 0 ? 'Por departamento' : x.nivel === 1 ? 'Sus municipios' : 'Sus distritos', 27, 160)
      doc.tabla([{ titulo: x.nivel === 0 ? 'Departamento' : x.nivel === 1 ? 'Municipio' : 'Distrito', ancho: 0.28 }, { titulo: 'Población 2007', ancho: 0.12, derecha: true }, { titulo: 'Población 2024', ancho: 0.12, derecha: true }, { titulo: 'Cambio', ancho: 0.1, derecha: true }, { titulo: 'Con chorro 2007', ancho: 0.095, derecha: true }, { titulo: 'Con chorro 2024', ancho: 0.095, derecha: true }, { titulo: 'Con internet 2007', ancho: 0.095, derecha: true }, { titulo: 'Con internet 2024', ancho: 0.095, derecha: true }],
        [{ filas: adentro.map((h): Fila => { const p = c('poblacion', h.codigo)!, a = c('agua_chorro', h.codigo)!, i = c('internet', h.codigo)!; return { celdas: [h.nombre + (d.dudosos.includes(h.codigo) ? ' **' : ''), numero(p.desde.valor), numero(p.hasta.valor), textoCambio(p, gente), valorDe(a.desde.valor, agua), valorDe(a.hasta.valor, agua), valorDe(i.desde.valor, red), valorDe(i.hasta.valor, red)], fuerte: 3 } }) }], 17.5)
      if (adentro.some((h) => d.dudosos.includes(h.codigo))) nota('** Los nacimientos y las defunciones registrados no siguen ese cambio de población. Puede ser que los dos censos no hayan contado igual a las comunidades que están cerca del límite.')
    }

    // Lo que se mide cada año.
    doc.titulo('Año por año', 27, 420)
    const larga = puntos(d, 'poblacion', t)
    if (larga.length > 2) {
      doc.parrafo('Población desde 1930', { tam: 21, negrita: true, despues: 4 })
      grafica(lineas(larga.map((p) => p.anio), [{ nombre: x.nombre, color: LLAVE.propio, grosor: 3.4, valores: larga.map((p) => p.valor), rotular: true }], { ancho, alto: 300, tam: 16 }))
      nota('Un punto por censo: 1930, 1950, 1961, 1971, 1992, 2007 y 2024.')
    }
    const contar = (codigo: string) => { const partes = [t, ...otros].flatMap((z) => { const v = cambioAnual(d, codigo, z); return v ? [`${z === t ? x.nombre : nombreCorto(z)}, ${textoCambio(v, d.serie(codigo))}`] : [] }); return partes.length ? `${d.serie(codigo).nombre}, promedio de los tres últimos años frente al de los tres primeros: ${partes.join('; ')}.` : '' }
    doc.cabe(380); doc.parrafo('Nacimientos y defunciones', { tam: 21, negrita: true, despues: 4 })
    const vida = vidaDe(d, t); llave(vida.map((v) => ({ color: v.color, texto: v.nombre })))
    grafica(lineas(d.serie('nacimientos').periodos, vida, { ancho, alto: 300, tam: 16 }))
    nota(`${contar('nacimientos')} ${contar('defunciones')}`)
    const arboles = d.serie('perdida_arboles')
    doc.cabe(380); doc.parrafo('Hectáreas que perdieron sus árboles', { tam: 21, negrita: true, despues: 4 })
    llave([{ color: '#a9d3a4', texto: 'Cada año' }, { color: AHORA, texto: 'Promedio de tres años' }])
    grafica(columnas(arboles.periodos, d.de('perdida_arboles', t), { ancho, alto: 280, tam: 16 }, { color: '#a9d3a4', promedio: true }))
    nota(`${arboles.descripcion} ${arboles.nota}`)
    doc.cabe(300); doc.parrafo('Personas fallecidas en siniestros viales', { tam: 21, negrita: true, despues: 4 })
    grafica(columnas(d.serie('fallecidos_viales').periodos, d.de('fallecidos_viales', t), { ancho, alto: 230, tam: 17 }, { color: ANTES }))
    nota(d.serie('fallecidos_viales').descripcion)

    const z = dondeHay(d.serie('pobreza'), t)
    doc.titulo(z === t ? 'Pobreza, ingreso y empleo' : `Pobreza, ingreso y empleo en ${nombreCorto(z)}`, 27, 400)
    if (z !== t) doc.parrafo('La encuesta de hogares solo publica resultados por departamento. No existe este dato por municipio ni por distrito.', { tam: 19 })
    for (const codigo of ['pobreza', 'ingreso_real', 'desempleo', 'remesas_encuesta']) {
      const s = d.serie(codigo), v = lineasDe(d, codigo, t, otro)
      doc.cabe(340); doc.parrafo(`${s.nombre}, ${s.unidad}`, { tam: 20, negrita: true, despues: 4 })
      llave(v.lineas.map((r) => ({ color: r.color, texto: r.nombre })))
      grafica(lineas(v.anios, v.lineas, { ancho, alto: 250, tam: 16 }, { unidad: s.forma === 'porcentaje' ? '%' : '', decimales: s.decimales }))
    }
    nota('Donde la línea se corta no hay dato: en 2020 y 2024 solo se publicó el total del país. Es una encuesta y tiene margen de error: una diferencia de pocos puntos entre dos años seguidos no demuestra un cambio.')

    doc.titulo('Los valores de cada año', 27, 500)
    const porAnio = (codigos: string[], lugar: string) => {
      const ss = codigos.map((k) => d.serie(k)), anios = [...new Set(ss.flatMap((s) => s.periodos))].sort((a, b) => a - b), w = 0.9 / ss.length
      doc.tabla([{ titulo: 'Año', ancho: 0.1 }, ...ss.map((s) => ({ titulo: s.codigo === 'perdida_arboles' ? 'Árboles perdidos, hectáreas' : (s.corto ?? s.nombre), ancho: w, derecha: true }))], [{ filas: anios.map((a) => ({ celdas: [String(a), ...ss.map((s) => { const v = d.de(s.codigo, lugar)[s.periodos.indexOf(a)]; return v === null || v === undefined ? '' : valorDe(v, s) })] })) }], 16)
    }
    doc.parrafo(nombreZona(t), { tam: 20, negrita: true, despues: 2 }); porAnio(ANUALES_PROPIAS, t)
    doc.cabe(300); doc.parrafo(nombreZona(z), { tam: 20, negrita: true, despues: 2 }); porAnio(ANUALES_DEPARTAMENTO, z)
    nota('Una celda vacía significa sin dato. No significa cero.')

    doc.titulo('Cómo se comparó', 27, 160)
    doc.parrafo('Cada municipio de 2007 es hoy un distrito, por la ley de reestructuración municipal aprobada en junio de 2023 y vigente desde el 1 de mayo de 2024. Para saber cuánto había en 2007 en los municipios de hoy se sumaron los conteos de sus distritos y con esa suma se calculó el porcentaje: nunca se promediaron porcentajes. Ningún dato que falte se rellenó ni se estimó.', { tam: 19 })
    for (const s of d.series.filter((s) => s.nota)) doc.parrafo(`${marca(s)}. ${s.nota}`, { tam: 17, despues: 7 })
    const conBase = d.series.find((s) => s.base); if (conBase) doc.parrafo(`Agua, saneamiento, electricidad, leña y alquiler. ${avisos(conBase).at(-1)}`, { tam: 17, despues: 7 })
    doc.titulo('Lo que no se puede comparar', 27, 120)
    for (const n of d.no_comparables) doc.parrafo(`${n.dato}. ${n.razon}`, { tam: 17, despues: 7 })
    doc.titulo('Fuentes', 27, 80)
    for (const f of Object.values(d.fuentes)) { doc.parrafo(`${f.nombre}. ${f.institucion}.`, { tam: 17, despues: 0 }); doc.parrafo(f.enlace, { tam: 14, color: SUAVE, despues: 8 }) }
  }, { crece: true })
}
