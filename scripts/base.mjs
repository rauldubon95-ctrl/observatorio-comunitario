// Dónde está la base y cómo se conecta. Sin URL_BASE se usa la de esta computadora.
import pg from 'pg'

export const LOCAL = 'postgres://postgres@127.0.0.1:5433/observatorio'
export const esLocal = (url) => ['127.0.0.1', 'localhost'].includes(new URL(url).hostname)

export async function conectar(url = process.env.URL_BASE || LOCAL) {
  const db = new pg.Client({ connectionString: url, ssl: esLocal(url) ? false : { rejectUnauthorized: true } })
  await db.connect()
  return db
}
