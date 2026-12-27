// El mismo contenido público, en páginas sencillas: para programas de IA, buscadores, lectores de pantalla y conexiones lentas.
// Solo lee lo que cualquier visita puede ver. Todo texto que viene de la base se escapa antes de escribirlo.
import { armarDatos, conUnidad, type DatosMapa } from '../src/lib/capas.ts'
import { dondeEsta, EXACTITUD, referencia } from '../src/lib/ambiente.ts'
import { ESTADOS, TIPOS } from '../src/lib/fondos.ts'
import { donde, fechaHecho, loQueDice, ocurrioEn, RESPALDO, victimas } from '../src/lib/historia.ts'
import { hijos, nombreZona, ruta, territorio, TERRITORIOS } from '../src/lib/territorio.ts'
import { leerHechos, leerInternet, leerTransporte } from '../src/lib/resumen.ts'
import { HOGARES, type Ambiental, type CasoPrensa, type Categoria, type Estudio, type FuenteHistorica, type Hecho, type Indicador, type Publicacion } from '../src/lib/tipos.ts'
import { CABECERAS_PAGINA } from './cabeceras.ts'

type Mapa = { indicadores: string[]; valores: Record<string, (number | null)[]> }
export type Lector = <T>(funcion: string) => Promise<T>
const CODIGO = 'https://github.com/rauldubon95-ctrl/observatorio-comunitario'

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
/** Escribe un texto cualquiera sin que pueda convertirse en código de la página. */
export const e = (t: unknown) => String(t ?? '').replace(/[&<>"']/g, (l) => ESCAPES[l]!)
/** Solo enlaces web: descarta «javascript:» y parecidos. */
const enlace = (href: string, texto: string) => (/^(?:https:\/\/|\/)/.test(href) ? `<a href="${e(href)}" rel="noreferrer">${e(texto)}</a>` : e(texto))
const lista = (filas: string[]) => (filas.length ? `<ul>${filas.map((f) => `<li>${f}</li>`).join('')}</ul>` : '')
const tabla = (titulos: string[], filas: string[][]) => `<table><thead><tr>${titulos.map((t) => `<th scope="col">${e(t)}</th>`).join('')}</tr></thead><tbody>${filas.map((f) => `<tr>${f.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`
const NIVEL = ['País', 'Departamento', 'Municipio', 'Distrito']

function pagina(origen: string, camino: string, titulo: string, resumen: string, cuerpo: string): string {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${e(titulo)} | Observatorio Comunitario</title>
<meta name="description" content="${e(resumen)}"><link rel="canonical" href="${e(origen + camino)}"><link rel="stylesheet" href="/texto.css"><link rel="icon" href="/icono.svg" type="image/svg+xml"></head><body>
<header><p><a href="/texto">Observatorio Comunitario</a>. Versión en texto. <a href="/">Ir al mapa</a></p><nav aria-label="Principal"><a href="/texto/datos">Datos y fuentes</a> <a href="/texto/casos">Casos</a> <a href="/texto/ambiente">Ambiente</a> <a href="/texto/internet">Internet</a> <a href="/texto/transporte">Transporte</a> <a href="/texto/historia">Historia</a></nav></header>
<main><h1>${e(titulo)}</h1><p>${e(resumen)}</p>${cuerpo}</main>
<footer><p>Al citar, nombre la fuente de cada dato y al Observatorio Comunitario, de José Raúl Dubón Huezo, con la dirección de esta página. Programa libre, AGPL-3.0: ${enlace(CODIGO, 'ver el código')}.</p></footer></body></html>`
}

const caso = (c: CasoPrensa, temas: Map<string, string>) => `${e(c.publicado)}. <strong>${e(temas.get(c.categoria) ?? c.categoria)}</strong>. ${e([c.lugar, nombreZona(c.territorio)].filter(Boolean).join('. '))}. ${e(c.resumen)} Fuente: ${enlace(c.enlace, `${c.medio}, «${c.titulo}»`)}.`
const reporte = (p: Publicacion, temas: Map<string, string>) => `${e(p.periodo.slice(0, 7))}. <strong>${e(temas.get(p.categoria) ?? p.categoria)}</strong>. ${e(nombreZona(p.territorio))}. ${e(p.resumen)} ${e(HOGARES[p.hogares] ?? '')}. Reporte de una organización.`
const hecho = (h: Hecho, fuentes: FuenteHistorica[]) => `<strong>${e(h.nombre)}</strong>, ${e(fechaHecho(h))}. ${e(donde(h))}. ${e(victimas(h))}. ${e([h.resumen, h.atribucion, h.nota].filter(Boolean).join(' '))}${lista(h.fuentes.map((c) => { const f = fuentes.find((x) => x.codigo === c.fuente)!; return `${e(loQueDice(c))} ${enlace(f.enlace, f.nombre)}. ${e(RESPALDO[f.respaldo])}.` }))}`
const estudio = (x: Estudio) => `${enlace(x.enlace, x.titulo)}. ${e(x.autores)}. ${e(referencia(x))} ${e(x.resumen)}`
const ambiental = (c: Ambiental, estudios: Estudio[]) => `<strong>${e(c.nombre)}</strong>. ${e(TIPOS[c.tipo].nombre)}. ${e(ESTADOS[c.estado])}${c.desde ? `. Desde ${c.desde}` : ''}. ${e(dondeEsta(c))}. ${e([c.resumen, c.situacion, c.nota].filter(Boolean).join(' '))} ${e(EXACTITUD[c.precision])}${lista(c.fuentes.map((f) => `${enlace(f.enlace, f.titulo)}. ${e(f.nombre)}${f.publicado ? `, ${e(f.publicado)}` : ''}.`))}${lista(estudios.filter((x) => x.casos.includes(c.codigo)).map((x) => `Estudio: ${estudio(x)}`))}`
const temasDe = (c: Categoria[]) => new Map(c.map((x) => [x.codigo, x.nombre]))
const enZona = (zona: string) => (c: { territorio: string }) => c.territorio === zona || c.territorio.startsWith(`${zona}-`)

const INTERNET = ['internet', 'uso_internet', 'computadora', 'sin_conexion']
function cuadro(datos: DatosMapa, nivel: 1 | 2 | 3, codigos: string[]): string {
  const columnas = codigos.flatMap((c) => datos.indicadores.filter((i) => i.codigo === c))
  return tabla([NIVEL[nivel]!, ...columnas.map((i) => `${i.nombre} (${i.periodo})`)], TERRITORIOS.filter((t) => t.nivel === nivel).map((t) => [enlace(`/texto/${t.codigo}`, nivel === 1 ? t.nombre : nombreZona(t.codigo)), ...columnas.map((i) => { const v = datos.en(i.codigo, t.codigo); return v === undefined ? 'Sin dato' : e(v.toLocaleString('es-SV', { maximumFractionDigits: i.decimales })) })]))
}
/** Devuelve la página pedida o null si no existe. */
export async function escribir(origen: string, camino: string, leer: Lector): Promise<string | null> {
  if (camino === '/texto') {
    const [mapa, casos, historia, ambientales] = await Promise.all([leer<Mapa>('datos_mapa'), leer<CasoPrensa[]>('casos_prensa'), leer<{ hechos: Hecho[] }>('historia'), leer<Ambiental[]>('ambiente')])
    return pagina(origen, camino, 'Datos y problemas comunitarios de El Salvador', 'Registro de problemas comunitarios, datos oficiales e historia por distrito, municipio y departamento.',
      `<p>Hay ${mapa.indicadores.length} datos por territorio, ${casos.length} casos tomados de la prensa, ${ambientales.length} casos ambientales y ${historia.hechos.length} hechos del conflicto armado. No se publica quién reporta ni el lugar exacto de los reportes.</p>
<h2>Páginas</h2>${lista([`${enlace('/texto/datos', 'Datos y fuentes')}: qué mide cada dato, de qué año es y de dónde sale.`, `${enlace('/texto/casos', 'Casos')}: problemas comunitarios publicados, con su fuente.`, `${enlace('/texto/ambiente', 'Ambiente')}: casos ambientales registrados, con su fuente y los estudios que los tratan.`, `${enlace('/texto/internet', 'Internet')}: qué tan parejo es el acceso, por departamento y distrito.`, `${enlace('/texto/transporte', 'Transporte')}: rutas, flota de autobuses y siniestros viales.`, `${enlace('/texto/historia', 'Historia')}: masacres del conflicto armado, con lo que dice cada fuente.`])}
<h2>Territorios</h2>${hijos('SV').map((d) => `<h3>${enlace(`/texto/${d.codigo}`, d.nombre)}</h3>${lista(hijos(d.codigo).map((m) => `${enlace(`/texto/${m.codigo}`, m.nombre)}: ${hijos(m.codigo).map((x) => enlace(`/texto/${x.codigo}`, x.nombre)).join(', ')}.`))}`).join('')}`)
  }
  if (camino === '/texto/datos') {
    const indicadores = await leer<Indicador[]>('indicadores'), fuentes = [...new Map(indicadores.map((i) => [i.fuente, i])).values()]
    return pagina(origen, camino, 'Datos y fuentes', 'Qué mide cada dato, su unidad, su año, en qué territorios existe y de dónde sale.',
      `${tabla(['Dato', 'Unidad', 'Año', 'Existe por', 'Qué es', 'Fuente'], indicadores.map((i) => [e(i.nombre), e(i.unidad), e(i.periodo), e(i.niveles.map((n) => NIVEL[n]!.toLowerCase()).join(', ')), e(i.descripcion), e(i.fuente)]))}
<h2>Fuentes y sus límites</h2>${lista(fuentes.map((f) => `${enlace(f.enlace, f.fuente)}, ${e(f.institucion)}. ${e(f.nota)}`))}<p>Los valores de cada lugar están en su página, desde ${enlace('/texto', 'la lista de territorios')}. Donde falta un dato dice «sin dato»: no significa cero.</p>`)
  }
  if (camino === '/texto/casos') {
    const [casos, reportes, categorias] = await Promise.all([leer<CasoPrensa[]>('casos_prensa'), leer<Publicacion[]>('mapa_publico'), leer<Categoria[]>('categorias')]), temas = temasDe(categorias)
    return pagina(origen, camino, 'Casos', 'Problemas comunitarios tomados de la prensa y reportes de organizaciones.',
      `<p>Los casos de prensa no han sido comprobados en el lugar por ninguna organización. Un tema con más casos es un tema que la prensa cubrió más, no necesariamente el más frecuente.</p><h2>Prensa: ${casos.length}</h2>${lista(casos.map((c) => caso(c, temas)))}<h2>Reportes de organizaciones: ${reportes.length}</h2>${lista(reportes.map((p) => reporte(p, temas)))}`)
  }
  if (camino === '/texto/ambiente') {
    const [casos, estudios] = await Promise.all([leer<Ambiental[]>('ambiente'), leer<Estudio[]>('estudios')]), generales = estudios.filter((x) => !x.casos.length)
    return pagina(origen, camino, 'Casos ambientales', 'Problemas ambientales de El Salvador que registran organizaciones, prensa e instituciones, con lo que dice cada fuente.',
      `<p>El registro no está completo. Que un lugar tenga más casos significa que hay más denuncias publicadas, no que tenga más daño. Los resúmenes dicen lo que afirma cada fuente.</p><h2>Casos: ${casos.length}</h2>${lista(casos.map((c) => ambiental(c, estudios)))}<h2>Estudios sobre todo el país: ${generales.length}</h2>${lista(generales.map(estudio))}<p>Los estudios se buscaron en OpenAlex y se resumieron con palabras propias. No siempre coinciden entre sí ni con las denuncias.</p>`)
  }
  if (camino === '/texto/internet') {
    const [indicadores, todo] = await Promise.all([leer<Indicador[]>('indicadores'), leer<Mapa>('datos_mapa')]), datos = armarDatos(indicadores, todo), brecha = leerInternet(datos)
    return pagina(origen, camino, 'Acceso a internet', 'Qué tan parejo es el internet en los hogares de El Salvador, por departamento y distrito, según el censo de 2024.',
      `${brecha ? lista(brecha.frases.map(e)) : '<p>Sin dato.</p>'}<p>El censo no preguntó la velocidad, el precio ni si alcanza el saldo.</p><h2>Por departamento</h2>${cuadro(datos, 1, INTERNET)}<h2>Por distrito</h2>${cuadro(datos, 3, INTERNET)}`)
  }
  if (camino === '/texto/transporte') {
    const [indicadores, todo] = await Promise.all([leer<Indicador[]>('indicadores'), leer<Mapa>('datos_mapa')]), datos = armarDatos(indicadores, todo)
    return pagina(origen, camino, 'Transporte colectivo', 'Rutas, flota de autobuses y microbuses, y siniestros viales de El Salvador, con datos del Viceministerio de Transporte.',
      `${lista(leerTransporte(datos, '').map(e))}<p>La flota solo se publica por departamento (2020) y, por distrito, en 14 del área metropolitana de San Salvador (2019). Donde falta dice «sin dato»: no se estima.</p>
<h2>Por departamento</h2>${cuadro(datos, 1, ['flota_autobuses', 'flota_microbuses', 'flota', 'flota_tasa', 'rutas_bus', 'viales_fallecidos'])}<h2>Por municipio</h2>${cuadro(datos, 2, ['rutas_autobus', 'rutas_microbus', 'rutas_bus', 'viales_fallecidos'])}<h2>Por distrito</h2>${cuadro(datos, 3, ['rutas_autobus', 'rutas_microbus', 'rutas_bus', 'flota_local', 'viales_fallecidos'])}`)
  }
  if (camino === '/texto/historia') {
    const { hechos, fuentes } = await leer<{ hechos: Hecho[]; fuentes: FuenteHistorica[] }>('historia')
    return pagina(origen, camino, 'Masacres del conflicto armado', 'Hechos de 1974 a 1991 que las fuentes registran como masacres o ejecuciones de varias personas, con lo que dice cada una.',
      `<p>El registro no está completo. La mayor parte viene de recopilaciones que no han sido comprobadas caso por caso. Las cifras son las que da cada fuente: no se suman ni se promedian.</p><h2>Qué muestra el registro</h2>${lista(leerHechos(hechos, fuentes, '').map(e))}<h2>Hechos: ${hechos.length}</h2>${lista(hechos.map((h) => hecho(h, fuentes)))}<h2>Fuentes</h2>${lista(fuentes.map((f) => `${enlace(f.enlace, f.nombre)}. ${e(RESPALDO[f.respaldo])}.`))}`)
  }
  const t = territorio(camino.slice('/texto/'.length))
  if (!t || t.nivel < 1) return null
  const [mapa, indicadores, casos, reportes, categorias, { hechos, fuentes }, todosAmbientales, estudios] = await Promise.all([
    leer<Mapa>('datos_mapa'), leer<Indicador[]>('indicadores'), leer<CasoPrensa[]>('casos_prensa'), leer<Publicacion[]>('mapa_publico'), leer<Categoria[]>('categorias'), leer<{ hechos: Hecho[]; fuentes: FuenteHistorica[] }>('historia'), leer<Ambiental[]>('ambiente'), leer<Estudio[]>('estudios')])
  const ambientales = todosAmbientales.filter(enZona(t.codigo))
  const temas = temasDe(categorias), aqui = enZona(t.codigo), propios = [...casos.filter(aqui).map((c) => caso(c, temas)), ...reportes.filter(aqui).map((p) => reporte(p, temas))], ocurridos = hechos.filter((h) => ocurrioEn(h, t.codigo))
  const valores = mapa.valores[t.codigo] ?? [], columna = new Map(mapa.indicadores.map((c, n) => [c, n]))
  const filas = indicadores.filter((i) => (i.niveles as number[]).includes(t.nivel)).map((i) => { const v = valores[columna.get(i.codigo) ?? -1]; return [e(i.tema), e(i.nombre), typeof v === 'number' ? e(conUnidad(v, i)) : 'Sin dato', e(i.periodo), e(i.fuente)] })
  return pagina(origen, camino, t.nombre, `${NIVEL[t.nivel]} de El Salvador${t.nivel > 1 ? `, en ${ruta(t.codigo).slice(1, -1).reverse().map((x) => x.nombre).join(', ')}` : ''}: datos oficiales, casos e historia.`,
    `${t.nivel > 1 ? `<p>Pertenece a ${enlace(`/texto/${t.padre}`, territorio(t.padre!)!.nombre)}.</p>` : ''}${hijos(t.codigo).length ? `<h2>${t.nivel === 1 ? 'Municipios' : 'Distritos'}</h2>${lista(hijos(t.codigo).map((h) => enlace(`/texto/${h.codigo}`, h.nombre)))}` : ''}
<h2>Datos</h2>${tabla(['Tema', 'Dato', 'Valor', 'Año', 'Fuente'], filas)}<p>${enlace('/texto/datos', 'Qué mide cada dato y sus límites')}.</p>
<h2>Casos: ${propios.length}</h2>${lista(propios)}<h2>Casos ambientales: ${ambientales.length}</h2>${lista(ambientales.map((c) => ambiental(c, estudios)))}<h2>Hechos del conflicto armado: ${ocurridos.length}</h2>${lista(ocurridos.map((h) => hecho(h, fuentes)))}`)
}

export const presentacion = (origen: string) => `# Observatorio Comunitario

> Problemas comunitarios, datos oficiales e historia de El Salvador por distrito, municipio y departamento. En español. Dirige José Raúl Dubón Huezo, sociólogo.

Los programas de IA pueden leer y citar este contenido. Al citar, nombre la fuente de cada dato y la dirección de la página. No publica quién reporta ni lugares exactos.

## Páginas en texto

- [Inicio y lista de territorios](${origen}/texto)
- [Qué mide cada dato, su año, su fuente y sus límites](${origen}/texto/datos)
- [Casos tomados de la prensa y reportes de organizaciones](${origen}/texto/casos)
- [Casos ambientales registrados, con su fuente y los estudios que los tratan](${origen}/texto/ambiente)
- [Acceso a internet por departamento y distrito](${origen}/texto/internet)
- [Transporte: rutas, flota y siniestros viales](${origen}/texto/transporte)
- [Masacres del conflicto armado, con lo que dice cada fuente](${origen}/texto/historia)

## Datos de un lugar

Cada territorio tiene una página: \`${origen}/texto/CODIGO\`. Ejemplos:

${['SV-MO', 'SV-MO-NORTE', 'SV-MO-NORTE-PERQUIN'].map((c) => `- [${NIVEL[territorio(c)!.nivel]} ${territorio(c)!.nombre}](${origen}/texto/${c})`).join('\n')}

## Cómo leerlo

- «Sin dato» no significa cero.
- Los casos de prensa no son una muestra del país.
- Los casos ambientales son denuncias y registros publicados: muestran dónde se ha denunciado, no dónde hay más daño.
- En Historia, las cifras de víctimas son las que da cada fuente. No las sume.
`
export const mapaDelSitio = (origen: string) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', '/analisis', '/ambiente', '/transporte', '/historia', '/colaborar', '/acerca', '/privacidad', '/texto', '/texto/datos', '/texto/casos', '/texto/ambiente', '/texto/internet', '/texto/transporte', '/texto/historia', ...TERRITORIOS.filter((t) => t.nivel > 0).map((t) => `/texto/${t.codigo}`)].map((c) => `<url><loc>${e(origen + c)}</loc></url>`).join('')}</urlset>\n`

/** Qué página en texto dice lo mismo que una del sitio. */
export const equivalente = (camino: string) => (camino === '/' || camino === '/acerca' ? '/texto' : camino === '/analisis' ? '/texto/datos' : camino === '/historia' || camino === '/ambiente' || camino === '/transporte' ? `/texto${camino}` : camino.startsWith('/publicacion/') ? '/texto/casos' : null)

const respuesta = (estado: number, tipo: string, cuerpo: string) => new Response(cuerpo, { status: estado, headers: { ...CABECERAS_PAGINA, 'Content-Type': `${tipo}; charset=utf-8`, 'Cache-Control': estado === 200 ? 'public, max-age=600' : 'no-store', Vary: 'User-Agent' } })

/** Lo público cambia poco: se recuerda unos minutos, ya leído, para que un programa que recorre todo el sitio no fatigue la base. */
export function lector(minutos: number) {
  const guardado = new Map<string, { hasta: number; dato: unknown }>()
  return (consultar: (funcion: string) => Promise<string>): Lector => async <T>(funcion: string) => {
    const ya = guardado.get(funcion)
    if (ya && ya.hasta > Date.now()) return ya.dato as T
    const dato = JSON.parse(await consultar(funcion)) as T
    guardado.set(funcion, { hasta: Date.now() + minutos * 60_000, dato })
    return dato
  }
}

/** Responde a una dirección de texto. Devuelve null si no es una. */
export async function atenderTexto(origen: string, camino: string, leer: Lector): Promise<Response | null> {
  if (camino === '/llms.txt') return respuesta(200, 'text/plain', presentacion(origen))
  if (camino === '/sitemap.xml') return respuesta(200, 'application/xml', mapaDelSitio(origen))
  if (camino !== '/texto' && !/^\/texto\/[A-Za-z0-9-]{2,80}$/.test(camino)) return camino.startsWith('/texto') ? respuesta(404, 'text/html', pagina(origen, '/texto', 'Esta página no existe', 'Revise la dirección.', '')) : null
  try {
    const html = await escribir(origen, camino, leer)
    return html ? respuesta(200, 'text/html', html) : respuesta(404, 'text/html', pagina(origen, '/texto', 'Esta página no existe', 'Revise la dirección o empiece por la lista de territorios.', ''))
  } catch {
    console.error('fallo al armar una página en texto')
    return respuesta(503, 'text/html', pagina(origen, '/texto', 'El servicio no respondió', 'Intente de nuevo en unos minutos.', ''))
  }
}
