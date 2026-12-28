import { createHash } from 'node:crypto'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { CABECERAS_PAGINA } from './servidor/cabeceras.ts'
import { PAIS, SITIO } from './src/sitio.ts'

/** Pone el nombre y el país en la página, y escribe las cabeceras de seguridad y el trabajador que permite usar la aplicación sin señal. */
function publicacion(): Plugin {
  return {
    name: 'observatorio-publicacion',
    transformIndexHtml: (pagina) => pagina.replaceAll('{SITIO}', SITIO.nombre).replaceAll('{PAIS}', PAIS.nombre),
    generateBundle(_o, paquete) {
      const archivos = ['/', '/icono.svg', '/manifiesto.webmanifest', '/geo/territorio.json', ...Object.keys(paquete).filter((n) => /\.(js|css|woff2)$/.test(n)).map((n) => `/${n}`)]
      const version = createHash('sha256').update(JSON.stringify(archivos)).update(String(Date.now())).digest('hex').slice(0, 12)
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: trabajador(version, archivos) })
      const lineas = Object.entries(CABECERAS_PAGINA).map(([k, v]) => `  ${k}: ${v}`)
      this.emitFile({ type: 'asset', fileName: '_headers', source: `/*\n${lineas.join('\n')}\n\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/teselas/*\n  Cache-Control: public, max-age=604800\n\n/geo/*\n  Cache-Control: public, max-age=3600\n\n/sw.js\n  Cache-Control: no-cache\n` })
    },
  }
}

const trabajador = (version: string, archivos: string[]) => `// Generado al compilar. Guarda solo los archivos de la aplicación, nunca respuestas de la base de datos.
const CAJA = 'app-${version}'
const ARCHIVOS = ${JSON.stringify(archivos)}
self.addEventListener('install', (e) => {
  // La base se consulta sin pasar por aquí: es más rápido, y lo que se envía al cerrar la página no se pierde.
  if (e.addRoutes) e.waitUntil(e.addRoutes({ condition: { urlPattern: new URL('/api/*', location.origin).href }, source: 'network' }).catch(() => undefined))
  e.waitUntil(caches.open(CAJA).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((n) => Promise.all(n.filter((x) => x !== CAJA).map((x) => caches.delete(x)))).then(() => self.clients.claim())))
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  if (e.request.mode === 'navigate') return e.respondWith(fetch(e.request).catch(() => caches.match('/')))
  if (ARCHIVOS.includes(url.pathname)) e.respondWith(caches.match(url.pathname).then((r) => r || fetch(e.request)))
})
`

export default defineConfig({
  plugins: [react(), tailwindcss(), publicacion()],
  server: { port: 5173, strictPort: true, proxy: { '/api': { target: 'http://127.0.0.1:5174', configure: (x) => x.on('proxyReq', (r) => r.removeHeader('origin')) } } },
  build: { sourcemap: false, assetsInlineLimit: 0 },
})
