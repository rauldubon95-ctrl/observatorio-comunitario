// Entrada en Cloudflare Workers: conecta el backend con Neon y con los límites de Cloudflare.
import { neon, neonConfig } from '@neondatabase/serverless'
import { CABECERAS_PAGINA } from './cabeceras.ts'
import { recordador, type Entorno, type Puerta } from './nucleo.ts'
import { atenderTexto, e, equivalente, lector } from './texto.ts'
import { contador, programa } from './visitas.ts'

// Solo en pruebas locales: un puente hace de Neon frente a una base en la misma computadora.
const puente = (env: Env): string | undefined => {
  const u = (env as { PUENTE_LOCAL?: string }).PUENTE_LOCAL
  return u && /^http:\/\/127\.0\.0\.1:\d+\/sql$/.test(u) ? u : undefined
}

const conectar = (env: Env) => {
  const u = puente(env)
  if (u) neonConfig.fetchEndpoint = u
  if (!env.URL_BASE || (env.PIMIENTA ?? '').length < 32 || (env.LLAVE ?? '').length < 32) throw new Error('Faltan secretos: URL_BASE, PIMIENTA o LLAVE.')
  return neon(env.URL_BASE, { arrayMode: true })
}

const entorno = (env: Env): Entorno => {
  const sql = conectar(env)
  return {
    pimienta: env.PIMIENTA, llave: env.LLAVE,
    // «funcion» viene de una lista fija del código; los valores siempre viajan como parámetros.
    consultar: async (funcion: Puerta, valores) => {
      const marcas = valores.map((_, i) => `$${i + 1}::text`).join(', ')
      const filas = (await sql.query(`select puerta.${funcion}(${marcas})`, valores)) as unknown[][]
      return String(filas[0]![0])
    },
    permitir: async (quien, tipo) => (await { cuenta: env.LIMITE_CUENTA, conteo: env.LIMITE_CONTEO, general: env.LIMITE_GENERAL }[tipo].limit({ key: quien })).success,
  }
}

const DOS_MINUTOS = 120_000
let atender: ReturnType<typeof recordador> | undefined
let sumar: ReturnType<typeof contador> | undefined
let leer: ReturnType<typeof lector> | undefined

/** Lo que muestran Facebook, WhatsApp y otros al pegar un enlace. Los textos son fijos: no llevan nada de lo que venga en la dirección. */
const PORTADAS: Record<string, [titulo: string, resumen: string]> = {
  '/': ['Observatorio Comunitario de El Salvador', 'Busque su distrito: población, agua, escuelas, internet, ambiente e historia, con datos públicos y su fuente.'],
  '/ambiente': ['Casos ambientales de El Salvador', 'Ríos, lagos, bosques y comunidades, en el mapa, con lo que dicen las fuentes y los estudios.'],
  '/analisis': ['Análisis por distrito, municipio y departamento', 'Internet, agua, escuelas, pobreza y producción: compare territorios y descargue los datos.'],
  '/transporte': ['Transporte colectivo en El Salvador', 'Por dónde pasan los buses y a quiénes les quedan lejos.'],
  '/historia': ['Masacres del conflicto armado en El Salvador', 'Dónde ocurrieron y qué dice cada fuente.'],
  '/colaborar': ['Cómo colaborar con el Observatorio Comunitario', 'Comunidades, instituciones, estudiantes y personas que programan: qué puede aportar cada quien.'],
}
function conPortada(r: Response, url: URL): Response {
  const [titulo, resumen] = PORTADAS[url.pathname] ?? PORTADAS['/']!, propiedades = { 'og:type': 'website', 'og:site_name': 'Observatorio Comunitario', 'og:locale': 'es_SV', 'og:title': titulo, 'og:description': resumen, 'og:url': url.origin + (PORTADAS[url.pathname] ? url.pathname : '/'), 'og:image': `${url.origin}/portada.png`, 'og:image:width': '1200', 'og:image:height': '630', 'og:image:alt': 'Mapa de El Salvador por distrito' }
  return new HTMLRewriter()
    .on('title', { element: (x) => { x.setInnerContent(titulo) } })
    .on('meta[name="description"]', { element: (x) => { x.setAttribute('content', resumen) } })
    .on('head', { element: (x) => { x.append(Object.entries(propiedades).map(([k, v]) => `<meta property="${e(k)}" content="${e(v)}">`).join('') + '<meta name="twitter:card" content="summary_large_image">', { html: true }) } })
    .transform(r)
}
/** Un archivo del sitio, siempre con sus cabeceras de seguridad. */
async function archivo(p: Request, env: Env): Promise<Response> {
  const r = await env.ASSETS.fetch(p), h = new Headers(r.headers)
  for (const [k, v] of Object.entries(CABECERAS_PAGINA)) h.set(k, v)
  const lista = new Response(r.body, { status: r.status, statusText: r.statusText, headers: h })
  return /^text\/html/.test(h.get('Content-Type') ?? '') && r.status === 200 ? conPortada(lista, new URL(p.url)) : lista
}

export default {
  async fetch(p, env, ctx): Promise<Response> {
    const local = !!puente(env), url = new URL(p.url)
    atender ??= recordador(local ? 0 : DOS_MINUTOS)
    sumar ??= contador(local ? 0 : 20_000)
    leer ??= lector(local ? 0 : 10)
    const contar: NonNullable<Entorno['contar']> = (lista) => ctx.waitUntil(sumar!(lista, (t) => entorno(env).consultar('contar', [t])))
    if (url.pathname.startsWith('/api/')) return atender(p, () => ({ ...entorno(env), contar }))
    if (p.method !== 'GET' && p.method !== 'HEAD') return new Response('Método no permitido.', { status: 405, headers: CABECERAS_PAGINA })

    // Una IA no ejecuta la aplicación: recibe lo mismo escrito en una página sencilla.
    const quien = programa(p), destino = (quien?.tipo === 'ia' && equivalente(url.pathname)) || url.pathname
    if (destino === '/robots.txt' || !/^\/(?:texto(?:\/|$)|llms\.txt$|sitemap\.xml$)/.test(destino)) {
      if (quien) contar([[quien.tipo, quien.nombre]])
      return archivo(p, env)
    }
    const base = entorno(env)
    if (!(await base.permitir(p.headers.get('CF-Connecting-IP') ?? 'local', 'general'))) return new Response('Demasiadas peticiones. Espere un minuto.', { status: 429, headers: { ...CABECERAS_PAGINA, 'Retry-After': '60' } })
    const r = await atenderTexto(url.origin, destino, leer((f) => base.consultar('llamar', [null, f, '{}'])))
    if (quien) contar([[quien.tipo, quien.nombre]])
    return r ?? archivo(p, env)
  },
  async scheduled(_c, env): Promise<void> {
    await entorno(env).consultar('latido', [])
  },
} satisfies ExportedHandler<Env>
