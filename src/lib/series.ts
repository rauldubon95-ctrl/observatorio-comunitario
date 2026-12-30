import { NIVELES, numero, type DatosMapa } from './capas.ts'
import { hijos, ruta, territorio, TERRITORIOS } from './territorio.ts'
import type { Nivel } from './tipos.ts'
import { PAIS } from '../sitio.ts'

export type Serie = {
  codigo: string; tema: string; nombre: string; corto?: string; unidad: string; decimales: number; forma: 'conteo' | 'porcentaje' | 'razon' | 'monto'; descripcion: string; nota: string
  periodos: number[]; /** El más detallado que tiene. */ nivel: Nivel; /** El dato del mapa que da el último valor. */ mapa?: string; /** Un censo contó hogares y el otro, viviendas. */ base: boolean
  /** Sale de los censos de 2007 y 2024. Las demás se miden cada año. */ censal: boolean; /** Falso si cambió la pregunta o el método: se muestra con aviso. */ comparable: boolean; fuentes: string[]
  /** Hacia dónde es una mejora. Sin esto, el cambio se muestra pero no se califica. */ mejor?: 'sube' | 'baja'; /** Se muestran los dos años, pero no el cambio: las preguntas no miden lo mismo. */ solo_niveles?: boolean; /** Sale en los cuadros, no en las frases del lugar. */ detalle?: boolean
}
export type FuenteSerie = { nombre: string; institucion: string; enlace: string }
type Valor = number | null
export type ArchivoSeries = { fuentes: Record<string, FuenteSerie>; no_comparables: { dato: string; razon: string }[]; dudosos: string[]; territorios: string[]; series: Serie[]; valores: Record<string, (Valor[] | 0)[]> }
export type DatosSeries = Pick<ArchivoSeries, 'fuentes' | 'no_comparables' | 'dudosos' | 'series'> & {
  serie: (codigo: string) => Serie
  /** Un valor por periodo. Vacío si la serie no existe en ese nivel. */
  de: (codigo: string, territorio: string) => Valor[]
}
/** Lo de antes no cambia y vive en un archivo. El último censo se toma de la base, igual que en el mapa: si allá se corrige un dato, aquí también. */
export function armarSeries(a: ArchivoSeries, mapa?: DatosMapa): DatosSeries {
  const fila = new Map(a.territorios.map((t, i) => [t, i])), por = new Map(a.series.map((s) => [s.codigo, s]))
  return {
    fuentes: a.fuentes, no_comparables: a.no_comparables, dudosos: a.dudosos, series: a.series, serie: (c) => por.get(c)!,
    de: (c, t) => {
      const v = a.valores[c]?.[fila.get(t) ?? -1]
      if (!v) return []
      const s = por.get(c)!, vigente = s.mapa && t !== PAIS.codigo ? mapa?.en(s.mapa, t) : undefined
      return vigente === undefined ? v : [...v.slice(0, -1), vigente]
    },
  }
}

/** El territorio donde sí existe la serie: el pedido o, si solo se publica por departamento, su departamento. */
export const dondeHay = (s: Serie, t: string) => (territorio(t)!.nivel > s.nivel ? ruta(t)[1]!.codigo : t)
export type Punto = { anio: number; valor: number }
export const puntos = (d: DatosSeries, codigo: string, t: string): Punto[] => { const s = d.serie(codigo); return d.de(codigo, t).flatMap((valor, i) => (valor === null ? [] : [{ anio: s.periodos[i]!, valor }])) }

