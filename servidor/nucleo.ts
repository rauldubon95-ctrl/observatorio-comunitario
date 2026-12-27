// El backend. Recibe la petición, frena abusos y se la pasa a la base, que es quien decide.
// No guarda ni registra direcciones IP, contenidos ni identidades.
import { programa, sucesos, type Suceso } from './visitas.ts'

export type Tipo = 'general' | 'cuenta' | 'conteo'
export type Entorno = {
  /** Ejecuta una función del esquema «puerta» y devuelve su respuesta como texto. */
  consultar: (funcion: Puerta, valores: (string | null)[]) => Promise<string>
  /** Dice si quien llama todavía puede hacerlo. */
  permitir: (quien: string, tipo: Tipo) => Promise<boolean>
  /** Suma a los totales del día. No recibe quién visita. */
  contar?: (lista: Suceso[]) => void
  /** Secretos que nunca están en la base: si se filtra una copia, las contraseñas y los códigos no se pueden usar. */
  pimienta: string
  llave: string
}
export type Puerta = 'llamar' | 'crear_cuenta' | 'entrar' | 'iniciar_factor' | 'confirmar_factor' | 'unirse' | 'salir' | 'latido' | 'contar' | 'cambiar_clave'

const TAMANO_MAXIMO = 700_000
const CABECERAS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
}
export const responder = (estado: number, cuerpo: string) => new Response(cuerpo, { status: estado, headers: CABECERAS })
const error = (estado: number, mensaje: string, pista: string | null) => responder(estado, JSON.stringify({ mensaje, pista }))

