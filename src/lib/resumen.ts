// Lecturas cortas que se calculan con lo que se está viendo. Solo cuentan registros: nunca estiman lo que falta.
import { mediana, numero, relacion, type DatosMapa } from './capas.ts'
import { TIPOS, type Contorno } from './fondos.ts'
import { respaldoDe } from './historia.ts'
import { ruta, territorio, TERRITORIOS } from './territorio.ts'
import type { Ambiental, FuenteHistorica, Hecho } from './tipos.ts'

export const contar = <T>(lista: T[], clave: (x: T) => string | undefined): [string, number][] => {
  const m = new Map<string, number>()
  for (const x of lista) { const c = clave(x); if (c) m.set(c, (m.get(c) ?? 0) + 1) }
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
}
/** «uno, dos y tres». */
export const enumerar = (x: string[]) => (x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} ${/^h?i(?!e)/i.test(x.at(-1)!) ? 'e' : 'y'} ${x.at(-1)}`)
const parte = (n: number, total: number) => `${numero((n / total) * 100)} %`
const veces = new Map<string, number>()
for (const t of TERRITORIOS) if (t.nivel === 3) veces.set(t.nombre, (veces.get(t.nombre) ?? 0) + 1)
/** Hay varios distritos que se llaman igual: a esos se les agrega el departamento. */
const nombre = (c: string) => { const t = territorio(c); return !t ? c : t.nivel === 3 && veces.get(t.nombre)! > 1 ? `${t.nombre} de ${ruta(c)[1]!.nombre}` : t.nombre }
export const zonaEn = (t: string | null, nivel: 1 | 2 | 3) => (t ? ruta(t)[nivel]?.codigo : undefined)

export type Desglose = { departamento: string; n: number; filas: { distrito: string; municipio: string; n: number; codigos: number[] }[] }
/** Cuántos hay en cada departamento, y dentro de él en cada municipio y distrito. «codigos» son las posiciones en la lista. */
export function desglose<T extends { territorio: string | null }>(lista: T[]): Desglose[] {
  const m = new Map<string, Map<string, number[]>>()
  lista.forEach((x, i) => { const d = zonaEn(x.territorio, 1) ?? ''; if (!m.has(d)) m.set(d, new Map()); const f = m.get(d)!, t = d ? x.territorio! : ''; f.set(t, [...(f.get(t) ?? []), i]) })
  return [...m].map(([d, f]) => ({
    departamento: d ? nombre(d) : 'Sin departamento conocido', n: [...f.values()].reduce((a, b) => a + b.length, 0),
    filas: [...f].map(([t, codigos]) => ({ municipio: t && zonaEn(t, 2) ? nombre(zonaEn(t, 2)!) : 'No se sabe', distrito: t && zonaEn(t, 3) ? nombre(t) : 'No se sabe', n: codigos.length, codigos })).sort((a, b) => b.n - a.n || a.municipio.localeCompare(b.municipio, 'es') || a.distrito.localeCompare(b.distrito, 'es')),
  })).sort((a, b) => Number(a.departamento.startsWith('Sin ')) - Number(b.departamento.startsWith('Sin ')) || b.n - a.n)
}
const primeros = (l: [string, number][], cuantos: number) => enumerar(l.slice(0, cuantos).map(([c, n]) => `${nombre(c)} (${n})`))

export function leerHechos(hechos: Hecho[], fuentes: FuenteHistorica[], departamento: string): string[] {
  const n = hechos.length
  if (n < 3) return []
  const deptos = contar(hechos, (h) => zonaEn(h.territorio, 1)), municipios = contar(hechos, (h) => zonaEn(h.territorio, 2)), distritos = contar(hechos, (h) => zonaEn(h.territorio, 3)), anios = contar(hechos, (h) => h.desde.slice(0, 4))
  const [pico, cuantos] = anios[0]!, tope = deptos.slice(0, 3), sumaTope = tope.reduce((a, [, x]) => a + x, 0), iniciales = hechos.filter((h) => h.desde >= '1980' && h.desde < '1984').length, firmes = hechos.filter((h) => respaldoDe(h, fuentes) >= 2).length
  const repetidos = distritos.filter(([, x]) => x > 1), ubicados = distritos.reduce((a, [, x]) => a + x, 0)
  return [
    departamento ? `En el departamento de ${nombre(departamento)} hay ${n} hechos registrados, en ${municipios.length} ${municipios.length === 1 ? 'municipio' : 'municipios'} y ${distritos.length} ${distritos.length === 1 ? 'distrito' : 'distritos'}.`
      : `${enumerar(tope.map(([c, x]) => `${nombre(c)} (${x})`))} reúnen ${sumaTope} de los ${n} hechos, el ${parte(sumaTope, n)}. Hay registros en ${deptos.length} de los 14 departamentos.`,
    `${cuantos === 1 ? 'Ningún año reúne más de un hecho.' : `El año con más registros es ${pico}, con ${cuantos}.`}${iniciales > n / 3 && n > 5 ? ` Entre 1980 y 1983 ocurrió el ${parte(iniciales, n)}.` : ''}`,
    ...(repetidos.length ? [`${departamento ? 'Los distritos con más de un hecho son' : 'Los distritos con más hechos son'} ${primeros(repetidos, departamento ? 8 : 5)}.${departamento ? '' : ` Hay ${repetidos.length} distritos con más de uno.`}`] : []),
    `${firmes} ${firmes === 1 ? 'hecho tiene' : 'hechos tienen'} detrás un informe internacional, oficial o académico. ${n - firmes === 0 ? 'Todos están en ese grupo.' : `Los otros ${n - firmes} solo aparecen en recopilaciones.`}${ubicados < n ? ` ${n - ubicados} no se ${n - ubicados === 1 ? 'puede' : 'pueden'} ubicar en un distrito.` : ''}`,
  ]
}

export const ramsarDe = (c: Contorno | undefined) => (c?.features ?? []).map((f) => f.properties).filter((p) => p.t === 'ramsar')
export function leerAmbiente(casos: Ambiental[], datos: DatosMapa | undefined, contornos: Contorno | undefined, departamento: string): string[] {
  const n = casos.length, frases: string[] = [], tipos = contar(casos, (c) => TIPOS[c.tipo].nombre), deptos = contar(casos, (c) => zonaEn(c.territorio, 1))
  const abiertos = casos.filter((c) => c.estado === 'abierto').length
  if (n > 2) {
    frases.push(`Los temas con más casos son ${enumerar(tipos.slice(0, 3).map(([t, x]) => `${t.toLowerCase()} (${x})`))}. ${abiertos === n ? 'Todos siguen' : `${abiertos} de los ${n} siguen`} sin resolver, según su fuente más reciente.`)
    if (!departamento) frases.push(`${primeros(deptos, 3)} son los departamentos con más casos. Eso muestra dónde hay más denuncias registradas, no dónde hay más daño.`)
  }
  const humedales = new Set(ramsarDe(contornos).flatMap((r) => r.d ?? [])), dentro = casos.filter((c) => zonaEn(c.territorio, 3) && humedales.has(c.territorio)).length
  if (dentro) frases.push(`${dentro} ${dentro === 1 ? 'caso está' : 'casos están'} en distritos que tienen parte de un sitio Ramsar.`)
  if (datos) {
    const lista = (i: string) => [...datos.de(i, 3)].filter(([t]) => !departamento || t.startsWith(`${departamento}-`)), suma = (i: string) => lista(i).reduce((a, [, v]) => a + v, 0)
    // Lo que había en 2000 sale de la pérdida y su porcentaje por departamento.
    const antes = [...datos.de('perdida_pct', 1)].filter(([t]) => !departamento || t === departamento).reduce((a, [t, p]) => a + ((datos.en('perdida_ha', t) ?? 0) / p) * 100, 0), perdida = suma('perdida_ha'), arboles = suma('arboles_ha'), area = suma('area_km2')
    if (perdida && area) frases.push(`Según las imágenes de satélite, ${departamento ? 'el departamento' : 'el país'} tenía árboles en el ${numero(arboles / area)} % de su superficie en 2021, contando cafetales con sombra y frutales. Entre 2001 y 2025 se perdieron ${numero(perdida)} hectáreas, el ${numero((perdida / antes) * 100, 1)} % de lo que había en 2000. No se resta lo que volvió a crecer.`)
    const peores = lista('perdida_pct').sort((a, b) => b[1] - a[1]).slice(0, departamento ? 3 : 5)
    if (peores.length > 2) frases.push(`Los distritos que perdieron una parte mayor son ${enumerar(peores.map(([t, v]) => `${nombre(t)} (${numero(v)} %)`))}.`)
  }
  return frases
}

export function leerTransporte(datos: DatosMapa, departamento: string): string[] {
  const en = (i: string, nivel: 1 | 2 | 3) => [...datos.de(i, nivel)].filter(([t]) => !departamento || t === departamento || t.startsWith(`${departamento}-`))
  const flota = en('flota', 1).sort((a, b) => b[1] - a[1]), total = flota.reduce((a, [, v]) => a + v, 0), tasa = en('flota_tasa', 1).sort((a, b) => b[1] - a[1]), frases: string[] = []
  if (!departamento && flota.length > 3) {
    frases.push(`En 2020 había ${numero(total)} autobuses y microbuses autorizados. ${nombre(flota[0]![0])} reunía el ${parte(flota[0]![1], total)}, y los tres departamentos con menos, ${enumerar(flota.slice(-3).map(([t]) => nombre(t)))}, el ${parte(flota.slice(-3).reduce((a, [, v]) => a + v, 0), total)}.`)
    frases.push(`Según la población, la diferencia va de ${numero(tasa[0]![1], 1)} unidades por cada 10 mil habitantes en ${nombre(tasa[0]![0])} a ${numero(tasa.at(-1)![1], 1)} en ${nombre(tasa.at(-1)![0])}.`)
  } else if (flota.length) frases.push(`En 2020 había ${numero(total)} autobuses y microbuses autorizados en el departamento: ${numero(tasa[0]?.[1] ?? 0, 1)} por cada 10 mil habitantes.`)
  const pocas = en('rutas_bus', 3).filter(([, v]) => v <= 2), gente = pocas.reduce((a, [t]) => a + (datos.en('poblacion', t) ?? 0), 0)
  if (pocas.length) frases.push(`En ${pocas.length} ${pocas.length === 1 ? 'distrito pasan' : 'distritos pasan'} dos rutas o menos. Ahí viven ${numero(gente)} personas. Los más poblados: ${enumerar(pocas.sort((a, b) => (datos.en('poblacion', b[0]) ?? 0) - (datos.en('poblacion', a[0]) ?? 0)).slice(0, 4).map(([t, v]) => `${nombre(t)} (${v})`))}.`)
  if (!departamento && datos.de('rutas_bus', 3).size > 30) {
    const con = (i: string) => numero(relacion([...datos.de('rutas_bus', 3)].flatMap(([t, v]) => { const o = datos.en(i, t); return o === undefined ? [] : [[v, o] as [number, number]] })), 2)
    frases.push(`Relación entre las rutas que pasan por cada distrito y otros datos, de -1 a 1: densidad de población, ${con('densidad')}; población rural, ${con('rural')}; hogares con carencias básicas, ${con('carencias')}. Cerca de 1, suben juntos; cerca de -1, uno sube cuando el otro baja; cerca de 0, no se relacionan. No prueba que uno cause el otro.`)
  }
  const viales = en('viales_fallecidos', 3), muertes = viales.reduce((a, [, v]) => a + v, 0)
  if (muertes) frases.push(`Entre 2021 y 2025 murieron ${numero(muertes)} personas en siniestros viales. Los distritos con más: ${enumerar(viales.sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t, v]) => `${nombre(t)} (${numero(v)})`))}.`)
  return frases
}

export type Brecha = { nacional: number; uso: number; ambos: number; mitad: number; lugares: { codigo: string; tasa: number; hogares: number }[]; frases: string[] }
/** Qué tan parejo es el internet en el país. Los totales salen de cada distrito y su cantidad de hogares, nunca de promediar porcentajes. */
export function leerInternet(datos: DatosMapa): Brecha | undefined {
  const junta = (dato: string, base: string) => [...datos.de(dato, 3)].flatMap(([codigo, tasa]) => { const cuantos = datos.en(base, codigo); return cuantos ? [{ codigo, tasa, hogares: cuantos }] : [] })
  const total = (l: { tasa: number; hogares: number }[]) => l.reduce((n, x) => n + x.hogares, 0), con = (l: { tasa: number; hogares: number }[]) => l.reduce((n, x) => n + (x.hogares * x.tasa) / 100, 0), media = (l: { tasa: number; hogares: number }[]) => (100 * con(l)) / total(l)
  const lugares = junta('internet', 'hogares_completos').sort((a, b) => a.tasa - b.tasa), personas = junta('uso_internet', 'personas_3').sort((a, b) => a.tasa - b.tasa), sin = junta('sin_conexion', 'hogares_completos')
  if (lugares.length < 30 || personas.length < 30 || sin.length < 30) return undefined
  const nacional = media(lugares), uso = media(personas), ambos = media(sin), mitad = mediana(lugares.map((x) => x.tasa)), grandes: typeof lugares = []
  for (const x of [...lugares].sort((a, b) => con([b]) - con([a]))) { if (con(grandes) >= con(lugares) / 2) break; grandes.push(x) }
  const debajo = lugares.filter((x) => x.tasa < nacional).length, pocos = lugares.filter((x) => x.tasa < 30).length, menos = lugares[0]!, mas = lugares.at(-1)!
  return { nacional, uso, ambos, mitad, lugares, frases: [
    `En el país, ${numero(nacional, 1)} de cada 100 hogares tienen internet en la casa. En el distrito que queda a la mitad de la lista son ${numero(mitad, 1)}.`,
    `${numero(grandes.length)} distritos reúnen la mitad de los hogares con internet, aunque solo tienen el ${numero((100 * total(grandes)) / total(lugares))} % de los hogares. Ese grupo sube el promedio.`,
    `En ${numero(debajo)} de los ${numero(lugares.length)} distritos la proporción es menor que la del país. En ${numero(pocos)} no llega a 30 de cada 100.`,
    `La distancia va de ${numero(mas.tasa, 1)} de cada 100 hogares en ${nombre(mas.codigo)} a ${numero(menos.tasa, 1)} en ${nombre(menos.codigo)}.`,
    `Usar internet es más común que tenerlo en casa: ${numero(uso, 1)} de cada 100 personas de 3 años o más lo usaron en los tres meses anteriores al censo, en cualquier lugar y también con el celular. Donde menos se usa, en ${nombre(personas[0]!.codigo)}, fueron ${numero(personas[0]!.tasa, 1)}.`,
    `${numero(ambos, 1)} de cada 100 hogares no tienen internet residencial ni computadora.`,
  ] }
}
