// Arma public/geo/series.json y public/geo/edades.json con los conteos de datos/series: suma los distritos de cada municipio y departamento, y calcula los porcentajes con esas sumas.
//   npm run series
// En 2007 no existían los 44 municipios de hoy. Su valor de 2007 es la suma de los municipios que ahora son sus distritos, nunca el promedio de sus porcentajes.
// El catálogo (datos/series/catalogo.json) dice qué columnas se usan. Una celda vacía es «sin dato»: no se rellena ni se estima.
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const leer = (archivo) => { const [cabeza, ...filas] = readFileSync(archivo, 'utf8').trim().split('\n').map((l) => l.split(',')); return { cabeza, filas } }
const porClave = ({ cabeza, filas }) => new Map(filas.map((f) => [f[0], Object.fromEntries(cabeza.map((c, i) => [c, f[i] === '' || i === 0 ? null : Number(f[i])]))]))
const redondo = (n, d) => (n === null ? null : Number((Math.round(n * 10 ** d + Math.sign(n) * 1e-9) / 10 ** d).toFixed(d)))

export function construir() {
  const territorios = JSON.parse(readFileSync('src/datos/territorio.json', 'utf8')).map(([codigo, , nivel]) => ({ codigo, nivel })), pais = territorios.find((t) => t.nivel === 0).codigo
  const { fuentes, no_comparables, series: catalogo } = JSON.parse(readFileSync('datos/series/catalogo.json', 'utf8'))
  const mapa = porClave(leer('datos/capas/distritos.csv')), unir = (...tablas) => new Map([...tablas[0].keys()].map((t) => [t, Object.assign({}, ...tablas.map((x) => x.get(t)))]))
  const de2007 = ['censo-2007', 'censo-2007-tomo-iv'], de2024 = ['censo-2024', 'censo-2024-geoportal'], abrir = (nombres) => nombres.map((n) => porClave(leer(`datos/series/${n}.csv`)))
  const censos = { 2007: unir(...abrir(de2007)), 2024: unir(mapa, ...abrir(de2024)) }
  const total2024 = Object.fromEntries([...porClave(leer('datos/series/pais-2024.csv'))].map(([k, f]) => [k, f.conteo])), historia = porClave(leer('datos/series/poblacion-historica.csv'))
  const distritos = territorios.filter((t) => t.nivel === 3).map((t) => t.codigo), de = new Map(territorios.map((t) => [t.codigo, t.nivel === 3 ? [t.codigo] : distritos.filter((d) => d.startsWith(`${t.codigo}-`))]))
  /** Suma columnas de todos los distritos del territorio. Si a uno le falta, no hay suma. */
  const sumar = (tabla, territorio, columnas) => de.get(territorio).reduce((n, d) => columnas.reduce((m, c) => { const v = tabla.get(d)?.[c.replace(/^-/, '')]; return m === null || v === null || v === undefined ? null : m + (c[0] === '-' ? -v : v) }, n), 0)
  const sueltos = (x, columnas) => columnas.reduce((n, c) => n + (c[0] === '-' ? -x[c.slice(1)] : x[c]), 0)

  const series = [], valores = {}
  for (const s of catalogo) {
    const { arriba, abajo, por = s.forma === 'porcentaje' ? 100 : 1, pais: nacional, archivo, peso, base, ...ficha } = s
    let periodos, filas
    if (archivo) {
      const tabla = leer(`datos/series/${archivo}`), inicio = tabla.cabeza[0] === 'serie' ? 2 : 1
      const propias = new Map(tabla.filas.filter((f) => inicio === 1 || f[0] === s.codigo).map((f) => [f[inicio - 1], f.slice(inicio).map((v) => (v === '' ? null : Number(v)))]))
      const cuales = tabla.cabeza.slice(inicio).map((_, i) => i).filter((i) => [...propias.values()].some((f) => f[i] !== null))
      periodos = cuales.map((i) => Number(tabla.cabeza[inicio + i]))
      filas = territorios.map(({ codigo }) => {
        if (propias.has(codigo)) return cuales.map((i) => propias.get(codigo)[i])
        return s.nivel ? null : cuales.map((i) => de.get(codigo).reduce((n, d) => n + propias.get(d)[i], 0))
      })
    } else {
      periodos = [2007, 2024]
      const uno = (territorio, anio) => {
        // El total oficial del país en 2024 sí incluye a quienes quedaron sin distrito. Donde no se publicó, el país es la suma de los distritos.
        if (anio === 2024 && territorio === pais && nacional) return nacional.abajo ? por * sueltos(total2024, nacional.arriba) / sueltos(total2024, nacional.abajo) : sueltos(total2024, nacional.arriba)
        if (anio === 2024 && s.mapa) {
          const propios = de.get(territorio).map((d) => mapa.get(d))
          return peso ? propios.reduce((n, f) => n + f[s.mapa] * f[peso], 0) / propios.reduce((n, f) => n + f[peso], 0) : sumar(mapa, territorio, [s.mapa])
        }
        const a = sumar(censos[anio], territorio, arriba[anio])
        return abajo ? por * a / sumar(censos[anio], territorio, abajo[anio]) : a
      }
      filas = territorios.map(({ codigo }) => periodos.map((a) => uno(codigo, a)))
      if (s.codigo === 'poblacion') {
        const antes = Object.keys(historia.get(pais)).filter((a) => /^\d+$/.test(a)).map(Number)
        periodos = [...antes, ...periodos]
        filas = territorios.map(({ codigo, nivel }, i) => [...antes.map((a) => (nivel < 2 ? historia.get(codigo)[a] : null)), ...filas[i]])
      }
    }
    series.push({ ...ficha, nivel: s.nivel ?? 3, periodos, base: base ?? false, censal: !archivo })
    valores[s.codigo] = filas.map((f) => (f ? f.map((v) => redondo(v, s.decimales)) : 0))
  }
  // Dónde la población cambió mucho y los registros de nacimientos y defunciones no siguen ese cambio: puede que los dos censos no ubicaran igual a las comunidades de la orilla.
  // Se compara cuánto pesan los nacimientos y las defunciones de cinco años en la población de cada censo, frente al mismo peso en todo el país.
  const vitales = ['nacimientos', 'defunciones'].map((a) => leer(`datos/series/${a}.csv`)).map(({ cabeza, filas }) => (d, desde) => { const f = filas.find((x) => x[0] === d); return [0, 1, 2, 3, 4].reduce((n, i) => n + Number(f[cabeza.indexOf(String(desde + i))]), 0) })
  const gente = { 2005: (d) => censos[2007].get(d).poblacion, 2012: (d) => mapa.get(d).poblacion }, total = (f) => distritos.reduce((n, d) => n + f(d), 0)
  const peso = (cuenta, d, desde) => cuenta(d, desde) / gente[desde](d) / (total((x) => cuenta(x, desde)) / total(gente[desde]))
  const dudosos = distritos.filter((d) => {
    const cambio = gente[2012](d) / gente[2005](d) - 1, salto = Math.sqrt(vitales.reduce((n, cuenta) => n * peso(cuenta, d, 2012) / peso(cuenta, d, 2005), 1))
    return Math.abs(cambio) >= 0.15 && (salto >= 1.5 || salto <= 0.67)
  })
  return { fuentes, no_comparables, dudosos, territorios: territorios.map((t) => t.codigo), series, valores }
}

/** Hombres y mujeres de cada grupo de edad, por distrito: de 0 a 4 años hasta 85 o más. La página los suma para el municipio, el departamento o el país. */
export const edades = () => ({ grupos: Array.from({ length: 18 }, (_, i) => i * 5), ...Object.fromEntries([2007, 2024].map((a) => [a, Object.fromEntries(leer(`datos/series/edades-${a}.csv`).filas.map(([t, ...n]) => [t, n.map(Number)]))])) })

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const todo = construir(), texto = JSON.stringify(todo)
  writeFileSync('public/geo/series.json', texto + '\n')
  writeFileSync('public/geo/edades.json', JSON.stringify(edades()) + '\n')
  console.log(`${todo.series.length} series, ${Object.values(todo.valores).flat(2).filter((v) => typeof v === 'number').length} valores, ${Math.round(texto.length / 1024)} KB`)
}