export type Cambio = { desde: Punto; hasta: Punto; /** Diferencia en la unidad de la serie. */ dif: number; /** Diferencia en porcentaje del primer valor. */ pct: number; /** En una serie de porcentajes, los puntos; en las demás, el porcentaje. */ medida: number }
const comparar = (s: Serie, desde: Punto, hasta: Punto): Cambio => {
  const dif = hasta.valor - desde.valor, pct = desde.valor ? (100 * dif) / desde.valor : NaN
  return { desde, hasta, dif, pct, medida: s.forma === 'porcentaje' ? dif : pct }
}
/** De un censo al siguiente: siempre los dos últimos. */
export function cambioCensal(d: DatosSeries, codigo: string, t: string): Cambio | undefined {
  const [a, b] = puntos(d, codigo, t).slice(-2)
  return a && b ? comparar(d.serie(codigo), a, b) : undefined
}
const media = (p: Punto[]) => p.reduce((n, x) => n + x.valor, 0) / p.length
export type Tramos = Cambio & { primeros: number[]; ultimos: number[] }
/** De los tres primeros años con dato a los tres últimos: un solo año alto o bajo no decide la tendencia. */
export function cambioAnual(d: DatosSeries, codigo: string, t: string): Tramos | undefined {
  const p = puntos(d, codigo, t)
  if (p.length < 6) return undefined
  const a = p.slice(0, 3), b = p.slice(-3)
  return { ...comparar(d.serie(codigo), { anio: a[0]!.anio, valor: media(a) }, { anio: b[2]!.anio, valor: media(b) }), primeros: a.map((x) => x.anio), ultimos: b.map((x) => x.anio) }
}

