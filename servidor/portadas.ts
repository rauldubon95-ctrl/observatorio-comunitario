// Lo que muestran Facebook, WhatsApp y otros al pegar un enlace del sitio.
// Los textos son fijos y el nombre del lugar sale de nuestra lista: nunca se escribe algo que venga en la dirección.
import { territorio } from '../src/lib/territorio.ts'
import { PAIS, SITIO } from '../src/sitio.ts'

const PORTADAS: Record<string, [titulo: string, resumen: string]> = {
  '/': [`${SITIO.nombre} de ${PAIS.nombre}`, 'Busque su distrito: población, agua, escuelas, internet, ambiente e historia, con datos públicos y su fuente.'],
  '/ambiente': [`Casos ambientales de ${PAIS.nombre}`, 'Ríos, lagos, bosques y comunidades, en el mapa, con lo que dicen las fuentes y los estudios.'],
  '/analisis': ['Análisis por distrito, municipio y departamento', 'Series de tiempo de 2007 a 2024, internet, agua, escuelas y pobreza: compare territorios y descargue los datos.'],
  '/transporte': [`Transporte colectivo en ${PAIS.nombre}`, 'Por dónde pasan los buses y a quiénes les quedan lejos.'],
  '/historia': [`Masacres del conflicto armado en ${PAIS.nombre}`, 'Dónde ocurrieron y qué dice cada fuente.'],
  '/colaborar': [`Cómo colaborar con el ${SITIO.nombre}`, 'Comunidades, instituciones, estudiantes y personas que programan: qué puede aportar cada quien.'],
}
/** Un caso o un hecho se reconoce por su código. Se acepta solo la forma que tienen los de verdad. */
const FICHAS: Record<string, [clave: string, titulo: string]> = { '/ambiente': ['caso', `Un caso ambiental de ${PAIS.nombre}, con sus fuentes`], '/historia': ['hecho', 'Un hecho del conflicto armado y lo que dice cada fuente'] }

/** «camino» es la dirección que la red social guarda: lleva el lugar o el caso, para que el enlace abra ahí y no en la portada. */
export function compartido(url: URL): { titulo: string; resumen: string; camino: string } {
  if (/^\/publicacion\/(PRE|OBS)-[0-9A-Z]{8}$/.test(url.pathname)) return { titulo: `Un caso registrado en el ${SITIO.nombre}`, resumen: 'Qué pasa, en qué territorio y de dónde sale la información.', camino: url.pathname }
  const suya = PORTADAS[url.pathname], [titulo, resumen] = suya ?? PORTADAS['/']!
  if (!suya) return { titulo, resumen, camino: '/' }
  const ficha = FICHAS[url.pathname], codigo = ficha && url.searchParams.get(ficha[0])
  if (codigo && /^[a-z0-9][a-z0-9-]{2,79}$/.test(codigo)) return { titulo: ficha[1], resumen, camino: `${url.pathname}?${ficha[0]}=${codigo}` }
  if (['/', '/ambiente', '/transporte', '/historia', '/analisis'].includes(url.pathname)) for (const clave of ['lugar', 'departamento']) {
    const t = territorio(url.searchParams.get(clave) ?? '')
    if (t?.nivel) return { titulo: url.pathname === '/' ? `${t.nombre}: datos, casos y mapa del territorio` : url.pathname === '/analisis' ? `${t.nombre}: cómo ha cambiado desde 2007` : `${t.nombre}. ${titulo}`, resumen: url.pathname === '/' ? 'Población, agua, escuelas, internet, ambiente e historia, con datos públicos y su fuente.' : url.pathname === '/analisis' ? 'Población, vivienda, agua, internet, nacimientos y pobreza: series de tiempo con su fuente.' : resumen, camino: `${url.pathname}?${clave}=${t.codigo}` }
  }
  return { titulo, resumen, camino: url.pathname }
}
