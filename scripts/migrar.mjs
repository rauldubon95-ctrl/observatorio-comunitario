// Aplica en orden los archivos de base/migraciones que falten, cada uno completo o nada.
//   node scripts/migrar.mjs              base local
//   node scripts/migrar.mjs --desde-cero borra la base local y la crea de nuevo
//   URL_BASE=... node scripts/migrar.mjs base publicada
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { conectar, esLocal, LOCAL } from './base.mjs'

const url = process.env.URL_BASE || LOCAL
if (process.argv.includes('--desde-cero')) {
  if (!esLocal(url)) throw new Error('Solo se puede empezar de cero en la base local.')
  const u = new URL(url), nombre = u.pathname.slice(1)
  if (!/^[a-z_]{3,40}$/.test(nombre)) throw new Error('Nombre de base inesperado.')
  u.pathname = '/postgres'
  const db = await conectar(u.href)
  await db.query(`drop database if exists ${nombre} with (force)`)
  await db.query(`create database ${nombre}`)
  await db.end()
}

const db = await conectar(url)
db.on('notice', () => {})
try {
  await db.query('create table if not exists public.migraciones (nombre text primary key, huella text not null, fecha timestamptz not null default now())')
  const hechas = new Map((await db.query('select nombre, huella from public.migraciones')).rows.map((r) => [r.nombre, r.huella]))
  for (const nombre of readdirSync('base/migraciones').filter((n) => n.endsWith('.sql')).sort()) {
    const sql = readFileSync(`base/migraciones/${nombre}`, 'utf8')
    const huella = createHash('sha256').update(sql).digest('hex')
    if (hechas.has(nombre)) {
      if (hechas.get(nombre) !== huella) throw new Error(`${nombre} cambió después de aplicarse. Agregue una migración nueva o, en la base local, use --desde-cero.`)
      continue
    }
    await db.query('begin')
    try {
      await db.query(sql)
      await db.query('insert into public.migraciones (nombre, huella) values ($1, $2)', [nombre, huella])
      await db.query('commit')
    } catch (e) { await db.query('rollback'); throw new Error(`${nombre}: ${e.message}`, { cause: e }) }
    console.log(`Aplicada: ${nombre}`)
  }
  // En local el servidor entra sin contraseña; en la base publicada, el acceso se activa a mano.
  if (esLocal(url)) await db.query('alter role puerta login')
  console.log('La base está al día.')
} finally { await db.end() }