export const valorDe = (n: number, s: Serie) => `${s.forma === 'monto' ? '$' : ''}${numero(n, s.decimales)}${s.forma === 'porcentaje' ? '%' : ''}`
const signo = (n: number, decimales: number) => { const t = numero(Math.abs(n), decimales); return `${t === '0' ? '' : n > 0 ? '+' : '-'}${t}` }
/** «+12.3 puntos» en los porcentajes, «+36%» en los conteos y los montos, «-0.9» en las razones. */
export function textoCambio(c: Cambio | undefined, s: Serie): string {
  if (!c) return 'Sin dato'
  if (s.solo_niveles) return 'No se compara'
  if (s.forma === 'porcentaje') { const n = signo(c.dif, 1); return `${n} ${/^[+-]1$/.test(n) ? 'punto' : 'puntos'}` }
  if (s.forma === 'razon') return signo(c.dif, s.decimales)
  return Number.isFinite(c.pct) ? `${signo(c.pct, Math.abs(c.pct) < 10 ? 1 : 0)}%` : 'Sin dato'
}
const minuscula = (t: string) => t[0]!.toLowerCase() + t.slice(1)
const lista = (x: string[], coma = ', ') => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(coma)}${coma === ', ' ? ' y ' : '; y '}${x.at(-1)}`)
/** Años seguidos como tramo: «de 2000 a 2002». Con huecos, uno por uno: «en 2022, 2023 y 2025». */
export const tramo = (a: number[]) => (a.at(-1)! - a[0]! === a.length - 1 && a.length > 1 ? `de ${a[0]} a ${a.at(-1)}` : `en ${lista(a.map(String))}`)
const masMenos = (pct: number) => (Math.abs(pct) < 0.5 ? 'casi igual' : `${numero(Math.abs(pct), Math.abs(pct) < 10 ? 1 : 0)}% ${pct > 0 ? 'más' : 'menos'}`)

/** Qué era este lugar en 2007. Los 44 municipios de hoy no existían. */
export function equivalencia(t: string): string {
  const x = territorio(t)!, camino = ruta(t)
  if (x.nivel === 0) return 'En 2007 el país tenía 262 municipios. Desde el 1 de mayo de 2024 son 44, y los 262 de antes se llaman distritos.'
  if (x.nivel === 1) return `El departamento es el mismo. Los ${TERRITORIOS.filter((y) => y.nivel === 3 && y.codigo.startsWith(`${t}-`)).length} municipios que tenía en 2007 hoy son distritos, agrupados en ${hijos(t).length} municipios.`
  if (x.nivel === 3) return `En 2007, ${x.nombre} era un municipio. Desde el 1 de mayo de 2024 es un distrito del municipio de ${camino[2]!.nombre}.`
  const suyos = hijos(t).map((h) => h.nombre)
  return suyos.length === 1 ? `Este municipio corresponde al que en 2007 se llamaba ${suyos[0]}.` : `Este municipio no existía en 2007. Reúne a los que entonces eran ${suyos.length} municipios: ${lista(suyos)}. Su valor de 2007 es la suma de todos ellos.`
}
/** Los niveles con que se compara un lugar, de cerca a lejos. */
export const arribaDe = (t: string) => ruta(t).slice(0, -1).filter((x) => x.nivel < 2).reverse().map((x) => x.codigo)
export const nombreCorto = (t: string) => { const x = territorio(t)!; return x.nivel === 0 ? 'el país' : x.nivel === 1 ? `el departamento de ${x.nombre}` : x.nombre }

const censales = (d: DatosSeries) => d.series.filter((s) => s.censal && s.forma === 'porcentaje' && !s.detalle)
/** Lo que dicen los números de un lugar, en frases. Cada una sale de una regla fija: describe el cambio, no explica su causa. */
export function leerSeries(d: DatosSeries, t: string): string[] {
  const frases: string[] = [], pais = PAIS.codigo, x = territorio(t)!, sujeto = x.nivel === 0 ? 'El país' : x.nivel === 1 ? `El departamento de ${x.nombre}` : x.nombre
  const c = (s: string, z = t) => cambioCensal(d, s, z), gente = c('poblacion'), hogares = c('hogares'), tamano = c('personas_hogar')
  if (gente) {
    const otros = arribaDe(t).flatMap((z) => { const o = c('poblacion', z); return o ? [`${nombreCorto(z)}, ${masMenos(o.pct)}`] : [] })
    frases.push(`${sujeto} tenía ${numero(gente.desde.valor)} habitantes en ${gente.desde.anio} y ${numero(gente.hasta.valor)} en ${gente.hasta.anio}: ${masMenos(gente.pct)}.${otros.length ? ` En el mismo tiempo, ${otros.join('; ')}.` : ''}`)
  }
  if (x.nivel === 3 && d.dudosos.includes(t)) frases.push('Ese cambio de población hay que tomarlo con cuidado. Los nacimientos y las defunciones registrados aquí no lo siguen, y puede ser que los dos censos no hayan contado igual a las comunidades que están cerca del límite. Los porcentajes son más seguros que los totales.')
  if (hogares && tamano) frases.push(`Los hogares pasaron de ${numero(hogares.desde.valor)} a ${numero(hogares.hasta.valor)}, ${masMenos(hogares.pct)}, y ${tamano.dif < 0 ? 'son más pequeños' : 'no son más pequeños'}: de ${numero(tamano.desde.valor, 1)} a ${numero(tamano.hasta.valor, 1)} personas.`)
  const mayores = c('mayores'), carga = c('dependencia')
  if (mayores && carga) frases.push(`Las personas de 60 años o más pasaron de ${numero(mayores.desde.valor, 1)}% a ${numero(mayores.hasta.valor, 1)}% de la población. Por cada 100 personas de 15 a 64 años había ${numero(carga.desde.valor)} menores o mayores de esa edad; en ${carga.hasta.anio} había ${numero(carga.hasta.valor)}.`)

  const todos = censales(d).flatMap((s) => { const y = c(s.codigo), n = c(s.codigo, pais); return y && n ? [{ s, y, n }] : [] })
  const grandes = [...todos].filter((o) => o.s.comparable).sort((a, b) => Math.abs(b.y.dif) - Math.abs(a.y.dif)).slice(0, 3)
  if (grandes.length) frases.push(`Lo que más cambió entre los dos censos: ${lista(grandes.map(({ s, y }) => `${minuscula(s.nombre)}, de ${valorDe(y.desde.valor, s)} a ${valorDe(y.hasta.valor, s)}`), '; ')}.`)
  if (x.nivel > 0) {
    const contra = todos.filter(({ y, n }) => Math.abs(y.dif) >= 1.5 && Math.abs(n.dif) >= 1.5 && y.dif > 0 !== n.dif > 0).sort((a, b) => Math.abs(b.y.dif - b.n.dif) - Math.abs(a.y.dif - a.n.dif)).slice(0, 3)
    if (contra.length) frases.push(`Aquí fue al revés que en el país: ${lista(contra.map(({ s, y, n }) => `${minuscula(s.nombre)} ${y.dif > 0 ? 'subió' : 'bajó'} de ${valorDe(y.desde.valor, s)} a ${valorDe(y.hasta.valor, s)}, y en el país ${n.dif > 0 ? 'subió' : 'bajó'} de ${valorDe(n.desde.valor, s)} a ${valorDe(n.hasta.valor, s)}`), '; ')}.`)
    // La distancia con el país, antes y ahora. Solo si el lugar sigue del mismo lado: cruzar al otro no es acercarse ni alejarse.
    const brecha = todos.map((o) => ({ ...o, antes: o.y.desde.valor - o.n.desde.valor, ahora: o.y.hasta.valor - o.n.hasta.valor })).filter((o) => o.antes > 0 === o.ahora > 0)
    const mover = brecha.map((o) => ({ ...o, mas: Math.abs(o.ahora) - Math.abs(o.antes) })).sort((a, b) => a.mas - b.mas), cerca = mover[0], lejos = mover.at(-1)
    const lado = (n: number) => `${numero(Math.abs(n), 1)} puntos por ${n > 0 ? 'encima' : 'debajo'} del país`
    if (cerca && cerca.mas <= -3) frases.push(`Donde más se acortó la distancia con el país: ${minuscula(cerca.s.nombre)}. Estaba ${lado(cerca.antes)} en ${cerca.y.desde.anio} y ${numero(Math.abs(cerca.ahora), 1)} en ${cerca.y.hasta.anio}.`)
    if (lejos && lejos.mas >= 3) frases.push(`Donde más creció la distancia con el país: ${minuscula(lejos.s.nombre)}. Estaba ${lado(lejos.antes)} en ${lejos.y.desde.anio} y ${numero(Math.abs(lejos.ahora), 1)} en ${lejos.y.hasta.anio}.`)
  }
  const nacen = cambioAnual(d, 'nacimientos', t), mueren = cambioAnual(d, 'defunciones', t)
  if (nacen && mueren && mueren.desde.valor && mueren.hasta.valor) {
    const promedio = (n: number) => numero(n, n < 20 ? 1 : 0)
    frases.push(`En promedio nacían ${promedio(nacen.desde.valor)} niñas y niños al año ${tramo(nacen.primeros)}, y ${promedio(nacen.hasta.valor)} ${tramo(nacen.ultimos)}: ${masMenos(nacen.pct)}. Las defunciones pasaron de ${promedio(mueren.desde.valor)} a ${promedio(mueren.hasta.valor)} al año. Al principio había ${numero(nacen.desde.valor / mueren.desde.valor, 1)} nacimientos por cada defunción; al final, ${numero(nacen.hasta.valor / mueren.hasta.valor, 1)}.${mueren.hasta.valor < 20 ? ' Son pocos casos al año: un cambio puede ser casualidad.' : ''}`)
  }
  const z = dondeHay(d.serie('pobreza'), t), pobre = cambioAnual(d, 'pobreza', z), ingreso = puntos(d, 'ingreso_real', z)
  if (pobre && ingreso.length > 1) {
    const a = ingreso[0]!, b = ingreso.at(-1)!
    frases.push(`${x.nivel > 1 ? `La pobreza solo se mide por departamento. En ${nombreCorto(z)}` : x.nivel === 1 ? 'En el departamento' : 'En el país'}, los hogares en pobreza eran, en promedio, ${numero(pobre.desde.valor, 1)}% ${tramo(pobre.primeros)} y ${numero(pobre.hasta.valor, 1)}% ${tramo(pobre.ultimos)}. El ingreso por hogar, a precios de ${b.anio}, pasó de $${numero(a.valor)} al mes en ${a.anio} a $${numero(b.valor)} en ${b.anio}.`)
  }
  const arboles = puntos(d, 'perdida_arboles', t)
  if (arboles.length) {
    const total = arboles.reduce((n, p) => n + p.valor, 0), peor = arboles.reduce((a, b) => (b.valor > a.valor ? b : a))
    if (total >= 5) frases.push(`De ${arboles[0]!.anio} a ${arboles.at(-1)!.anio} el satélite registró ${numero(total)} hectáreas que perdieron sus árboles. El año con más fue ${peor.anio}, con ${numero(peor.valor)}. No resta lo que volvió a crecer, y antes de 2011 se midió con otro método.`)
  }
  return frases
}

const cuantil = (v: number[], q: number) => { const o = [...v].sort((a, b) => a - b), k = (o.length - 1) * q, i = Math.floor(k); return o[i]! + ((o[i + 1] ?? o[i]!) - o[i]!) * (k - i) }
export type FilaCambio = { codigo: string; c: Cambio }
/** El cambio entre censos de todos los territorios de un nivel, y qué tan parecidos eran antes y ahora. */
export function cambiosDe(d: DatosSeries, codigo: string, nivel: Nivel, zona = ''): { filas: FilaCambio[]; frase: string } {
  const s = d.serie(codigo), { varios } = NIVELES[nivel]
  const filas = TERRITORIOS.filter((t) => t.nivel === nivel && (!zona || t.codigo.startsWith(`${zona}-`))).flatMap((t) => { const c = cambioCensal(d, codigo, t.codigo); return c && Number.isFinite(c.medida) ? [{ codigo: t.codigo, c }] : [] }).sort((a, b) => b.c.medida - a.c.medida)
  if (filas.length < 3) return { filas, frase: '' }
  const suben = filas.filter((f) => f.c.dif > 0).length, bajan = filas.filter((f) => f.c.dif < 0).length
  let frase = `De ${filas.length} ${varios}, el dato subió en ${suben} y bajó en ${bajan}.`
  if (s.forma !== 'conteo' && filas.length >= 8) {
    const rango = (k: 'desde' | 'hasta') => [0.25, 0.75].map((q) => cuantil(filas.map((f) => f.c[k].valor), q)) as [number, number]
    const a = rango('desde'), b = rango('hasta'), antes = a[1] - a[0], ahora = b[1] - b[0]
    frase += ` La mitad de los ${varios} estaba entre ${valorDe(a[0], s)} y ${valorDe(a[1], s)} en ${filas[0]!.c.desde.anio}, y entre ${valorDe(b[0], s)} y ${valorDe(b[1], s)} en ${filas[0]!.c.hasta.anio}: ${Math.abs(ahora - antes) < 0.1 * antes ? 'la distancia entre unos y otros es casi la misma' : ahora < antes ? 'ahora se parecen más entre sí' : 'ahora se parecen menos entre sí'}.`
  }
  return { filas, frase }
}
const DE_BASE = 'En 2007 se contaron hogares y en 2024, viviendas. En 2007 había 102 hogares por cada 100 viviendas ocupadas: la diferencia es pequeña.'
/** Lo que hay que saber antes de comparar una serie. */
export const avisos = (s: Serie): string[] => [s.nota, s.base ? DE_BASE : ''].filter(Boolean)

const DE_ORILLA = 'Léalo con cuidado. Los nacimientos y las defunciones registrados aquí no siguen este cambio: puede ser que los dos censos no hayan contado igual a las comunidades que están cerca del límite. Los porcentajes son más seguros que los totales.'
export type Juicio = 'mejora' | 'empeora' | 'igual' | ''
/** Solo se califica lo que casi nadie discute: más agua, luz o estudios es mejor. Menos de medio punto se lee como «casi igual». */
export const juicio = (c: Cambio, s: Serie): Juicio => (!s.mejor ? '' : Math.abs(c.dif) < 0.5 ? 'igual' : c.dif > 0 === (s.mejor === 'sube') ? 'mejora' : 'empeora')
export const JUICIOS: Record<Juicio, string> = { mejora: 'Mejoró', empeora: 'Empeoró', igual: 'Casi igual', '': '' }

/** Las categorías del cuadro de los dos censos, en el orden del catálogo. */
export const categorias = (d: DatosSeries) => [...new Set(d.series.filter((s) => s.censal).map((s) => s.tema))]
export type FilaCenso = { s: Serie; c: Cambio; juicio: Juicio; /** Los números de sus notas al pie. */ notas: number[] }
/** Los datos de una categoría en un lugar, y las notas al pie que les tocan. Dos datos con la misma nota comparten número. */
export function cuadroCensos(d: DatosSeries, tema: string, t: string): { filas: FilaCenso[]; notas: string[]; /** La que vale para casi todas las filas: va al pie, sin número. */ general: string } {
  const notas: string[] = [], suyas = d.series.filter((s) => s.censal && s.tema === tema)
  const filas = suyas.flatMap((s): FilaCenso[] => {
    const c = cambioCensal(d, s.codigo, t), propias = [s.nota && !s.comparable && !s.solo_niveles ? `Léalo con cuidado. ${s.nota}` : s.nota, s.forma === 'conteo' && d.dudosos.includes(t) ? DE_ORILLA : ''].filter(Boolean)
    return c ? [{ s, c, juicio: juicio(c, s), notas: propias.map((n) => (notas.includes(n) ? notas.indexOf(n) : notas.push(n) - 1) + 1) }] : []
  })
  return { filas, notas, general: suyas.some((s) => s.base) ? `Agua, luz, saneamiento, basura, leña y alquiler se dan en porcentaje de hogares o viviendas: ${minuscula(DE_BASE)}` : '' }
}
const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
/** La categoría en pocas frases: cuántos datos mejoraron, cuál cambió más y si el lugar se movió igual que el país. */
export function leerCategoria(d: DatosSeries, tema: string, t: string): string[] {
  const { filas } = cuadroCensos(d, tema, t), frases: string[] = [], nombre = (s: Serie) => minuscula(s.corto ?? s.nombre)
  const con = (j: Juicio) => filas.filter((f) => f.juicio === j).length, medidos = filas.filter((f) => f.s.mejor).length, gente = filas.find((f) => f.s.codigo === 'poblacion')
  if (gente) frases.push(`De ${numero(gente.c.desde.valor)} habitantes en ${gente.c.desde.anio} a ${numero(gente.c.hasta.valor)} en ${gente.c.hasta.anio}: ${masMenos(gente.c.pct)}.`)
  if (medidos > 2) {
    const partes = [con('mejora') ? cuantos(con('mejora'), 'mejoró', 'mejoraron') : '', con('empeora') ? cuantos(con('empeora'), 'empeoró', 'empeoraron') : '', con('igual') ? cuantos(con('igual'), 'quedó casi igual', 'quedaron casi igual') : ''].filter(Boolean), todos = medidos === filas.length
    frases.push(con('mejora') === medidos ? `Los ${medidos} datos${todos ? '' : ' que se pueden calificar'} mejoraron.` : `De ${todos ? '' : 'los '}${medidos} datos${todos ? '' : ' que se pueden calificar'}, ${lista(partes)}.`)
  }
  const partes = filas.filter((f) => f.s.forma === 'porcentaje' && !f.s.solo_niveles), mayor = [...partes].sort((a, b) => Math.abs(b.c.dif) - Math.abs(a.c.dif))[0]
  if (mayor && Math.abs(mayor.c.dif) >= 1) frases.push(`Lo que más cambió: ${nombre(mayor.s)}, de ${valorDe(mayor.c.desde.valor, mayor.s)} a ${valorDe(mayor.c.hasta.valor, mayor.s)}.`)
  if (territorio(t)!.nivel) {
    // Solo cuentan los datos que se movieron aquí y en el país: medio punto no tiene dirección.
    const movidos = partes.flatMap((f) => { const n = cambioCensal(d, f.s.codigo, PAIS.codigo); return n && Math.abs(n.dif) >= 0.5 && Math.abs(f.c.dif) >= 0.5 ? [{ ...f, n }] : [] }), contra = movidos.filter((f) => f.c.dif > 0 !== f.n.dif > 0)
    if (movidos.length > 1) frases.push(contra.length ? `Al revés que en el país: ${lista(contra.map((f) => `${nombre(f.s)}, que aquí ${f.c.dif > 0 ? 'subió' : 'bajó'} y en el país ${f.n.dif > 0 ? 'subió' : 'bajó'}`), '; ')}.` : 'Todo lo que cambió se movió en la misma dirección que en el país.')
  }
  return frases
}

export type ArchivoEdades = { grupos: number[]; 2007: Record<string, number[]>; 2024: Record<string, number[]> }
/** Hombres y mujeres de cada grupo de edad, de cada 100 habitantes. Suma los distritos del lugar. */
export function edadesDe(a: ArchivoEdades, t: string, anio: 2007 | 2024): { hombres: number[]; mujeres: number[] } {
  const n = a.grupos.length, suma = Array<number>(2 * n).fill(0)
  for (const [c, v] of Object.entries(a[anio])) if (!territorio(t)!.nivel || c === t || c.startsWith(`${t}-`)) v.forEach((x, i) => { suma[i]! += x })
  const total = suma.reduce((x, y) => x + y, 0), cien = suma.map((x) => (100 * x) / total)
  return { hombres: cien.slice(0, n), mujeres: cien.slice(n) }
}
