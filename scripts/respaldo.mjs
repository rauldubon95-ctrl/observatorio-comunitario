// Respaldo cifrado de la base. El plan gratuito de Supabase no incluye respaldos: hágalo cada semana.
//   crear:      URL_BASE=... CLAVE_RESPALDO=... node scripts/respaldo.mjs crear
//   restaurar:  URL_BASE=... CLAVE_RESPALDO=... node scripts/respaldo.mjs restaurar respaldos/archivo.obs
// No incluye cuentas de quienes recolectan ni invitaciones: esas personas reciben una invitación nueva.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
import pg from 'pg'

// En orden de dependencia.
const CUENTAS = {
  'auth.users': 'not is_anonymous',
  'auth.identities': 'user_id in (select id from auth.users where not is_anonymous)',
  'auth.mfa_factors': "status = 'verified' and user_id in (select id from auth.users where not is_anonymous)",
}
const TABLAS = {
  'privado.organizaciones': 'true', 'privado.superadministradores': 'true', 'privado.personal': 'true', 'privado.membresias': "rol <> 'recolector'",
  'privado.levantamientos': 'true', 'privado.reportes': 'true', 'privado.revisiones': 'true', 'privado.publicaciones': 'true', 'privado.gestiones': 'true',
  'privado.solicitudes': 'true', 'privado.bitacora': 'true',
}
const llave = (clave, sal) => scryptSync(clave, sal, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 2 ** 28 })
const conectar = async (url) => {
  const local = /@(127\.0\.0\.1|localhost)[:/]/.test(url)
  const db = new pg.Client({ connectionString: url, ssl: local ? false : { rejectUnauthorized: true, ca: process.env.CERTIFICADO ? readFileSync(process.env.CERTIFICADO, 'utf8') : undefined } })
  await db.connect()
  return db
}

export async function crear(url, clave) {
  if ((clave ?? '').length < 16) throw new Error('CLAVE_RESPALDO debe tener al menos 16 caracteres. Guárdela en un gestor de contraseñas.')
  const db = await conectar(url)
  try {
    await db.query('begin isolation level repeatable read read only')
    const datos = {}
    for (const [t, filtro] of Object.entries({ ...CUENTAS, ...TABLAS })) datos[t] = (await db.query(`select coalesce(jsonb_agg(to_jsonb(t)), '[]') d from ${t} t where ${filtro}`)).rows[0].d
    await db.query('commit')
    const sal = randomBytes(16), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', llave(clave, sal), iv)
    const cuerpo = Buffer.concat([c.update(gzipSync(JSON.stringify({ version: 1, fecha: new Date().toISOString(), datos }))), c.final()])
    return { archivo: Buffer.concat([Buffer.from('OBS1'), sal, iv, c.getAuthTag(), cuerpo]), filas: Object.fromEntries(Object.entries(datos).map(([t, d]) => [t, d.length])) }
  } finally { await db.end() }
}

export function abrir(archivo, clave) {
  if (archivo.subarray(0, 4).toString() !== 'OBS1') throw new Error('Este archivo no es un respaldo del Observatorio.')
  const d = createDecipheriv('aes-256-gcm', llave(clave, archivo.subarray(4, 20)), archivo.subarray(20, 32))
  d.setAuthTag(archivo.subarray(32, 48))
  try { return JSON.parse(gunzipSync(Buffer.concat([d.update(archivo.subarray(48)), d.final()]))) } catch { throw new Error('La clave no es correcta o el archivo está dañado.') }
}

export async function restaurar(url, clave, archivo) {
  const { datos } = abrir(archivo, clave)
  const db = await conectar(url)
  try {
    if ((await db.query('select count(*)::int n from privado.organizaciones')).rows[0].n) throw new Error('La base de destino ya tiene datos. Restaure solo sobre una base vacía.')
    await db.query('begin')
    for (const [t, filas] of Object.entries(datos)) {
      if (!(t in CUENTAS) && !(t in TABLAS)) throw new Error(`Tabla inesperada: ${t}`)
      // Las columnas calculadas por la base no se pueden escribir.
      const { rows } = await db.query(`select column_name c from information_schema.columns where table_schema || '.' || table_name = $1 and is_generated = 'NEVER'`, [t])
      const columnas = rows.map((r) => `"${r.c}"`).join(', ')
      await db.query(`insert into ${t} (${columnas}) overriding system value select ${columnas} from jsonb_populate_recordset(null::${t}, $1)`, [JSON.stringify(filas)])
    }
    for (const t of ['revisiones', 'gestiones', 'bitacora']) await db.query(`select setval(pg_get_serial_sequence('privado.${t}', 'id'), coalesce(max(id), 0) + 1, false) from privado.${t}`)
    await db.query('commit')
    return Object.fromEntries(Object.entries(datos).map(([t, d]) => [t, d.length]))
  } catch (e) { await db.query('rollback'); throw e } finally { await db.end() }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { URL_BASE, CLAVE_RESPALDO } = process.env
  const [accion, ruta] = process.argv.slice(2)
  if (!URL_BASE || !CLAVE_RESPALDO || !['crear', 'restaurar'].includes(accion)) { console.error('Uso: URL_BASE=... CLAVE_RESPALDO=... node scripts/respaldo.mjs crear | restaurar <archivo>'); process.exit(1) }
  if (accion === 'crear') {
    const { archivo, filas } = await crear(URL_BASE, CLAVE_RESPALDO)
    mkdirSync('respaldos', { recursive: true })
    const nombre = `respaldos/${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.obs`
    writeFileSync(nombre, archivo, { mode: 0o600 })
    console.log(`Respaldo listo: ${nombre}`, filas)
  } else console.log('Restaurado:', await restaurar(URL_BASE, CLAVE_RESPALDO, readFileSync(ruta)))
}
