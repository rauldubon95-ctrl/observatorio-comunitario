import { mediana, NIVELES, numero, type DatosMapa } from './capas.ts'
import { cargarTopo } from './dibujo.ts'
import type { Escuela } from './escuelas.ts'
import { donde, fechaHecho, victimas } from './historia.ts'
import { cargarLetra, LienzoImagen, LienzoPdf, type Lienzo } from './lienzo.ts'
import { mapasDe, type MapaLugar, type Vistazo } from './mapaficha.ts'
import { ruta, territorio } from './territorio.ts'
import { CREDITOS, ESTADOS, TIPOS, type Muestra } from './fondos.ts'
import type { Ambiental, Hecho, Indicador, Nivel } from './tipos.ts'
import { PAIS, SITIO } from '../sitio.ts'

export type Formato = 'pdf' | 'png' | 'jpg'
const TINTA = '#151c40', LINEA = '#cdd4ea', ANIL = '#1b2559', MAIZ = '#f4b73f'
export const SUAVE = '#505a86', M = 70
const CARTA = [1275, 1650] as const, PIE = 74
const hoy = () => new Date().toLocaleDateString(PAIS.idioma, { day: 'numeric', month: 'long', year: 'numeric' })

export type Celda = { ancho: number; titulo: string; derecha?: boolean }
export type Fila = { celdas: string[]; nota?: string; fuerte?: number }
/** Una hoja que crece hacia abajo y pasa a la siguiente cuando se llena. */
export class Documento {
  y = 0
  private hoja = 1
  constructor(readonly l: Lienzo, readonly ancho: number, readonly alto: number, private readonly pieTexto: string) {}
  get util() { return this.ancho - 2 * M }
  partir(t: string, ancho: number, tam: number, negrita?: boolean): string[] {
    const lineas: string[] = []
    let actual = ''
    for (const p of t.split(/\s+/).filter(Boolean)) {
      const junto = actual ? `${actual} ${p}` : p
      if (actual && this.l.medir(junto, tam, negrita) > ancho) { lineas.push(actual); actual = p } else actual = junto
    }
    return actual ? [...lineas, actual] : lineas
  }
  cerrarHoja() {
    if (this.alto === Infinity) return
    const y = this.alto - 38
    this.l.rect(M, this.alto - PIE + 8, this.util, 1, { relleno: LINEA })
    this.l.texto(this.pieTexto, M, y, 15, SUAVE)
    const n = `Hoja ${this.hoja}`
    this.l.texto(n, this.ancho - M - this.l.medir(n, 15), y, 15, SUAVE)
  }
  nuevaHoja() { this.cerrarHoja(); this.l.pagina(); this.hoja++; this.y = M }
  cabe(h: number) { if (this.y + h > this.alto - PIE) this.nuevaHoja() }
  parrafo(t: string, { tam = 19, color = TINTA, negrita = false, x = M, ancho = this.util, despues = 10 } = {}) {
    for (const linea of this.partir(t, ancho, tam, negrita)) { this.cabe(tam * 1.4); this.y += tam * 1.35; this.l.texto(linea, x, this.y - tam * 0.3, tam, color, negrita) }
    this.y += despues
  }
  /** «con»: cuánto debe caber debajo, para que el título no quede solo al pie de la hoja. */
  titulo(t: string, tam = 27, con = 60) { this.cabe(tam * 2 + con); this.y += 14; this.parrafo(t, { tam, negrita: true, despues: 4 }); this.l.rect(M, this.y, this.util, 2.5, { relleno: TINTA }); this.y += 8 }
  cabecera(titulo: string, sub: string) {
    const lineas = this.partir(titulo, this.util, 46, true), alto = 66 + lineas.length * 52 + (sub ? 36 : 8)
    this.l.rect(0, 0, this.ancho, alto, { relleno: ANIL }); this.l.rect(0, alto, this.ancho, 7, { relleno: MAIZ })
    this.l.texto(SITIO.nombre, M, 44, 20, '#c9d2f3', true)
    lineas.forEach((t, i) => this.l.texto(t, M, 94 + i * 52, 46, '#ffffff', true))
    if (sub) this.l.texto(sub, M, 94 + lineas.length * 52 - 14, 22, '#c9d2f3')
    this.y = alto + 30
  }
  /** «aqui» señala el grupo del lugar. «desde» y «hasta» son los bordes entre los que cabe. */
  leyenda(lista: (Muestra & { aqui?: boolean })[], { desde = M, hasta = this.ancho - M, tam = 18 } = {}) {
    let x = desde
    const alto = tam * 1.55
    for (const c of lista) {
      const ancho = tam * 1.9 + this.l.medir(c.texto, tam, c.aqui) + tam * 1.3
      if (x > desde && x + ancho - tam > hasta) { x = desde; this.y += alto }
      this.l.rect(x, this.y + 2, tam * 1.45, tam, { relleno: c.color, trazo: c.aqui ? TINTA : '#8a90ad', grosor: c.aqui ? 3 : 1 }); this.l.texto(c.texto, x + tam * 1.9, this.y + tam, tam, TINTA, c.aqui); x += ancho
    }
    this.y += lista.length ? alto + 6 : 0
  }
  /** Barras paradas, con su número encima. */
  columnas(titulo: string, datos: [string, number][], nota: string) {
    this.cabe(250); this.parrafo(titulo, { tam: 20, negrita: true, despues: 6 })
    const paso = this.util / datos.length, mayor = Math.max(1, ...datos.map(([, n]) => n))
    for (const [i, [t, n]] of datos.entries()) {
      const h = (n / mayor) * 110, x = M + i * paso, medio = (s: string, tam: number, negrita?: boolean) => x + (paso - this.l.medir(s, tam, negrita)) / 2
      this.l.rect(x + 4, this.y + 134 - h, paso - 8, h, { relleno: '#3a4dac' })
      if (n) this.l.texto(String(n), medio(String(n), 17, true), this.y + 127 - h, 17, TINTA, true)
      this.l.texto(t, medio(t, 16), this.y + 155, 16, SUAVE)
    }
    this.y += 168; this.parrafo(nota, { tam: 16, color: SUAVE })
  }
  tabla(columnas: Celda[], grupos: { titulo?: string; filas: Fila[] }[], tam = 18) {
    const xs = columnas.map((_, i) => M + columnas.slice(0, i).reduce((n, c) => n + c.ancho, 0) * this.util), anchos = columnas.map((c) => c.ancho * this.util - 14)
    const poner = (t: string, i: number, y: number, color: string, negrita?: boolean, t2 = tam) => this.l.texto(t, columnas[i]!.derecha ? xs[i]! + anchos[i]! - this.l.medir(t, t2, negrita) : xs[i]!, y, t2, color, negrita)
    const encabezar = () => {
      const lineas = columnas.map((c, i) => this.partir(c.titulo, anchos[i]!, 16, true)), n = Math.max(...lineas.map((x) => x.length))
      lineas.forEach((x, i) => x.forEach((t, k) => poner(t, i, this.y + 18 + (n - x.length + k) * 19, SUAVE, true, 16)))
      this.y += n * 19 + 10; this.l.rect(M, this.y, this.util, 1.5, { relleno: SUAVE })
    }
    const medidas = (f: Fila) => { const lineas = f.celdas.map((t, i) => this.partir(t, anchos[i]!, tam, i === f.fuerte)), n = Math.max(1, ...lineas.map((x) => x.length)), notas = f.nota ? this.partir(f.nota, anchos[0]!, 15) : []; return { lineas, n, notas, alto: n * tam * 1.25 + notas.length * 18 + 11 } }
    this.cabe(120); encabezar()
    for (const g of grupos) {
      if (g.titulo) {
        if (this.y + 44 + (g.filas[0] ? medidas(g.filas[0]).alto : 50) > this.alto - PIE) { this.nuevaHoja(); encabezar() }
        this.y += 34; this.l.texto(g.titulo, M, this.y, 20, '#3a4dac', true); this.y += 6
      }
      for (const f of g.filas) {
        const { lineas, n, notas, alto } = medidas(f)
        if (this.y + alto > this.alto - PIE) { this.nuevaHoja(); encabezar() }
        lineas.forEach((x, i) => x.forEach((t, k) => poner(t, i, this.y + tam * 1.2 + k * tam * 1.25, TINTA, i === f.fuerte)))
        notas.forEach((t, k) => this.l.texto(t, xs[0]!, this.y + n * tam * 1.25 + 17 + k * 18, 15, SUAVE))
        this.y += alto; this.l.rect(M, this.y, this.util, 1, { relleno: LINEA })
      }
    }
    this.y += 14
  }
}

