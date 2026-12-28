import { PAIS } from '../src/sitio.ts'
// Cuenta visitas y descargas sin saber de quién son. De cada petición solo se toma a qué grupo pertenece
// (un país agrupado, una empresa de IA) y se suma uno. Nada de esto se guarda junto ni se puede relacionar.

/** Programas que se identifican al visitar. Es lo que dicen ser: no hay forma de comprobarlo. */
const PROGRAMAS: [RegExp, 'ia' | 'buscador', string][] = [
  [/GPTBot|ChatGPT|OAI-SearchBot|OpenAI/i, 'ia', 'chatgpt'],
  [/Claude|anthropic/i, 'ia', 'claude'],
  [/Google-Extended|Gemini|GoogleOther|Google-NotebookLM|Google-CloudVertexBot/i, 'ia', 'gemini'],
  [/Perplexity/i, 'ia', 'perplexity'],
  [/Copilot|BingPreview/i, 'ia', 'copilot'],
  [/meta-external|FacebookBot/i, 'ia', 'meta'],
  [/Mistral/i, 'ia', 'mistral'],
  [/Applebot/i, 'ia', 'apple'],
  [/Amazonbot|NovaAct/i, 'ia', 'amazon'],
  [/CCBot/i, 'ia', 'commoncrawl'],
  [/Bytespider|cohere-|DeepSeek|YouBot|Diffbot|DuckAssistBot|AI2Bot|xAI|Grok|Kagi|PanguBot|Timpibot/i, 'ia', 'otra'],
  [/Googlebot|Google-InspectionTool/i, 'buscador', 'google'],
  [/bingbot/i, 'buscador', 'bing'],
  [/DuckDuckBot/i, 'buscador', 'duckduckgo'],
  [/YandexBot/i, 'buscador', 'yandex'],
  [/\b(?:bot|crawler|spider)\b|bot\/|bot;|crawl/i, 'buscador', 'otro'],
]
export type Programa = { tipo: 'ia' | 'buscador'; nombre: string }
export function programa(p: Request): Programa | undefined {
  const quien = (p.headers.get('User-Agent') ?? '').slice(0, 400), hallado = PROGRAMAS.find(([forma]) => forma.test(quien))
  return hallado && { tipo: hallado[1], nombre: hallado[2] }
}

const VECINOS = new Set<string>(PAIS.vecinos)
export const region = (pais: unknown) => (pais === PAIS.codigo ? 'sv' : VECINOS.has(String(pais)) ? 'centroamerica' : 'otro')

export type Suceso = [tipo: string, detalle: string]
/** Lo que puede avisar una página. La lista exacta de lo que se cuenta está en la base. */
export function sucesos(cuerpo: string, pais: unknown): Suceso[] {
  let d: unknown
  try { d = JSON.parse(cuerpo) } catch { return [] }
  const lista = (d as { sucesos?: unknown } | null)?.sucesos
  if (!Array.isArray(lista)) return []
  return lista.slice(0, 12).flatMap((x): Suceso[] => {
    if (x === 'visita') return [['visita', region(pais)]]
    const m = typeof x === 'string' ? /^(pagina|descarga|origen)\.([a-z_]{1,20})$/.exec(x) : null
    return m ? [[m[1]!, m[2]!]] : []
  })
}

/** Junta lo contado y lo envía cada tanto, para no despertar la base con cada visita. */
export function contador(pausa: number) {
  let pendiente = new Map<string, number>(), ultimo = 0, programado = 0
  const vaciar = async (enviar: (totales: string) => Promise<unknown>) => {
    if (!pendiente.size) return
    const lote = pendiente
    pendiente = new Map(); ultimo = Date.now(); programado = 0
    // Si falla se pierde la cuenta de esos segundos, nunca la visita.
    try { await enviar(JSON.stringify([...lote].map(([k, n]) => [...k.split('|'), n]))) } catch { console.error('no se pudo contar') }
  }
  /** El servidor espera esta promesa después de responder. Cada petición usa su propia conexión. */
  return async (lista: Suceso[], enviar: (totales: string) => Promise<unknown>): Promise<void> => {
    for (const s of lista) { const k = s.join('|'); if (pendiente.size < 100 || pendiente.has(k)) pendiente.set(k, (pendiente.get(k) ?? 0) + 1) }
    if (Date.now() - ultimo < pausa) {
      if (!pendiente.size || Date.now() < programado) return
      programado = Date.now() + pausa + 5000
      await new Promise((r) => setTimeout(r, pausa))
    }
    await vaciar(enviar)
  }
}
