// Carga los datos públicos de datos/capas. Si un valor ya existe, lo reemplaza: así se actualiza una capa.
//   npm run capas                 base local
//   URL_BASE=... npm run capas    base publicada
// Cada archivo tiene una fila por territorio, de cualquier nivel, y una columna por indicador. Una celda vacía significa «sin dato».
// datos/cuerpos-agua.csv relaciona cada lago o embalse con los distritos de su orilla.
import { readdirSync, readFileSync } from 'node:fs'
import { conectar } from './base.mjs'

const PERIODO = { rutas_bus: 2026, via_pavimentada: 2026, productores_maiz: 2025, maiz_mz: 2025, maiz_qq: 2025, frijol_mz: 2025, frijol_qq: 2025, cafe_mz: 2024, cana_mz: 2025,
  matricula: 2024, escuelas: 2024, docentes: 2024, unidades_salud: 2020, sistemas_agua: 2026, viviendas_sistema: 2026, sistemas_sin_cloro: 2026, emergencias_lluvia: 2025, incendios: 2025,
  riesgo: 2021, deslizamiento: 2021, inundacion: 2021, sequia: 2021, protegida_km2: 2026, pobreza: 2025, pobreza_extrema: 2025, ingreso_hogar: 2025, desempleo: 2025, remesas_musd: 2025,
  rutas_autobus: 2026, rutas_microbus: 2026, viales_fallecidos: 2025, flota_local: 2019, flota: 2020, flota_autobuses: 2020, flota_microbuses: 2020, vehiculos: 2020,
  arboles_ha: 2021, construido_ha: 2021, arboles2000_ha: 2000, perdida_ha: 2025, ramsar_km2: 2026 }
const DEL_CENSO = 2024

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