const bajar = (b: Blob, nombre: string) => {
  const url = URL.createObjectURL(b)
  Object.assign(document.createElement('a'), { href: url, download: nombre }).click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
export const archivoDe = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80)

/** Dibuja lo mismo en cualquiera de los tres formatos. La imagen es una sola hoja: si el contenido es largo y «crece», la hoja se estira; si no, trae solo la primera. */
export async function descargar(formato: Formato, nombre: string, titulo: string, dibujar: (d: Documento) => void, { ancho = CARTA[0] as number, alto = CARTA[1] as number, crece = false } = {}) {
  const pie = `${SITIO.nombre}, ${location.host}. ${hoy()}`
  if (formato === 'pdf') {
    const l = new LienzoPdf(ancho, alto, titulo), d = new Documento(l, ancho, alto, pie)
    dibujar(d); d.cerrarHoja()
    return bajar(await l.archivo(), `${nombre}.pdf`)
  }
  await cargarLetra()
  let largo = alto
  if (crece) { const d = new Documento(new LienzoImagen(1, 1), ancho, Infinity, pie); dibujar(d); largo = Math.max(500, Math.ceil(d.y + PIE)) }
  const l = new LienzoImagen(ancho, largo, Math.min(1.6, 14000 / largo)), d = new Documento(l, ancho, largo, pie)
  dibujar(d); d.cerrarHoja()
  bajar(await l.archivo(formato === 'png' ? 'image/png' : 'image/jpeg'), `${nombre}.${formato}`)
}

