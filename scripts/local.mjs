// Enciende todo en esta computadora: el puente a la base y el mismo servidor que se publica en Cloudflare.
//   node scripts/local.mjs servir       la aplicación compilada, en http://localhost:5173
//   node scripts/local.mjs desarrollar  con recarga automática al editar
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { abrirPuente } from './puente-neon.mjs'

const desarrollar = process.argv[2] === 'desarrollar'
const PUENTE = 5434, SERVIDOR = desarrollar ? 5174 : 5173
const u = new URL('postgres://localhost/observatorio')
u.username = 'puerta'; u.password = 'local'
try {
  writeFileSync('.dev.vars', `URL_BASE="${u.href}"\nPIMIENTA="${randomBytes(32).toString('hex')}"\nLLAVE="${randomBytes(32).toString('hex')}"\n`, { mode: 0o600, flag: 'wx' })
} catch (e) { if (e.code !== 'EEXIST') throw e } // Los secretos locales se crean una sola vez.
if (desarrollar) mkdirSync('dist', { recursive: true })
await abrirPuente(PUENTE, process.env.URL_BASE)
const hijos = [['node_modules/wrangler/bin/wrangler.js', ['dev', '--port', String(SERVIDOR), '--var', `PUENTE_LOCAL:http://127.0.0.1:${PUENTE}/sql`, '--show-interactive-dev-session=false', '--log-level=error']], ...(desarrollar ? [['node_modules/vite/bin/vite.js', []]] : [])]
  .map(([orden, args]) => spawn(process.execPath, [orden, ...args], { stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } }))
const cerrar = () => { hijos.forEach((h) => h.kill()); process.exit() }
hijos.forEach((h) => h.on('exit', cerrar))
process.on('SIGINT', cerrar).on('SIGTERM', cerrar)
