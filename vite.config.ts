import { createHash } from 'node:crypto'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

function cabeceras(api: string): Record<string, string> {
  return {
    'Content-Security-Policy': [
      "default-src 'none'", "script-src 'self'", "style-src 'self'", "font-src 'self'", "img-src 'self' data: blob:", `connect-src 'self' ${api}`,
      "manifest-src 'self'", "worker-src 'self'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
    ].join('; '),
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'geolocation=(self), camera=(), microphone=(), payment=(), usb=(), interest-cohort=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  }
}

/** Escribe las cabeceras de seguridad y el trabajador que permite usar la aplicación sin señal. */
function publicacion(api: string): Plugin {
  return {
    name: 'observatorio-publicacion',
    configurePreviewServer(servidor) {
      servidor.middlewares.use((_p, r, sigue) => {
        for (const [k, v] of Object.entries(cabeceras(api))) if (k !== 'Strict-Transport-Security') r.setHeader(k, v)
        sigue()
      })
    },
    generateBundle(_o, paquete) {
      const archivos = ['/', '/icono.svg', '/manifiesto.webmanifest', '/geo/sv.json', ...Object.keys(paquete).filter((n) => /\.(js|css|woff2)$/.test(n)).map((n) => `/${n}`)]
      const version = createHash('sha256').update(JSON.stringify(archivos)).update(String(Date.now())).digest('hex').slice(0, 12)
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: trabajador(version, archivos) })
      const lineas = Object.entries(cabeceras(api)).map(([k, v]) => `  ${k}: ${v}`)
      this.emitFile({ type: 'asset', fileName: '_headers', source: `/*\n${lineas.join('\n')}\n\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/sw.js\n  Cache-Control: no-cache\n` })
      this.emitFile({ type: 'asset', fileName: '_redirects', source: '/* /index.html 200\n' })
    },
  }
}

const trabajador = (version: string, archivos: string[]) => `// Generado al compilar. Guarda solo los archivos de la aplicación, nunca respuestas de la base de datos.
const CAJA = 'app-${version}'
const ARCHIVOS = ${JSON.stringify(archivos)}
self.addEventListener('install', (e) => e.waitUntil(caches.open(CAJA).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())))
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((n) => Promise.all(n.filter((x) => x !== CAJA).map((x) => caches.delete(x)))).then(() => self.clients.claim())))
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  if (e.request.mode === 'navigate') return e.respondWith(fetch(e.request).catch(() => caches.match('/')))
  if (ARCHIVOS.includes(url.pathname)) e.respondWith(caches.match(url.pathname).then((r) => r || fetch(e.request)))
})
`

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const api = env.VITE_SUPABASE_URL ?? ''
  if (mode === 'production' && !/^https?:\/\/[^\s/]+$/.test(api)) throw new Error('Falta VITE_SUPABASE_URL. Copie .env.example a .env.local y complete los valores.')
  if (/sb_secret_|service_role/.test(env.VITE_SUPABASE_CLAVE_PUBLICA ?? '')) throw new Error('VITE_SUPABASE_CLAVE_PUBLICA contiene una clave SECRETA. Use la clave pública (sb_publishable_...).')
  return { plugins: [react(), tailwindcss(), publicacion(api)], server: { port: 5173, strictPort: true }, build: { sourcemap: false, assetsInlineLimit: 0 } }
})
