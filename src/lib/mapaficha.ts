// El mapa que abre una ficha: el lugar grande, llenando el cuadro, con lo que la persona está viendo en pantalla.
// Se dibuja aparte del mapa de la página, para que salga completo aunque lo hayan movido o acercado.
import { capaDe, conUnidad, grupo, PALETAS, rangos, SIN_DATO, type DatosMapa } from './capas.ts'
import { cargar, INDICE, plano, type Caja, type Topo } from './dibujo.ts'
import { acomodar, CREDITOS, cuadros, FONDOS, leyendaDe, LETREROS, type Fondo, type Indice, type Letrero, type Lugar, type Muestra } from './fondos.ts'
import type { Lienzo } from './lienzo.ts'
import { ruta, territorio } from './territorio.ts'
import { PAIS } from '../sitio.ts'

const TINTA = '#151c40', MAIZ = '#f4b73f', NITIDEZ = 1.7
/** Un dato en colores, o el territorio visto desde arriba. */
export type Vistazo = { dato?: string; fondo: Fondo }
export type MapaLugar = {
  titulo: string; nota: string; /** «aqui»: el grupo en que está el lugar. */ leyenda: (Muestra & { aqui?: boolean })[]
  ancho: number; alto: number; pintar: (l: Lienzo, x: number, y: number) => void
}
type Ventana = [x: number, y: number, ancho: number, alto: number]

/** El cuadro que muestra un lugar completo y un poco de lo que tiene alrededor. Nunca se acerca tanto que las imágenes se vean borrosas. */
export function encuadrar([[a, b], [c, d]]: Caja, ancho: number, alto: number, aire = 1.14): Ventana {
  const w = Math.max((c - a) * aire, ((d - b) * aire * ancho) / alto, 16), h = (w * alto) / ancho
  return [(a + c) / 2 - w / 2, (b + d) / 2 - h / 2, w, h]
}

function hoja(ancho: number, alto: number, [x, y, w]: Ventana): [HTMLCanvasElement, CanvasRenderingContext2D, number] {
  const lienzo = Object.assign(document.createElement('canvas'), { width: Math.round(ancho * NITIDEZ), height: Math.round(alto * NITIDEZ) }), c = lienzo.getContext('2d')!, s = lienzo.width / w
  c.fillStyle = '#eef1f6'; c.fillRect(0, 0, lienzo.width, lienzo.height)
  c.setTransform(s, 0, 0, s, -x * s, -y * s); c.lineJoin = 'round'
  return [lienzo, c, s]
}
const abrir = async (archivo: string) => { const i = new Image(); i.src = archivo; await i.decode().catch(() => undefined); return i }