export type FilaDato = { i: Indicador; valor: number; mediana: number; /** El valor del departamento, si el territorio es menor y el dato existe ahí. */ arriba?: number }
const BASE = ['area_km2', 'poblacion', 'viviendas', 'hogares']
/** Todos los datos de un territorio junto a con qué compararlos. */
export function filasDe(datos: DatosMapa, codigo: string): FilaDato[] {
  const nivel = territorio(codigo)!.nivel as Nivel, departamento = ruta(codigo)[1]!.codigo
  return datos.indicadores.filter((i) => i.niveles.includes(nivel) && !BASE.includes(i.codigo)).flatMap((i) => {
    const valor = datos.en(i.codigo, codigo)
    return valor === undefined ? [] : [{ i, valor, mediana: mediana(datos.de(i.codigo, nivel).values()), arriba: nivel > 1 ? datos.en(i.codigo, departamento) : undefined }]
  })
}
export const corto = (n: number | undefined, i: Indicador) => (n === undefined ? 'Sin dato' : numero(n, i.decimales) + (i.unidad.startsWith('%') ? '%' : ''))

const RESUMEN = ['densidad', 'ninez', 'mayores', 'rural', 'agua_chorro', 'agua_diaria', 'sin_sanitario', 'recoleccion_basura', 'carencias', 'piso_tierra', 'hacinamiento', 'internet', 'uso_internet', 'analfabetismo', 'escolaridad', 'fuera_escuela', 'matricula', 'habitantes_salud', 'madres_jovenes', 'remesas', 'emigracion', 'pobreza', 'rutas_bus', 'flota', 'arboles_pct', 'perdida_pct', 'riesgo', 'emergencias_tasa']
/** Los mapas pequeños de la segunda parte. Se toman los primeros cuatro que no sean el grande. */
const EN_MAPAS: Vistazo[] = [{ fondo: 'suelo' }, { dato: 'densidad', fondo: 'nada' }, { dato: 'agua_diaria', fondo: 'nada' }, { dato: 'carencias', fondo: 'nada' }, { dato: 'internet', fondo: 'nada' }]

