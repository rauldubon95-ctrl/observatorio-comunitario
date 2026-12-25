// Conecta la aplicación con la base local (npm run base) y escribe .env.local
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
const e = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
writeFileSync('.env.local', `VITE_SUPABASE_URL=${e.API_URL}\nVITE_SUPABASE_CLAVE_PUBLICA=${e.PUBLISHABLE_KEY}\n`)
console.log('Listo: .env.local apunta a la base local.')