/** Prepara los mapas de un lugar. Lo que tarda, las imágenes, queda listo antes de armar la hoja. */
export async function mapasDe(topo: Topo, datos: DatosMapa, codigo: string) {
  const [indice, lugares] = await Promise.all([cargar<Indice>(INDICE), cargar<Lugar[]>('/geo/lugares.json')])
  const p = plano(topo, ''), zona = p.silueta(codigo)!, forma = new Path2D(zona.d), nivel = territorio(codigo)!.nivel, distritos = p.zonas(3), finas = new Path2D(p.linea(3)), gruesas = new Path2D(p.linea(nivel === 1 ? 1 : 2))

  /** Un mapa del lugar. «letra» agranda los nombres; sin ella, no se escriben. */
  async function mapa({ dato, fondo }: Vistazo, ancho: number, alto: number, letra = 0): Promise<MapaLugar | null> {
    // Se compara con todo el país, para que dos fichas se puedan poner una al lado de la otra.
    const capa = dato ? capaDe(datos, dato, 3, '') : undefined, debajo = capa || fondo === 'nada' ? 'terreno' : fondo
    if (dato && !capa) return null
    const v = encuadrar(zona.caja, ancho, alto), [x, y, w, h] = v, [lienzo, c, s] = hoja(ancho, alto, v), linea = (d: Path2D, color: string, grosor: number) => { c.strokeStyle = color; c.lineWidth = (grosor * NITIDEZ) / s; c.stroke(d) }
    const imagenes = async (nombre: string, detalle: number) => {
      const lista = await Promise.all(cuadros(indice, nombre, p.mundo, s * detalle, v, p.tesela, 1).map(async (q) => [q, await abrir(q.archivo)] as const))
      for (const [q, i] of lista) if (i.naturalWidth) c.drawImage(i, q.x, q.y, q.lado + 0.4 / s, q.lado + 0.4 / s)
    }
    // Primero con menos detalle, para que no queden huecos.
    await imagenes(debajo, 0.25); await imagenes(debajo, 1)
    const colores = capa ? PALETAS[capa.indicador.tema]! : [], salto = capa ? colores.length - capa.cortes.length : 0
    if (capa) {
      c.globalAlpha = 0.76
      for (const z of capa.nivel === 3 ? distritos : p.zonas(capa.nivel)) { const n = capa.valores.get(z.codigo); c.fillStyle = n === undefined ? SIN_DATO : colores[grupo(n, capa.cortes) + salto]!; c.fill(new Path2D(z.d)) }
      c.globalAlpha = 1
    } else {
      const fuera = new Path2D(); fuera.rect(x, y, w, h); fuera.addPath(forma)
      c.fillStyle = 'rgba(255,255,255,0.58)'; c.fill(fuera, 'evenodd')
    }
    if (letra) await imagenes('calles', 1)
    linea(finas, 'rgba(255,255,255,0.75)', 2.6); linea(finas, 'rgba(21,28,64,0.75)', 1.1); linea(gruesas, 'rgba(21,28,64,0.75)', 1.8)
    linea(forma, '#ffffff', letra ? 9 : 6); linea(forma, TINTA, letra ? 4.2 : 2.8)

    // Los nombres van como texto, no dentro de la imagen: en el PDF se pueden buscar.
    const unidad = (w / ancho) * letra, tam = 11.5 * unidad
    // Cada distrito vecino se rotula a la mitad de lo que se alcanza a ver de él.
    const vecinos = letra ? distritos.filter((d) => !d.codigo.startsWith(codigo)).flatMap((d) => {
      const suya = new Path2D(d.d), vistos: [number, number][] = []
      for (let n = 1; n < 20; n++) for (let m = 1; m < 12; m++) { const q: [number, number] = [x + (w * n) / 20, y + (h * m) / 12]; if (c.isPointInPath(suya, (q[0] - x) * s, (q[1] - y) * s)) vistos.push(q) }
      const nombre = territorio(d.codigo)!.nombre.toUpperCase(), mitad = nombre.length * tam * 0.38, medio = [0, 1].map((e) => vistos.reduce((a, q) => a + q[e as 0 | 1], 0) / vistos.length) as [number, number]
      const centro = vistos.filter(([a, b]) => a - mitad > x && a + mitad < x + w && b > y + tam && b < y + h - tam).sort((a, b) => Math.hypot(a[0] - medio[0], a[1] - medio[1]) - Math.hypot(b[0] - medio[0], b[1] - medio[1]))[0]
      return vistos.length > 7 && centro ? [{ nombre, mitad, centro }] : []
    }) : []
    const cajas = vecinos.map(({ centro: [a, b], mitad }) => [a - mitad, b - tam, a + mitad, b + tam * 0.4] as Ventana)
    const adentro = (l: Letrero) => c.isPointInPath(forma, (l.x - x) * s, (l.y - y) * s)
    const nombres = letra ? acomodar(lugares.map(([nombre, lon, lat, clase]): Letrero => { const [a, b] = p.punto(lon, lat); return { nombre, x: a, y: b, clase } }).filter((l) => l.x > x && l.x < x + w && l.y > y && l.y < y + h)
      .map((l) => ({ l, orden: LETREROS[l.clase]!.orden + (adentro(l) ? 0 : 10) })).sort((a, b) => a.orden - b.orden).map(({ l }) => l), Math.log2((p.mundo * ancho) / (w * letra * 512)), v, unidad, cajas, 46) : []

    const i = capa?.indicador, valor = i && datos.en(i.codigo, codigo), aqui = capa && capa.nivel === nivel && valor !== undefined ? grupo(valor, capa.cortes) : -1
    return {
      titulo: i ? `${i.nombre}: ${valor === undefined ? 'sin dato' : conUnidad(valor, i)}` : FONDOS[debajo],
      leyenda: capa ? [...rangos(capa.cortes, capa.maximo, i!.decimales).map((texto, n) => ({ color: colores[n + salto]!, texto, aqui: n === aqui })), ...(distritos.some((z) => capa.nivel === 3 && !capa.valores.has(z.codigo)) ? [{ color: SIN_DATO, texto: 'Sin dato' }] : [])] : leyendaDe(debajo),
      nota: [i ? `Cada color reúne una cantidad parecida de ${capa!.nivel === 3 ? 'distritos' : 'departamentos'} del país. Dato de ${i.periodo}: ${i.fuente}, ${i.institucion}.` : CREDITOS[debajo as Exclude<Fondo, 'nada'>].texto, letra ? 'Calles y nombres: © colaboradores de OpenStreetMap.' : ''].filter(Boolean).join(' '),
      ancho, alto,
      pintar: (l, X, Y) => {
        const k = ancho / w, px = (a: number) => X + (a - x) * k, py = (b: number) => Y + (b - y) * k
        l.recorte(X, Y, ancho, alto, () => {
          l.imagen(lienzo, X, Y, ancho, alto)
          for (const d of vecinos) { const t = tam * k; l.texto(d.nombre, px(d.centro[0]) - l.medir(d.nombre, t, true) / 2, py(d.centro[1]), t, '#3a4dac', true, t * 0.3) }
          for (const n of nombres) {
            const e = LETREROS[n.clase]!, t = e.tamano * letra, monte = n.clase === 'v' || n.clase === 'c', r = (n.clase === 1 ? 4.6 : 3.2) * (letra / 1.35)
            if (monte) l.ruta(`M0,${-r * 1.7}L${r * 1.6},${r}L${-r * 1.6},${r}Z`, px(n.x), py(n.y), 1, { relleno: '#7a4a1e', trazo: '#ffffff', grosor: 1.2 })
            else if (n.clase !== 'a') l.circulo(px(n.x), py(n.y), r, { relleno: '#ffffff', trazo: TINTA, grosor: 1.6 })
            l.texto(n.nombre, px(n.x) + (n.clase === 'a' ? 0 : r + 4), py(n.y) + t * 0.35, t, monte ? '#6b3f17' : n.clase === 'a' ? '#0b5a7a' : TINTA, n.clase !== 5, t * 0.32)
          }
        })
        l.rect(X, Y, ancho, alto, { trazo: '#97a6e4', grosor: 1.2 })
      },
    }
  }

  /** El país en pequeño, con el lugar marcado. */
  function ubicacion(ancho: number, alto: number) {
    const q = plano(topo, '', 6, ancho, alto), [lienzo, c] = hoja(ancho, alto, [0, 0, ancho, alto]), departamento = ruta(codigo)[1]!.codigo, aca = q.silueta(codigo)!, [[a, b], [e, f]] = aca.caja, pais = new Path2D(q.silueta(PAIS.codigo)!.d)
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, ancho, alto)
    c.fillStyle = '#e3e8f7'; c.fill(pais)
    if (nivel > 1) { c.fillStyle = '#a9b6e8'; c.fill(new Path2D(q.silueta(departamento)!.d)) }
    c.strokeStyle = '#6276cf'; c.lineWidth = 0.8; c.stroke(new Path2D(q.linea(1))); c.strokeStyle = TINTA; c.lineWidth = 1; c.stroke(pais)
    c.fillStyle = MAIZ; c.fill(new Path2D(aca.d)); c.lineWidth = 1.4; c.stroke(new Path2D(aca.d))
    // Un distrito pequeño casi no se ve en el país: el círculo dice dónde buscarlo.
    if (nivel > 1) { c.beginPath(); c.arc((a + e) / 2, (b + f) / 2, Math.max(9, Math.hypot(e - a, f - b) / 2 + 5), 0, 2 * Math.PI); c.strokeStyle = '#c0392b'; c.lineWidth = 2.2; c.stroke() }
    return lienzo
  }
  return { mapa, ubicacion }
}