export type DatosFicha = { codigo: string; datos: DatosMapa; casos: { categoria: string; resumen: string }[]; escuelas: Escuela[]; hechos: Hecho[]; ambientales: Ambiental[]; /** Lo que se está viendo en el mapa de la página. */ viendo: Vistazo }
/** Ficha de un distrito, un municipio o un departamento. La imagen es un resumen de una hoja; el PDF agrega todos los datos. */
export async function fichaTerritorio(formato: Formato, { codigo, datos, casos, escuelas, hechos, ambientales, viendo }: DatosFicha) {
  const topo = await cargarTopo(), camino = ruta(codigo), t = camino.at(-1)!, nivel = t.nivel as Nivel, departamento = camino[1]!, { uno } = NIVELES[nivel]
  const filas = filasDe(datos, codigo), v = (i: string) => datos.en(i, codigo)
  const columnas: Celda[] = [{ titulo: 'Dato', ancho: 0.46 }, { titulo: `Este ${uno}`, ancho: 0.18, derecha: true }, ...(nivel > 1 ? [{ titulo: `${departamento.nombre} (departamento)`, ancho: 0.18, derecha: true }] : []), { titulo: `${uno[0]!.toUpperCase()}${uno.slice(1)} a la mitad`, ancho: 0.18, derecha: true }]
  const fila = (f: FilaDato, nota?: boolean): Fila => ({ celdas: [f.i.nombre, corto(f.valor, f.i), ...(nivel > 1 ? [corto(f.arriba, f.i)] : []), corto(f.mediana, f.i)], fuerte: 1, nota: nota ? `${f.i.unidad}, ${f.i.periodo}` : undefined })
  const ubicacion = nivel === 1 ? `Departamento de ${PAIS.nombre}` : nivel === 2 ? `Municipio de ${departamento.nombre}` : `Distrito de ${camino[2]!.nombre}, ${departamento.nombre}`
  const mitad = `«${uno[0]!.toUpperCase()}${uno.slice(1)} a la mitad»: la mitad de los ${NIVELES[nivel].varios} del país tiene un valor menor y la otra mitad, uno mayor.`
  const fuentes = (x: FilaDato[]) => `Fuentes: ${[...new Set(x.map((f) => `${f.i.fuente}, ${f.i.institucion}`))].join('; ')}.`

  // El mapa grande es lo que se ve en pantalla: el suelo o el satélite si se eligieron; si no, el color del dato.
  const mapas = await mapasDe(topo, datos, codigo), principal: Vistazo = viendo.fondo === 'suelo' || viendo.fondo === 'imagen' || !viendo.dato ? { fondo: viendo.fondo } : { dato: viendo.dato, fondo: 'nada' }
  const ANCHO_MAPA = CARTA[0] - 2 * M, grande = (await mapas.mapa(principal, ANCHO_MAPA, 610, 1.35))!, lugar = mapas.ubicacion(280, 161)
  const mismo = (a: Vistazo) => (a.dato ? a.dato === principal.dato : !principal.dato && a.fondo === principal.fondo), pequenos: MapaLugar[] = []
  if (formato === 'pdf') for (const m of [...(viendo.dato && !principal.dato ? [{ dato: viendo.dato, fondo: 'nada' as const }] : []), ...EN_MAPAS].filter((m, n, lista) => !mismo(m) && lista.findIndex((o) => o.dato === m.dato && o.fondo === m.fondo) === n)) {
    const hecho = pequenos.length < 4 ? await mapas.mapa(m, (ANCHO_MAPA - 40) / 2, 268) : null
    if (hecho) pequenos.push(hecho)
  }

  return descargar(formato, `ficha-${archivoDe(t.nombre)}`, `Ficha de ${t.nombre}`, (d) => {
    const { l } = d
    d.cabecera(t.nombre, ubicacion)
    grande.pintar(l, M, d.y); d.y += grande.alto + 6
    d.parrafo(grande.titulo, { tam: 22, negrita: true, despues: 6 })
    d.leyenda(grande.leyenda)
    d.parrafo(grande.nota, { tam: 14.5, color: SUAVE, despues: 14 })
    // Dónde queda en el país, y las cifras básicas.
    const arriba = d.y
    l.imagen(lugar, M, arriba, 280, 161); l.rect(M, arriba, 280, 161, { trazo: LINEA, grosor: 1.2 })
    const cifras: [string, string][] = [['poblacion', 'habitantes'], ['hogares', 'hogares'], ['viviendas', 'viviendas'], ['area_km2', 'km²']].flatMap(([i, n]) => { const x = v(i!); return x === undefined ? [] : [[numero(x, i === 'area_km2' ? 1 : 0), n!] as [string, string]] })
    cifras.forEach(([n, nombre], k) => { const x = M + 324 + k * 205; l.texto(n, x, arriba + 48, 38, TINTA, true); l.texto(nombre, x, arriba + 76, 20, SUAVE) })
    const resto = [
      nivel < 3 ? `${topo.objects.distritos.geometries.filter((g) => (g.properties as { c: string }).c.startsWith(`${codigo}-`)).length} distritos` : '',
      casos.length ? `${casos.length} ${casos.length === 1 ? 'caso publicado' : 'casos publicados'}` : '', ambientales.length ? `${ambientales.length} ${ambientales.length === 1 ? 'caso ambiental' : 'casos ambientales'}` : '', hechos.length ? `${hechos.length} ${hechos.length === 1 ? 'hecho histórico' : 'hechos históricos'} en el registro` : '',
    ].filter(Boolean)
    if (resto.length) d.partir(`${resto.join('. ')}.`, d.util - 324, 20).forEach((x, k) => l.texto(x, M + 324, arriba + 122 + k * 27, 20, TINTA))
    d.y = arriba + 161 + 18
    const cortas = RESUMEN.flatMap((c) => filas.filter((f) => f.i.codigo === c))
    d.tabla(columnas, [{ filas: cortas.map((f) => fila(f)) }], 19.5)
    d.parrafo(`${mitad} ${formato === 'pdf' ? 'Las hojas siguientes traen todos los datos, con su año y su fuente.' : 'El PDF y el sitio traen todos los datos, con su año y su fuente.'}`, { tam: 16, color: SUAVE, despues: 6 })
    if (formato !== 'pdf') return d.parrafo(fuentes(cortas), { tam: 14.5, color: SUAVE, despues: 0 })
    if (pequenos.length) {
      d.titulo(`${t.nombre} en mapas`, 27, 700)
      for (let n = 0; n < pequenos.length; n += 2) {
        d.cabe(380)
        const y = d.y + 6, fondo = pequenos.slice(n, n + 2).map((m, k) => { const x = M + k * (m.ancho + 40); m.pintar(l, x, y); d.y = y + m.alto + 4; d.parrafo(m.titulo, { tam: 18, negrita: true, x, ancho: m.ancho, despues: 4 }); d.leyenda(m.leyenda, { desde: x, hasta: x + m.ancho, tam: 14.5 }); return d.y })
        d.y = Math.max(...fondo) + 8
      }
      d.parrafo(`El borde grueso marca ${nivel === 1 ? 'el departamento' : `el ${uno}`}. En los datos, cada color reúne una cantidad parecida de distritos del país. ${CREDITOS.suelo.texto}`, { tam: 14.5, color: SUAVE })
    }
    d.nuevaHoja(); d.titulo(`${t.nombre}: todos los datos`)
    const temas = [...new Set(filas.map((f) => f.i.tema))]
    d.tabla(columnas, temas.map((tema) => ({ titulo: tema, filas: filas.filter((f) => f.i.tema === tema).map((f) => fila(f, true)) })))
    d.parrafo(fuentes(filas), { tam: 16, color: SUAVE })
    if (casos.length) { d.titulo('Casos publicados'); for (const c of casos) { d.parrafo(c.categoria, { negrita: true, despues: 0 }); d.parrafo(c.resumen) } }
    if (ambientales.length) { d.titulo('Casos ambientales'); for (const c of ambientales) { d.parrafo(`${c.nombre}. ${TIPOS[c.tipo].nombre}, ${ESTADOS[c.estado].toLowerCase()}`, { negrita: true, despues: 0 }); d.parrafo(c.resumen) } d.parrafo('Las fuentes de cada caso están en la pestaña Ambiente del sitio.', { tam: 16, color: SUAVE }) }
    if (hechos.length) { d.titulo('Hechos históricos'); for (const h of hechos) { d.parrafo(`${h.nombre}, ${fechaHecho(h)}`, { negrita: true, despues: 0 }); d.parrafo([donde(h), victimas(h)].join('. ') + '.') } d.parrafo('Las cifras y las fuentes de cada hecho están en la pestaña Historia del sitio.', { tam: 16, color: SUAVE }) }
    if (escuelas.length && nivel > 1) {
      d.titulo('Centros escolares públicos')
      d.tabla([{ titulo: 'Centro', ancho: 0.52 }, { titulo: 'Zona', ancho: 0.12 }, { titulo: 'Estudiantes', ancho: 0.12, derecha: true }, { titulo: 'Docentes', ancho: 0.12, derecha: true }, { titulo: 'Aulas', ancho: 0.12, derecha: true }],
        [{ filas: escuelas.map((e) => ({ celdas: [e.nombre, e.rural ? 'Rural' : 'Urbana', numero(e.matricula), numero(e.docentes), numero(e.aulas)], fuerte: 2 })) }], 17)
      d.parrafo('Datos de abril de 2024. Protección Civil, con datos del Ministerio de Educación.', { tam: 16, color: SUAVE })
    }
  }, { crece: true })
}

