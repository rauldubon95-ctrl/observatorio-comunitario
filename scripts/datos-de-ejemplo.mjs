// Llena la base LOCAL con publicaciones inventadas, para ver el mapa con contenido.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import pg from 'pg'

const e = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
if (!/@(127\.0\.0\.1|localhost):/.test(e.DB_URL)) throw new Error('Solo se permite en la base local.')
const db = new pg.Client({ connectionString: e.DB_URL })
await db.connect()
const TEMAS = {
  agua: 'EJEMPLO. El sistema de agua funciona pocas horas a la semana y las familias almacenan en barriles.',
  caminos: 'EJEMPLO. La calle principal queda intransitable en invierno y los buses no entran.',
  energia: 'EJEMPLO. Tramo sin alumbrado entre la escuela y la parada de buses.',
  desechos: 'EJEMPLO. No pasa el camión recolector y se formó un botadero junto a la quebrada.',
  riesgos: 'EJEMPLO. El talud cede con las lluvias y hay viviendas cerca del borde.',
  educacion: 'EJEMPLO. Dos aulas tienen el techo dañado y se dan clases en el corredor.',
}
const territorios = JSON.parse(readFileSync('src/datos/territorio-sv.json', 'utf8')).filter((t) => t[2] === 3).map((t) => t[0])
const azar = (l) => l[Math.floor(Math.random() * l.length)]
const focos = ['SV-SV', 'SV-SO', 'SV-SA', 'SV-CU', 'SV-US'].map((d) => territorios.filter((t) => t.startsWith(`${d}-`)))
await db.query('begin')
await db.query(`delete from privado.organizaciones where nombre = 'Organización de ejemplo'`)
const o = (await db.query(`insert into privado.organizaciones (nombre, tipo, correo) values ('Organización de ejemplo', 'ong', 'ejemplo@ejemplo.org') returning id`)).rows[0].id
const l = (await db.query(`insert into privado.levantamientos (organizacion, nombre, categorias) values ($1, 'Levantamiento de ejemplo', $2) returning id`, [o, Object.keys(TEMAS)])).rows[0].id
for (let i = 0; i < 90; i++) {
  const c = azar(Object.keys(TEMAS)), t = Math.random() < 0.75 ? azar(azar(focos).slice(0, 7)) : azar(territorios)
  const h = azar(['1_a_10', '11_a_50', '51_a_200', 'mas_200'])
  const r = (await db.query(`insert into privado.reportes (organizacion, levantamiento, categoria, territorio, desde, hogares, gestion_previa, descripcion, estado, huella_folio, aviso, recibido, cerrado)
    values ($1, $2, $3, $4, 'mas_1_anio', $5, 'si', $6, 'publicado', sha256(gen_random_uuid()::text::bytea), '2026-12', current_date - ($7::int), current_date) returning id, recibido`, [o, l, c, t, h, TEMAS[c], Math.floor(Math.random() * 150)])).rows[0]
  const p = (await db.query(`insert into privado.publicaciones (codigo, reporte, categoria, territorio, periodo, hogares, resumen) values ('OBS-' || privado.codigo_aleatorio(8), $1, $2, $3, date_trunc('month', $4::timestamp)::date, $5, $6) returning codigo`, [r.id, c, t, r.recibido, h, TEMAS[c]])).rows[0].codigo
  if (Math.random() < 0.4) await db.query(`insert into privado.gestiones (publicacion, institucion, fecha, resultado) values ($1, 'Institución de ejemplo', current_date - 5, $2)`, [p, azar(['enviada', 'respondida', 'en_solucion', 'resuelta'])])
}
await db.query('commit')
await db.end()
console.log('Listo: 90 publicaciones inventadas en la base local.')
