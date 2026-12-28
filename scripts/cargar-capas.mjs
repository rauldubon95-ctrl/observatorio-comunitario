// Carga los datos públicos de datos/capas. Si un valor ya existe, lo reemplaza: así se actualiza una capa.
//   npm run capas                 base local
//   URL_BASE=... npm run capas    base publicada
// Cada archivo tiene una fila por territorio, de cualquier nivel, y una columna por indicador. Una celda vacía significa «sin dato».
// datos/capas/periodos.json dice de qué año es cada indicador.
// datos/cuerpos-agua.csv relaciona cada lago o embalse con los distritos de su orilla.
import { readdirSync, readFileSync } from 'node:fs'
import { conectar } from './base.mjs'

const { general: DEL_CENSO, indicadores: PERIODO } = JSON.parse(readFileSync('datos/capas/periodos.json', 'utf8'))

const db = await conectar()
try {
  await db.query('begin')
  for (const archivo of readdirSync('datos/capas').filter((n) => n.endsWith('.csv')).sort()) {
    const [cabeza, ...filas] = readFileSync(`datos/capas/${archivo}`, 'utf8').trim().split('\n').map((f) => f.split(','))
    for (const [i, indicador] of cabeza.entries()) {
      if (!i) continue
      const datos = filas.filter((f) => f[i] !== '').map((f) => [f[0], f[i]])
      await db.query(`insert into privado.valores (indicador, territorio, periodo, valor) select $1, t, $2, v from unnest($3::text[], $4::numeric[]) x(t, v)
        on conflict (indicador, territorio, periodo) do update set valor = excluded.valor`, [indicador, PERIODO[indicador] ?? DEL_CENSO, datos.map((d) => d[0]), datos.map((d) => d[1])])
      console.log(`${archivo}: ${indicador}, ${datos.length} territorios`)
    }
  }
  const orillas = readFileSync('datos/cuerpos-agua.csv', 'utf8').trim().split('\n').slice(1).map((f) => f.split(','))
  const columna = (i) => orillas.map((f) => f[i])
  await db.query('delete from privado.cuerpos_agua')
  await db.query('insert into privado.cuerpos_agua (nombre, tipo, km2) select distinct * from unnest($1::text[], $2::text[], $3::numeric[])', [columna(0), columna(1), columna(2)])
  await db.query('insert into privado.orillas (cuerpo, territorio) select * from unnest($1::text[], $2::text[])', [columna(0), columna(3)])
  console.log(`cuerpos-agua.csv: ${orillas.length} orillas`)
  await db.query('commit')
} catch (e) { await db.query('rollback'); throw e } finally { await db.end() }