/** Cualquier cuadro del sitio como ficha. */
export const fichaCuadro = (formato: Formato, titulo: string, sub: string, columnas: Celda[], filas: Fila[], notas: string[]) =>
  descargar(formato, archivoDe(titulo), titulo, (d) => {
    d.cabecera(titulo, '')
    if (sub) d.parrafo(sub, { tam: 21, despues: 14 })
    d.tabla(columnas, [{ filas }], 19)
    for (const n of notas) d.parrafo(n, { tam: 16, color: SUAVE })
  }, { crece: true })

/** Ficha de un hecho histórico, con lo que dice cada fuente. */
export const fichaHecho = (formato: Formato, h: Hecho, citas: { nombre: string; enlace: string; detalle: string }[], precision: string) =>
  descargar(formato, `historia-${archivoDe(h.nombre)}-${h.desde.slice(0, 4)}`, `${h.nombre}, ${fechaHecho(h)}`, (d) => {
    d.cabecera(h.nombre, fechaHecho(h))
    d.parrafo(donde(h), { tam: 23, negrita: true }); d.parrafo(victimas(h), { tam: 23 })
    if (h.resumen) d.parrafo(h.resumen, { tam: 22, despues: 14 })
    if (h.atribucion) d.parrafo(h.atribucion, { tam: 22, despues: 14 })
    d.titulo('Qué dice cada fuente')
    for (const c of citas) { d.parrafo(`${c.detalle[0]?.toUpperCase() ?? ''}${c.detalle.slice(1)}`, { tam: 21, negrita: true, despues: 0 }); d.parrafo(c.nombre, { tam: 19, despues: 0 }); d.parrafo(c.enlace, { tam: 15, color: SUAVE, despues: 16 }) }
    if (h.nota) d.parrafo(h.nota, { tam: 19 })
    d.parrafo(precision, { tam: 17, color: SUAVE })
  }, { crece: true })

