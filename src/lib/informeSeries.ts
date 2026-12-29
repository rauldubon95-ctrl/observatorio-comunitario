import type { DatosMapa } from './capas.ts'
import { numero } from './capas.ts'
import { cargar, cargarTopo } from './dibujo.ts'
import { archivoDe, descargar, M, SUAVE, type Celda, type Documento, type Fila, type Formato } from './fichas.ts'
import { AHORA, ANTES, columnas, DEPTO_COLOR, lineas, PAIS_COLOR, pesas, pintar, PROPIO, type Dibujo, type Linea, type Pesa } from './graficas.ts'
import { mapasDe } from './mapaficha.ts'
import { arribaDe, avisos, cambioAnual, cambioCensal, dondeHay, equivalencia, leerSeries, nombreCorto, puntos, textoCambio, valorDe, type ArchivoSeries, type DatosSeries, type Serie } from './series.ts'
import { hijos, nombreZona, ruta, territorio } from './territorio.ts'
import { PAIS } from '../sitio.ts'

export const archivoSeries = () => cargar<ArchivoSeries>('/geo/series.json')
const LLAVE = { pais: PAIS_COLOR, departamento: DEPTO_COLOR, propio: PROPIO, otro: '#1f8a70' }
/** Con quién se compara un lugar: el que se eligió, su departamento y el país. */
export const comparadosDe = (t: string, otro = '') => [...(otro && otro !== t ? [otro] : []), ...arribaDe(t).filter((z) => z !== otro)]
export const rotulo = (t: string) => { const x = territorio(t)!; return x.nivel === 1 ? `${x.nombre} (departamento)` : x.nivel === 2 ? `${x.nombre} (municipio)` : x.nombre }
const colorDe = (z: string, otro: string) => (z === otro ? LLAVE.otro : z === PAIS.codigo ? LLAVE.pais : LLAVE.departamento)

/** Las series de los censos que van de 0 a 100, en el orden del catálogo. */
export const filasPesas = (d: DatosSeries, t: string): Pesa[] => d.series.filter((s) => s.censal && s.forma === 'porcentaje').flatMap((s) => { const c = cambioCensal(d, s.codigo, t), n = cambioCensal(d, s.codigo, PAIS.codigo); return c && n ? [{ tema: s.tema, nombre: s.corto ?? s.nombre, antes: c.desde.valor, ahora: c.hasta.valor, pais: t === PAIS.codigo ? undefined : n.hasta.valor }] : [] })
/** El mismo dato en varios lugares, una línea por lugar. Las series por departamento usan el departamento de cada uno. */
export function lineasDe(d: DatosSeries, codigo: string, t: string, otro = ''): { anios: number[]; lineas: Linea[]; lugares: string[] } {
  const s = d.serie(codigo), propio = dondeHay(s, t), segundo = otro ? dondeHay(s, otro) : '', lugares = [...new Set([propio, ...comparadosDe(propio, segundo)])]
  return { anios: s.periodos, lugares, lineas: lugares.map((z, i) => ({ nombre: rotulo(z), color: i ? colorDe(z, segundo) : LLAVE.propio, grosor: i ? 2 : 3.4, valores: d.de(codigo, z), rotular: !i })) }
}
const ANUALES_PROPIAS = ['nacimientos', 'defunciones', 'perdida_arboles', 'fallecidos_viales'], ANUALES_DEPARTAMENTO = ['pobreza', 'pobreza_extrema', 'ingreso_real', 'ingreso_hogar', 'desempleo', 'remesas_encuesta']
/** Nacen y mueren en el mismo cuadro: la distancia entre las dos líneas es cuánto crece la población sin contar a quien llega o se va. */
export const vidaDe = (d: DatosSeries, t: string): Linea[] => [{ nombre: 'Nacimientos', color: LLAVE.propio, grosor: 3, valores: d.de('nacimientos', t), rotular: true }, { nombre: 'Defunciones', color: '#b5391f', grosor: 3, valores: d.de('defunciones', t), rotular: true }]

