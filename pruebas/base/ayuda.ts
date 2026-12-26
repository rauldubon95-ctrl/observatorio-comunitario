import { createHmac, randomBytes } from 'node:crypto'
import pg from 'pg'
import { atender, type Entorno } from '../../servidor/nucleo.ts'
import { esLocal, LOCAL } from '../../scripts/base.mjs'

// Se prueba el backend de verdad contra una base de verdad. Solo se sustituye el límite por dirección IP, que es de Cloudflare.
const url = process.env.URL_BASE || LOCAL
if (!esLocal(url)) throw new Error('Estas pruebas solo corren contra la base local.')
export const sql = new pg.Pool({ connectionString: url, max: 4, options: '-c timezone=America/El_Salvador' })
const u = new URL(url)
u.username = 'puerta'
/** La misma credencial que usa el servidor publicado. Entra con una zona horaria ajena a propósito: Neon también impone la suya. */
export const puerta = new pg.Pool({ connectionString: u.href, max: 4, options: '-c timezone=Pacific/Kiritimati' })
export const cerrar = () => Promise.all([sql.end(), puerta.end()])

export const entorno: Entorno = {
  consultar: async (f, v) => (await puerta.query({ text: `select puerta.${f}(${v.map((_, i) => `$${i + 1}::text`).join(', ')})`, values: v, rowMode: 'array' })).rows[0]![0],
  permitir: async () => true, pimienta: randomBytes(32).toString('hex'), llave: randomBytes(32).toString('hex'),
}
export type Cliente = { ficha: string | null }
export const cliente = (ficha: string | null = null): Cliente => ({ ficha })

export async function pedir(c: Cliente, accion: string, datos: unknown = {}, cambios: RequestInit = {}, e = entorno) {
  const r = await atender(new Request(`https://observatorio.prueba/api/${accion}`, {
    method: 'POST', body: JSON.stringify(datos), headers: { 'Content-Type': 'application/json', ...(c.ficha ? { Authorization: `Bearer ${c.ficha}` } : {}) }, ...cambios,
  }), e)
  return { status: r.status, cuerpo: await r.json() as any, cabeceras: r.headers }
}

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

/** Llama y, si se niega, lanza el mensaje que vería la persona. */
export async function rpc<T = any>(c: Cliente, f: string, args: Record<string, unknown> = {}): Promise<T> {
  const { status, cuerpo } = await pedir(c, f, args)
  if (status !== 200) throw Object.assign(new Error(cuerpo.mensaje), { hint: cuerpo.pista, status })
  return cuerpo as T
}

/** Devuelve el error de la llamada, o null si se permitió. */
export async function fallo(c: Cliente, f: string, args: Record<string, unknown> = {}) {
  const { status, cuerpo } = await pedir(c, f, args)
  return status === 200 ? null : { status, hint: cuerpo.pista as string | null, message: cuerpo.mensaje as string }
}

export const correoNuevo = () => `a${randomBytes(8).toString('hex')}@ejemplo.org`
export const claveNueva = () => `a1${randomBytes(12).toString('hex')}`
export async function acceder(accion: 'crear' | 'entrar' | 'unirse' | 'confirmar' | 'cambiar', datos: Record<string, unknown>, c = cliente()): Promise<Cliente> {
  c.ficha = (await rpc<{ ficha: string }>(c, `cuenta/${accion}`, datos)).ficha
  return c
}
export const codigoDeAcceso = async (correo: string, quitar = false): Promise<string> =>
  (await sql.query('select privado.codigo_de_acceso($1, $2) c', [correo, quitar])).rows[0].c

/** Cuenta de personal sin organización. Con `factor` queda confirmada con segundo factor. */
export async function cuenta(factor = true, correo = correoNuevo(), clave = claveNueva()): Promise<Cliente> {
  await sql.query('insert into cuentas.usuarios (correo) values ($1)', [correo])
  const c = await acceder('crear', { correo, clave, codigo: await codigoDeAcceso(correo) })
  if (factor) await activarFactor(c)
  return c
}

export async function activarFactor(c: Cliente): Promise<string> {
  const { secreto } = await rpc(c, 'cuenta/factor')
  await acceder('confirmar', { codigo: totp(secreto) }, c)
  return secreto
}

export const idDe = async (c: Cliente): Promise<string> => (await sql.query('select usuario from cuentas.sesiones where huella = cuentas.huella_ficha($1)', [c.ficha])).rows[0].usuario

export async function superadministrador(): Promise<Cliente> {
  const c = await cuenta()
  await sql.query('insert into privado.superadministradores (usuario) values ($1)', [await idDe(c)])
  return c
}

export const recolector = (codigo: string) => acceder('unirse', { codigo })

/** Cuenta anónima que no pertenece a ninguna organización: la aplicación no las crea, pero se prueba que no puedan nada. */
export async function anonimo(): Promise<Cliente> {
  const id = (await sql.query('insert into cuentas.usuarios default values returning id')).rows[0].id
  return cliente((await sql.query('select cuentas.abrir_sesion($1, false) f', [id])).rows[0].f)
}

export async function personal(codigo: string, nombre: string, factor = true): Promise<Cliente> {
  const c = await acceder('crear', { correo: correoNuevo(), clave: claveNueva(), codigo })
  const r = await rpc(c, 'canjear_invitacion', { p_codigo: codigo, p_nombre: nombre })
  if (!r.ok) throw new Error(r.motivo)
  if (factor) await activarFactor(c)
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
