// Entrada en Cloudflare Workers: conecta el backend con Neon y con los límites de Cloudflare.
import { neon, neonConfig } from '@neondatabase/serverless'
import { recordador, type Entorno, type Puerta } from './nucleo.ts'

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
    permitir: async (quien, tipo) => (await (tipo === 'cuenta' ? env.LIMITE_CUENTA : env.LIMITE_GENERAL).limit({ key: quien })).success,
  }
}

const DOS_MINUTOS = 120_000
let atender: ReturnType<typeof recordador> | undefined

export default {
  async fetch(p, env): Promise<Response> {
    atender ??= recordador(puente(env) ? 0 : DOS_MINUTOS)
    return atender(p, () => entorno(env))
  },
  async scheduled(_c, env): Promise<void> {
    await entorno(env).consultar('latido', [])
  },
} satisfies ExportedHandler<Env>
