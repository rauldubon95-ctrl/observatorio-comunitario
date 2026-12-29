// Entrada en Cloudflare Workers: conecta el backend con Neon y con los límites de Cloudflare.
import { neon, neonConfig } from '@neondatabase/serverless'
import { CABECERAS_PAGINA } from './cabeceras.ts'
import { recordador, type Entorno, type Puerta } from './nucleo.ts'
import { atenderTexto, e, equivalente, lector } from './texto.ts'
import { compartido } from './portadas.ts'
import { contador, programa } from './visitas.ts'
import { PAIS, SITIO } from '../src/sitio.ts'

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

function conPortada(r: Response, url: URL): Response {
  const { titulo, resumen, camino } = compartido(url), propiedades = { 'og:type': 'website', 'og:site_name': SITIO.nombre, 'og:locale': PAIS.idioma.replace('-', '_'), 'og:title': titulo, 'og:description': resumen, 'og:url': url.origin + camino, 'og:image': `${url.origin}/portada.png`, 'og:image:width': '1200', 'og:image:height': '630', 'og:image:alt': `Mapa de ${PAIS.nombre} por distrito` }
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
    // La dirección del mapa del sitio tiene que ir completa: se escribe con la de quien publica, sin dejarla fija en un archivo.
    if (destino === '/robots.txt') {
      if (quien) contar([[quien.tipo, quien.nombre]])
      return new Response(p.method === 'HEAD' ? null : (await (await env.ASSETS.fetch(p)).text()).replace('{ORIGEN}', url.origin), { headers: { ...CABECERAS_PAGINA, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } })
    }
    if (!/^\/(?:texto(?:\/|$)|llms\.txt$|sitemap\.xml$)/.test(destino)) {
      if (quien) contar([[quien.tipo, quien.nombre]])
      return archivo(p, env)
    }
    const base = entorno(env)
    if (!(await base.permitir(p.headers.get('CF-Connecting-IP') ?? 'local', 'general'))) return new Response('Demasiadas peticiones. Espere un minuto.', { status: 429, headers: { ...CABECERAS_PAGINA, 'Retry-After': '60' } })
    const r = await atenderTexto(url.origin, destino, leer(async (f) => (f === 'series' ? (await env.ASSETS.fetch(new URL('/geo/series.json', url.origin))).text() : base.consultar('llamar', [null, f, '{}']))))
    if (quien) contar([[quien.tipo, quien.nombre]])
    return r ?? archivo(p, env)
  },
  async scheduled(_c, env): Promise<void> {
    await entorno(env).consultar('latido', [])
  },
} satisfies ExportedHandler<Env>