// Los estilos de la página llegan como «oklch(…)» o con transparencia: se pintan en un punto y se lee el color que resulta sobre blanco.
const vistos = new Map<string, string | undefined>()
function aHex(css: string, opacidad: string): string | undefined {
  const k = `${css} ${opacidad}`
  if (!vistos.has(k)) {
    const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!
    c.fillStyle = '#000'; if (css !== 'none') c.fillStyle = css
    c.globalAlpha = Number(opacidad); c.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data as unknown as [number, number, number, number]
    const mezcla = (n: number) => Math.round((n * a) / 255 + 255 - a).toString(16).padStart(2, '0')
    vistos.set(k, css === 'none' || !a ? undefined : `#${mezcla(r)}${mezcla(g)}${mezcla(b)}`)
  }
  return vistos.get(k)
}
/** Lo que se ve del mapa: esquina y ancho, según cuánto se haya acercado. */
const ventana = (svg: SVGSVGElement) => { const v = svg.viewBox.baseVal; return { x: v.x, y: v.y, ancho: v.width } }
const raizDe = (e: Element) => e.closest('[data-debajo]') ?? e.parentElement!
/** Lo que hay que aclarar del mapa y las fuentes de las capas que se están viendo, para el pie de lo que se descarga. */
const fuentesDe = (svg: SVGSVGElement) => [...(svg.dataset.avisos?.split('\n') ?? []), ...(svg.dataset.limpio ? [`${svg.dataset.limpio} se deja sin color para que se vea el terreno.`] : []), ...(svg.dataset.capas ?? '').split(' ').filter((c): c is keyof typeof CREDITOS => c in CREDITOS).map((c) => CREDITOS[c].texto)]
/** Junta en una sola imagen los cuadros de satélite que se están viendo. Los contornos con transparencia van ahí mismo: en el PDF taparían la imagen. */
export async function juntarImagenes(svg: SVGSVGElement): Promise<HTMLCanvasElement | undefined> {
  const partes = [...svg.querySelectorAll<SVGImageElement>('image')]
  if (!partes.length) return undefined
  const v = ventana(svg), k = 2000 / v.ancho, lienzo = Object.assign(document.createElement('canvas'), { width: 2000, height: 1150 }), c = lienzo.getContext('2d')!
  c.fillStyle = '#fff'; c.fillRect(0, 0, 2000, 1150)
  c.setTransform(k, 0, 0, k, -v.x * k, -v.y * k)
  for (const e of raizDe(partes[0]!).querySelectorAll('path')) { if (partes[0]!.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) break; const s = getComputedStyle(e); if (s.fill !== 'none') { c.fillStyle = s.fill; c.fill(new Path2D(e.getAttribute('d')!)) } }
  const listas = new Map(await Promise.all(partes.map(async (e) => { const i = new Image(); i.src = e.getAttribute('href')!; await i.decode().catch(() => undefined); return [e as Element, i] as const })))
  // En el mismo orden que en pantalla: fondo, color del dato, calles y contornos.
  for (const e of svg.querySelectorAll('image, path[fill-opacity]')) {
    const i = listas.get(e), n = (a: string) => Number(e.getAttribute(a))
    c.globalAlpha = i ? 1 : n('fill-opacity')
    if (i?.naturalWidth) c.drawImage(i, n('x'), n('y'), n('width'), n('height'))
    else if (!i) { c.fillStyle = e.getAttribute('fill')!; c.fill(new Path2D(e.getAttribute('d')!), e.getAttribute('fill-rule') === 'evenodd' ? 'evenodd' : 'nonzero') }
  }
  return lienzo
}
/** Copia el mapa que se está viendo. */
function copiarSvg(l: Lienzo, svg: SVGSVGElement, x: number, y: number, k: number, imagenes?: HTMLCanvasElement) {
  const v = ventana(svg), cerca = 800 / v.ancho, kk = k * cerca, X = x - v.x * kk, Y = y - v.y * kk, primera = svg.querySelector('image')
  l.recorte(x, y, 800 * k, 460 * k, () => {
    if (imagenes) l.imagen(imagenes, x, y, 800 * k, 460 * k)
    // Los nombres van después de las líneas, y al final las marcas con su número: así nada las tapa.
    const todo = (que: string) => [...svg.querySelectorAll<SVGElement>(que)], enMarca = (e: SVGElement) => !!e.closest('[data-marca]')
    for (const e of [...todo('path, circle').filter((e) => !enMarca(e)), ...todo('text').filter((e) => !enMarca(e)), ...todo('path, circle, text').filter(enMarca)]) {
      if (e.closest('[data-c], [data-toque], [data-angosto]')) continue
      // En la pantalla el cuadro puede enseñar más de lo que cabe en la hoja: un nombre cortado por el borde no se copia.
      if (e.tagName === 'text') { const b = (e as SVGTextElement).getBBox(); if (b.y < v.y || b.y + b.height > v.y + (v.ancho * 460) / 800 || b.x < v.x || b.x + b.width > v.x + v.ancho) continue }
      // Lo que está debajo del satélite ya viene en la imagen.
      if (imagenes && primera && raizDe(primera).contains(e) && e.compareDocumentPosition(primera) & Node.DOCUMENT_POSITION_FOLLOWING) continue
      const s = getComputedStyle(e), num = (a: string) => Number(e.getAttribute(a)), fijo = s.vectorEffect === 'non-scaling-stroke' ? k : kk
      const p = { relleno: e.hasAttribute('fill-opacity') ? undefined : aHex(s.fill, s.fillOpacity), trazo: aHex(s.stroke, s.strokeOpacity), grosor: parseFloat(s.strokeWidth) * fijo }
      // El borde blanco de una marca va por debajo de su color.
      if (e.tagName === 'path') for (const q of s.paintOrder.startsWith('stroke') ? [{ ...p, relleno: undefined }, { ...p, trazo: undefined }] : [p]) l.ruta(e.getAttribute('d') ?? '', X, Y, kk, q)
      else if (e.tagName === 'circle') l.circulo(X + num('cx') * kk, Y + num('cy') * kk, num('r') * kk, p)
      else { const tam = parseFloat(s.fontSize) * kk, t = e.textContent ?? '', claro = 'claro' in e.dataset; l.texto(t, X + num('x') * kk - (s.textAnchor === 'start' ? 0 : l.medir(t, tam, true) / 2), Y + num('y') * kk, tam, claro ? '#ffffff' : (aHex(s.fill, '1') ?? TINTA), true, claro || 'oscuro' in e.dataset ? undefined : tam / 4) }
    }
  })
}
export type Lamina = { titulo: string; sub: string; svg: SVGSVGElement; leyenda: Muestra[]; dato: string; notas: string[] }
/** Lámina apaisada con el mapa tal como se ve en pantalla. */
export async function laminaMapa(formato: Formato, { titulo, sub, svg, leyenda, dato, notas }: Lamina) {
  const imagenes = await juntarImagenes(svg), pie = [...notas, ...fuentesDe(svg)]
  const { lugar = '' } = svg.dataset
  return descargar(formato, `mapa-${archivoDe(`${titulo} ${lugar}`)}`, titulo, (d) => {
    d.cabecera(titulo, lugar && ventana(svg).ancho < 799 && !(sub.startsWith('Departamento') && lugar.startsWith('departamento')) ? `${sub}. Mapa acercado al ${lugar}` : sub)
    const libre = d.alto - d.y - PIE - 40 - pie.length * 46 - 70, k = Math.min(d.util / 800, libre / 460), x = (d.ancho - 800 * k) / 2
    copiarSvg(d.l, svg, x, d.y, k, imagenes)
    d.y += 460 * k + 12
    d.parrafo(dato, { tam: 20, negrita: true, despues: 6 })
    d.leyenda(leyenda)
    for (const n of pie) d.parrafo(n, { tam: 15.5, color: SUAVE, despues: 4 })
  }, { ancho: CARTA[1], alto: CARTA[0] })
}