/** La contraseña no viaja a la base: va una huella que además depende de un secreto del servidor. */
async function huellaDeClave(clave: string, pimienta: string): Promise<string> {
  const letras = new TextEncoder()
  const llave = await crypto.subtle.importKey('raw', letras.encode(pimienta), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const h = await crypto.subtle.sign('HMAC', llave, letras.encode(clave.normalize('NFKC')))
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const ESTADOS: Record<string, number> = { PT400: 400, PT401: 401, PT403: 403, PT404: 404, PT429: 429 }

/** Traduce los errores de la base. Solo deja pasar los mensajes escritos para personas. */
function traducir(e: unknown): Response {
  const { code = '', message = '', hint = null } = (e ?? {}) as { code?: string; message?: string; hint?: string | null }
  if (ESTADOS[code]) return error(ESTADOS[code], message, hint)
  // Clases 22 y 23: datos con forma equivocada. El detalle no se muestra.
  if (/^2[23]/.test(code)) return error(400, 'Revise los datos e intente de nuevo.', 'dato_invalido')
  console.error('fallo inesperado', code || 'sin código')
  return error(500, 'El servicio no respondió. Intente más tarde.', null)
}

async function leerCuerpo(p: Request): Promise<string | null> {
  if (Number(p.headers.get('Content-Length') ?? 0) > TAMANO_MAXIMO) return null
  const t = await p.text()
  return t.length > TAMANO_MAXIMO ? null : t
}

const fuerte = (clave: string) => clave.length >= 12 && clave.length <= 200 && /\p{L}/u.test(clave) && /\d/.test(clave)
const DEBIL = 'Use al menos 12 caracteres, con letras y números.'
const texto = (v: unknown) => (typeof v === 'string' ? v : '')

export async function atender(p: Request, e: Entorno): Promise<Response> {
  const url = new URL(p.url)
  const ruta = /^\/api\/([a-z_]{2,40})(?:\/([a-z_]{2,40}))?$/.exec(url.pathname)
  if (!ruta) return error(404, 'Esa acción no existe.', 'no_existe')
  if (p.method !== 'POST') return error(405, 'Método no permitido.', 'metodo')
  const origen = p.headers.get('Origin')
  if (origen && origen !== url.origin) return error(403, 'Origen no permitido.', 'origen')
  if (!/^application\/json\b/i.test(p.headers.get('Content-Type') ?? '')) return error(415, 'Formato no permitido.', 'formato')

  const cuenta = ruta[1] === 'cuenta' ? ruta[2] : undefined
  if (ruta[2] && !cuenta) return error(404, 'Esa acción no existe.', 'no_existe')
  const sensible = cuenta === 'crear' || cuenta === 'entrar' || cuenta === 'confirmar' || cuenta === 'cambiar'
  const quien = p.headers.get('CF-Connecting-IP') ?? 'local'
  if (ruta[1] === 'contar') {
    // Contar nunca estorba: si algo no cuadra, se ignora y la página sigue igual.
    if (Number(p.headers.get('Content-Length') ?? 0) > 1000 || !origen || programa(p) || !(await e.permitir(quien, 'conteo'))) return responder(200, 'null')
    e.contar?.(sucesos((await p.text()).slice(0, 1000), (p as { cf?: { country?: unknown } }).cf?.country))
    return responder(200, 'null')
  }
  if (!(await e.permitir(quien, sensible ? 'cuenta' : 'general'))) return error(429, 'Hizo demasiados intentos. Espere un momento y vuelva a probar.', 'limite')

  const cuerpo = await leerCuerpo(p)
  if (cuerpo === null) return error(413, 'El envío pesa demasiado.', 'tamano')
  const ficha = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(p.headers.get('Authorization') ?? '')?.[1] ?? null

  try {
    // Lo común: el contenido pasa sin abrirse y la base lo valida.
    if (!cuenta) return responder(200, await e.consultar('llamar', [ficha, ruta[1]!, cuerpo]))

    let d: Record<string, unknown>
    try { d = JSON.parse(cuerpo || '{}') ?? {} } catch { return error(400, 'Los datos no son válidos.', 'dato_invalido') }
    switch (cuenta) {
      case 'crear': {
        const clave = texto(d.clave)
        if (!fuerte(clave)) return error(400, DEBIL, 'clave_debil')
        return acceso(await e.consultar('crear_cuenta', [texto(d.correo), await huellaDeClave(clave, e.pimienta), texto(d.codigo)]))
      }
      case 'entrar': return acceso(await e.consultar('entrar', [texto(d.correo), await huellaDeClave(texto(d.clave).slice(0, 200), e.pimienta)]))
      case 'factor': return responder(200, await e.consultar('iniciar_factor', [ficha, e.llave]))
      case 'confirmar': return acceso(await e.consultar('confirmar_factor', [ficha, e.llave, texto(d.codigo).replace(/\D/g, '')]))
      case 'cambiar': {
        const nueva = texto(d.nueva)
        if (!fuerte(nueva)) return error(400, DEBIL, 'clave_debil')
        return acceso(await e.consultar('cambiar_clave', [ficha, e.llave, await huellaDeClave(texto(d.actual).slice(0, 200), e.pimienta), await huellaDeClave(nueva, e.pimienta), texto(d.codigo).replace(/\D/g, '')]))
      }
      case 'unirse': return acceso(await e.consultar('unirse', [texto(d.codigo)]))
      case 'salir': return responder(200, await e.consultar('salir', [ficha]))
      default: return error(404, 'Esa acción no existe.', 'no_existe')
    }
  } catch (x) {
    return traducir(x)
  }
}

/** Un acceso negado llega sin error desde la base, para que el intento quede contado. */
function acceso(respuesta: string): Response {
  const r = JSON.parse(respuesta) as { ok: boolean; motivo?: string; pista?: string }
  if (r.ok) return responder(200, respuesta)
  return error(r.pista === 'limite' ? 429 : r.pista === 'credencial' ? 401 : 400, r.motivo ?? 'No se pudo completar.', r.pista ?? null)
}

/** Lo público es igual para todas las visitas: se recuerda un momento para no despertar la base. Con sesión iniciada se consulta siempre, para ver lo recién guardado. */
export function recordador(milisegundos: number) {
  const guardado = new Map<string, { hasta: number; cuerpo: string }>()
  return async (p: Request, e: () => Entorno): Promise<Response> => {
    const funcion = /^\/api\/(mapa_publico|casos_prensa|categorias|indicadores|valores_indicador|presion_agua|datos_mapa|historia|ambiente|estudios)$/.exec(new URL(p.url).pathname)?.[1]
    if (!funcion || p.method !== 'POST' || /^Bearer ./.test(p.headers.get('Authorization') ?? '') || Number(p.headers.get('Content-Length') ?? 0) > 100) return atender(p, e())
    const pedido = `${funcion} ${await p.clone().text()}`
    const ya = guardado.get(pedido)
    if (ya && ya.hasta > Date.now()) return responder(200, ya.cuerpo)
    const r = await atender(p, e())
    if (guardado.size >= 60) guardado.clear()
    if (r.ok) guardado.set(pedido, { hasta: Date.now() + milisegundos, cuerpo: await r.clone().text() })
    return r
  }
}