/** El informe de series de un lugar. La imagen trae la lectura, la gráfica y el cuadro de los censos; el PDF agrega lo de cada año, los valores y cómo se comparó. */
export async function informeSeries(formato: Formato, d: DatosSeries, mapa: DatosMapa, t: string, otro = '') {
  const x = territorio(t)!, camino = ruta(t), otros = comparadosDe(t, otro), frases = leerSeries(d, t), donde = x.nivel ? (await mapasDe(await cargarTopo(), mapa, t)).ubicacion(300, 172) : undefined
  const sub = x.nivel === 0 ? 'Departamentos, municipios y distritos' : x.nivel === 1 ? `Departamento de ${PAIS.nombre}` : x.nivel === 2 ? `Municipio de ${camino[1]!.nombre}` : `Distrito de ${camino[2]!.nombre}, ${camino[1]!.nombre}`
  const censales = d.series.filter((s) => s.censal), temas = [...new Set(censales.map((s) => s.tema))], c = (codigo: string, z = t) => cambioCensal(d, codigo, z)
  const marca = (s: Serie) => `${s.nombre}${s.comparable ? '' : ' *'}`

  return descargar(formato, `series-${archivoDe(x.nombre)}`, `Series de tiempo de ${x.nombre}`, (doc: Documento) => {
    const { l } = doc, ancho = doc.util
    const grafica = (g: Dibujo) => { doc.cabe(g.alto + 6); pintar(l, g, M, doc.y); doc.y += g.alto + 6 }
    const llave = (partes: { color: string; texto: string }[]) => doc.leyenda(partes, { tam: 17 })
    const nota = (texto: string) => doc.parrafo(texto, { tam: 15.5, color: SUAVE })
    doc.cabecera(x.nombre, `Cómo ha cambiado. ${sub}`)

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

    // De dos en dos temas, para que ninguna gráfica quede partida entre dos hojas.
    const datos = filasPesas(d, t), partes = Array.from({ length: Math.ceil(temas.length / 2) }, (_, i) => datos.filter((f) => temas.slice(2 * i, 2 * i + 2).includes(f.tema))).filter((p) => p.length).map((p) => pesas(p, { ancho, tam: 16 }, datos))
    doc.titulo('Los dos censos, de un vistazo', 27, partes[0]!.alto + 45)
    nota(`De cada 100 personas, hogares o viviendas, según el dato. Círculo claro, 2007; círculo oscuro, 2024${x.nivel ? '; triángulo, el país en 2024' : ''}.`)
    partes.forEach(grafica)

    doc.titulo('Censos de 2007 y 2024', 27, 260)
    const anchoDato = otros.length > 2 ? 0.34 : otros.length > 1 ? 0.4 : 0.46, resto = (1 - anchoDato) / (3 + otros.length)
    const columnasTabla: Celda[] = [{ titulo: 'Dato', ancho: anchoDato }, { titulo: '2007', ancho: resto, derecha: true }, { titulo: '2024', ancho: resto, derecha: true }, { titulo: 'Cambio aquí', ancho: resto, derecha: true }, ...otros.map((z) => ({ titulo: z === otro ? `Cambio en ${rotulo(z)}` : `Cambio en el ${z === PAIS.codigo ? 'país' : 'departamento'}`, ancho: resto, derecha: true }))]
    doc.tabla(columnasTabla, temas.map((tema) => ({ titulo: tema, filas: censales.filter((s) => s.tema === tema).flatMap((s): Fila[] => { const v = c(s.codigo); return v ? [{ celdas: [marca(s), valorDe(v.desde.valor, s), valorDe(v.hasta.valor, s), textoCambio(v, s), ...otros.map((z) => textoCambio(c(s.codigo, z), s))], fuerte: 3, nota: s.forma === 'conteo' || /^(Hogares|Viviendas|Personas por)/.test(s.nombre) ? undefined : s.unidad }] : [] }) })), 18)
    nota(`En los porcentajes, el cambio va en puntos: de 10% a 15% son 5 puntos. * La pregunta cambió entre los dos censos: lea la nota ${formato === 'pdf' ? 'al final' : 'en la página de Análisis'} antes de compararlo.`)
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