export type Informe = {
  titulo: string; sub: string; nombre: string; svg: SVGSVGElement; leyenda: Muestra[]; mapa: string; hallazgos: string[]
  /** Cuántos hay por año u otra división corta. */ columnas?: { titulo: string; datos: [string, number][]; nota: string }
  cuadros: { titulo: string; columnas: Celda[]; grupos: { titulo?: string; filas: Fila[] }[]; nota?: string; /** Largo: solo va en el PDF. */ soloPdf?: boolean }[]
  notas: string[]
}
/** Mapa, análisis y detalle por territorio en un solo documento. */
export async function informe(formato: Formato, f: Informe) {
  const imagenes = await juntarImagenes(f.svg)
  return descargar(formato, f.nombre, f.titulo, (d) => {
    d.cabecera(f.titulo, '')
    d.parrafo(f.sub, { tam: 21, despues: 12 })
    const k = d.util / 800
    copiarSvg(d.l, f.svg, M, d.y, k, imagenes); d.l.rect(M, d.y, d.util, 460 * k, { trazo: LINEA, grosor: 1.5 })
    d.y += 460 * k + 10
    d.leyenda(f.leyenda)
    d.parrafo(`${ventana(f.svg).ancho < 799 ? 'El mapa está acercado: muestra solo una parte del territorio. El análisis y los cuadros lo cubren completo. ' : ''}${f.mapa}`, { tam: 16, color: SUAVE, despues: 4 })
    d.titulo('Qué muestra')
    for (const h of f.hallazgos) d.parrafo(h, { tam: 20, despues: 9 })
    if (f.columnas) d.columnas(f.columnas.titulo, f.columnas.datos, f.columnas.nota)
    for (const c of f.cuadros) {
      if (c.soloPdf && formato !== 'pdf') continue
      d.titulo(c.titulo, 27, 260); d.tabla(c.columnas, c.grupos, 17.5)
      if (c.nota) d.parrafo(c.nota, { tam: 16, color: SUAVE })
    }
    if (formato !== 'pdf' && f.cuadros.some((c) => c.soloPdf)) d.parrafo('El PDF trae además la lista completa, con sus fuentes.', { tam: 17, negrita: true })
    for (const n of [...f.notas, ...fuentesDe(f.svg)]) d.parrafo(n, { tam: 15.5, color: SUAVE, despues: 6 })
  }, { crece: true })
}
