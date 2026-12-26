// Hace de Neon en esta computadora: recibe consultas por HTTP, como el servicio real, y las pasa a la base local.
// Entra con el rol «puerta», igual que el servidor publicado.
import { createServer } from 'node:http'
import pg from 'pg'
import { esLocal, LOCAL } from './base.mjs'

// Las mismas que alcanza el servidor. El puente no ejecuta ninguna otra consulta.
const FUNCIONES = ['llamar', 'crear_cuenta', 'entrar', 'iniciar_factor', 'confirmar_factor', 'unirse', 'salir', 'latido', 'contar', 'cambiar_clave']

export function abrirPuente(puerto, url = LOCAL) {
  if (!esLocal(url)) throw new Error('El puente solo funciona con la base local.')
  const u = new URL(url)
  u.username = 'puerta'
  const base = new pg.Pool({ connectionString: u.href, max: 8 })
  const tal_cual = { getTypeParser: () => (v) => v }
  const servidor = createServer((p, r) => {
    const partes = []
    p.on('data', (x) => partes.push(x)).on('end', async () => {
      const responder = (estado, cuerpo) => { r.writeHead(estado, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(cuerpo)) }
      try {
        const { query, params } = JSON.parse(Buffer.concat(partes).toString())
        const pedida = /^select puerta\.([a-z_]+)\([$\d:, a-z]*\)$/.exec(query)?.[1]
        const funcion = FUNCIONES.find((f) => f === pedida)
        if (!funcion) return responder(400, { message: 'El puente solo ejecuta funciones de «puerta».' })
        const texto = `select puerta.${funcion}(${params.map((_, i) => `$${i + 1}::text`).join(', ')})`
        const q = await base.query({ text: texto, values: params, rowMode: 'array', types: tal_cual })
        responder(200, { command: q.command, rowCount: q.rowCount, rows: q.rows, rowAsArray: true, fields: q.fields.map((f) => ({ name: f.name, dataTypeID: f.dataTypeID })) })
      } catch (e) { responder(400, { message: e.message, code: e.code, hint: e.hint, severity: e.severity }) }
    })
  })
  return new Promise((listo) => servidor.listen(puerto, '127.0.0.1', () => listo({ cerrar: async () => { servidor.close(); await base.end() } })))
}
