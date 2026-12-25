import { execFileSync } from 'node:child_process'
import { createHmac, randomBytes } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import pg from 'pg'

const estado = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
export const URL_API: string = estado.API_URL
export const CLAVE_PUBLICA: string = estado.PUBLISHABLE_KEY
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(URL_API)) throw new Error('Estas pruebas solo corren contra la base local.')

export const sql = new pg.Pool({ connectionString: estado.DB_URL, max: 4 })
export type Cliente = SupabaseClient<any, 'api', 'api'>

export const cliente = (): Cliente =>
  createClient(URL_API, CLAVE_PUBLICA, { db: { schema: 'api' }, auth: { persistSession: false, autoRefreshToken: false, storageKey: randomBytes(6).toString('hex') } })

export function totp(secreto: string, momento = Date.now()): string {
  const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bits = [...secreto.replace(/=+$/, '')].map((c) => letras.indexOf(c).toString(2).padStart(5, '0')).join('')
  const llave = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)))
  const paso = Buffer.alloc(8)
  paso.writeBigUInt64BE(BigInt(Math.floor(momento / 30_000)))
  const h = createHmac('sha1', llave).update(paso).digest()
  const i = h[19]! & 15
  return String((h.readUInt32BE(i) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

export async function rpc<T = any>(c: Cliente, f: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await c.rpc(f, args)
  if (error) throw Object.assign(new Error(error.message), { hint: error.hint, code: error.code })
  return data as T
}

/** Devuelve el error de la llamada, o null si se permitió. */
export async function fallo(c: Cliente, f: string, args: Record<string, unknown> = {}) {
  const { error, status } = await c.rpc(f, args)
  return error ? { status, hint: error.hint, message: error.message, code: error.code } : null
}

/** Cuenta de personal con correo. Con `factor` queda confirmada con segundo factor. */
export async function cuenta(factor = true): Promise<Cliente> {
  const c = cliente()
  const azar = () => `a1${randomBytes(12).toString('hex')}`
  const { error } = await c.auth.signUp({ email: `${azar()}@ejemplo.org`, password: azar() })
  if (error) throw error
  if (factor) await activarFactor(c)
  return c
}

export async function activarFactor(c: Cliente) {
  const alta = await c.auth.mfa.enroll({ factorType: 'totp' })
  if (alta.error) throw alta.error
  const v = await c.auth.mfa.challengeAndVerify({ factorId: alta.data.id, code: totp(alta.data.totp.secret) })
  if (v.error) throw v.error
}

export const idDe = async (c: Cliente) => (await c.auth.getUser()).data.user!.id

export async function superadministrador(): Promise<Cliente> {
  const c = await cuenta()
  await sql.query('insert into privado.superadministradores (usuario) values ($1)', [await idDe(c)])
  return c
}

export async function recolector(codigo: string): Promise<Cliente> {
  const c = cliente()
  const { error } = await c.auth.signInAnonymously()
  if (error) throw error
  const r = await rpc(c, 'canjear_invitacion', { p_codigo: codigo })
  if (!r.ok) throw new Error(r.motivo)
  return c
}

export async function personal(codigo: string, nombre: string, factor = true): Promise<Cliente> {
  const c = await cuenta(factor)
  const r = await rpc(c, 'canjear_invitacion', { p_codigo: codigo, p_nombre: nombre })
  if (!r.ok) throw new Error(r.motivo)
  return c
}

export type Organizacion = { id: string; levantamiento: string; admin: Cliente; moderador: Cliente; recolector: Cliente }

export async function organizacion(plataforma: Cliente): Promise<Organizacion> {
  const id: string = await rpc(plataforma, 'crear_organizacion', { p_nombre: `Organización ${randomBytes(4).toString('hex')}`, p_tipo: 'ong', p_correo: 'contacto@ejemplo.org' })
  const admin = await personal(await rpc(plataforma, 'crear_invitacion', { p_organizacion: id, p_rol: 'administrador', p_etiqueta: 'Dirección' }), 'Persona Administradora')
  const moderador = await personal(await rpc(admin, 'crear_invitacion', { p_organizacion: id, p_rol: 'moderador', p_etiqueta: 'Moderación' }), 'Persona Moderadora')
  const levantamiento: string = await rpc(admin, 'guardar_levantamiento', {
    p_organizacion: id,
    p: { nombre: 'Diagnóstico de prueba', categorias: ['agua', 'caminos', 'tierra', 'ambiental', 'convivencia'],
      preguntas: [{ id: 'dias', texto: '¿Cuántos días sin servicio?', tipo: 'numero', obligatoria: false }] },
  })
  const rec = await recolector(await rpc(admin, 'crear_invitacion', { p_organizacion: id, p_rol: 'recolector', p_etiqueta: 'Recolector 1' }))
  return { id, levantamiento, admin, moderador, recolector: rec }
}

const LETRAS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
export const folio = () => [...randomBytes(26)].map((b) => LETRAS[b % 32]).join('')

export const reporte = (o: { levantamiento: string }, cambios: Record<string, unknown> = {}) => ({
  folio: folio(), levantamiento: o.levantamiento, categoria: 'agua', territorio: 'SV-SV-NORTE-APASTEPEQUE', desde: 'mas_1_anio', hogares: '11_a_50',
  gestion_previa: 'si', descripcion: 'El pozo comunitario está seco desde hace varios meses.', respuestas: {}, aviso: '2026-12', ...cambios,
})

export async function idReporte(f: string): Promise<string> {
  const r = await sql.query('select id from privado.reportes where huella_folio = privado.huella($1)', [f])
  return r.rows[0]?.id
}
