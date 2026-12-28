import { SITIO } from '../sitio.ts'

/** Suma una visita o una descarga a los totales del día. No envía quién es, ni qué territorio mira, ni deja nada guardado en el equipo.
 *  No cuenta a quien recolecta, al personal con sesión abierta ni a quien pide en su navegador que no lo rastreen. */
const PAGINAS: [RegExp, string][] = [[/^\/$/, 'mapa'], [/^\/publicacion\//, 'publicacion'], [/^\/(analisis|ambiente|transporte|historia|acerca|privacidad|solicitud|colaborar)$/, '']]
const LLEGADAS: [RegExp, string][] = [
  [/(^|\.)google\./, 'google'], [/(^|\.)(bing|duckduckgo|yahoo|ecosia|brave)\./, 'buscador'], [/(^|\.)(facebook\.com|fb\.me|messenger\.com)$/, 'facebook'], [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'], [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'], [/(^|\.)(x\.com|twitter\.com|t\.co)$/, 'x'],
  [/(^|\.)(chatgpt\.com|openai\.com|claude\.ai|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com|mistral\.ai)$/, 'ia'],
]
/** De qué sitio llegó, en grupos. El enlace exacto no se envía. */
export function llegada(referencia: string, propio: string): string {
  let sitio: string
  try { sitio = new URL(referencia).hostname } catch { return 'directo' }
  if (sitio === propio) return 'directo'
  if (/(^|\.)gemini\.google\.com$/.test(sitio)) return 'ia'
  // La clave es la que ya usa la base; el sitio al que corresponde está en la configuración.
  if (sitio === SITIO.sitioPropio || sitio.endsWith(`.${SITIO.sitioPropio}`)) return 'rauldubon'
  return LLEGADAS.find(([forma]) => forma.test(sitio))?.[1] ?? 'otro'
}
export function pagina(camino: string): string | undefined {
  for (const [forma, nombre] of PAGINAS) { const m = forma.exec(camino); if (m) return nombre || m[1] }
  return undefined
}

const cola: string[] = []
let visita = false, espera: ReturnType<typeof setTimeout> | undefined
function enviar() {
  clearTimeout(espera)
  if (!cola.length) return
  const cuerpo = JSON.stringify({ sucesos: cola.splice(0, 12) })
  if (cola.length) espera = setTimeout(enviar, 800)
  // Si no hay señal, no pasa nada.
  void fetch('/api/contar', { method: 'POST', credentials: 'omit', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: cuerpo }).catch(() => undefined)
}
function sumar(...sucesos: string[]) {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean }
  if (n.webdriver || n.globalPrivacyControl || n.doNotTrack === '1' || sessionStorage.getItem('ficha')) return
  cola.push(...sucesos)
  clearTimeout(espera)
  espera = setTimeout(enviar, 800)
}
export function contarPagina(camino: string): void {
  const p = pagina(camino)
  if (!p) return
  const primera = visita ? [] : ['visita', `origen.${llegada(document.referrer, location.hostname)}`]
  visita = true
  sumar(...primera, `pagina.${p}`)
}
export type Descargado = 'ficha' | 'mapa' | 'cuadro' | 'hecho' | 'informe'
export const contarDescarga = (que: `${Descargado}_${'pdf' | 'png' | 'jpg'}` | 'casos_csv' | 'historia_csv' | 'ambiente_csv' | 'estudios_csv' | 'transporte_csv' | 'datos_csv' | 'datos_geojson') => sumar(`descarga.${que}`)
if (typeof document !== 'undefined') {
  // Quien sale antes de que pase la espera también cuenta. Según el navegador avisa uno u otro.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') enviar() })
  addEventListener('pagehide', enviar)
}
