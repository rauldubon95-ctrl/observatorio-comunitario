// Corre al final: vacía la base para comprobar que el respaldo la reconstruye.
import { randomBytes } from 'node:crypto'
import { afterAll, expect, it } from 'vitest'
import { abrir, crear, restaurar, TABLAS } from '../../scripts/respaldo.mjs'
import { cerrar, cuenta, fallo, idDe, idReporte, organizacion, reporte, rpc, sql, superadministrador } from './ayuda.ts'

afterAll(cerrar)
const url = (sql.options as { connectionString: string }).connectionString
const CLAVE = randomBytes(16).toString('hex')

it('ninguna tabla se queda fuera del respaldo sin que se haya decidido', async () => {
  const { rows } = await sql.query(`select 'privado.' || table_name t from information_schema.tables where table_schema = 'privado' and table_type = 'BASE TABLE' order by 1`)
  expect(rows.map((x) => x.t).filter((t) => !(t in TABLAS))).toEqual([
    // De quien recolecta no se guarda nada, y lo demás se vuelve a crear con las migraciones y con «npm run capas».
    'privado.asignaciones', 'privado.categorias', 'privado.cuerpos_agua', 'privado.formulas', 'privado.fuentes', 'privado.indicadores', 'privado.invitaciones', 'privado.mantenimientos', 'privado.orillas', 'privado.territorios', 'privado.uso', 'privado.valores'])
})
it('el respaldo cifrado reconstruye la base sin cuentas de recolectores', async () => {
  const plataforma = await superadministrador()
  const o = await organizacion(plataforma)
  const r = reporte(o)
  await rpc(o.recolector, 'enviar_reporte', { p: r })
  await rpc(o.moderador, 'aprobar_reporte', { p_id: await idReporte(r.folio), p_resumen: 'Resumen público para el respaldo.', p_territorio: 'SV-SV' })
  await sql.query(`insert into privado.casos_prensa (categoria, territorio, resumen, medio, titulo, enlace, publicado, consultado)
    values ('agua', 'SV-SV', 'Caso inventado para el respaldo.', 'Diario de prueba', 'Título inventado', 'https://diario.prueba/respaldo', '2026-11-02', '2026-11-03')`)
  // Lo que solo vive en la base también tiene que volver.
  await rpc(plataforma, 'guardar_ambiental', { p: { nombre: 'Río inventado', tipo: 'agua', estado: 'abierto', territorio: 'SV-SV', resumen: 'Resumen inventado para el respaldo.', visible: true, fuentes: [{ nombre: 'Medio de prueba', titulo: 'Nota de prueba', enlace: 'https://diario.prueba/rio' }] } })
  const caso = (await sql.query(`select codigo from privado.ambientales where nombre = 'Río inventado' limit 1`)).rows[0].codigo
  await rpc(plataforma, 'guardar_estudio', { p: { autores: 'Autora Inventada', anio: '2020', titulo: 'Estudio para el respaldo', publicado_en: 'Revista de prueba', tipo: 'tesis', enlace: 'https://revista.prueba/respaldo', resumen: 'Resumen inventado para el respaldo.', casos: [caso] } })
  const fuente = await rpc<string>(plataforma, 'guardar_fuente_historica', { p_nombre: 'Informe para el respaldo (1990)', p_enlace: 'https://informe.prueba/respaldo', p_respaldo: 1 })
  await rpc(plataforma, 'guardar_hecho', { p: { nombre: 'Hecho para el respaldo', desde: '1981-01-02', hasta: '1981-01-02', territorio: 'SV-SV', fuentes: [{ fuente, minimo: 3 }] } })
  const huella = async () => (await sql.query(`select md5(string_agg(t::text, '|' order by t::text)) h from (
    select r::text t from privado.reportes r union all select p::text from privado.publicaciones p union all select b::text from privado.bitacora b union all select x::text from privado.revisiones x union all select c::text from privado.casos_prensa c
    union all select a::text from privado.ambientales a union all select f::text from privado.ambientales_fuentes f union all select h::text from privado.hechos h union all select c::text from privado.hechos_fuentes c union all select f::text from privado.fuentes_historicas f
    union all select e::text from privado.estudios e union all select c::text from privado.estudios_casos c) q`)).rows[0].h
  const antes = await huella()
  const correo = (await sql.query('select correo from cuentas.usuarios where id = $1', [await idDe(o.admin)])).rows[0].correo
  const recolector = await idDe(o.recolector)

  const { archivo, filas } = await crear(url, CLAVE)
  expect(filas['privado.reportes']).toBeGreaterThan(0)
  expect(archivo.toString('latin1')).not.toContain('pozo')
  expect(() => abrir(archivo, CLAVE.toUpperCase() + 'x')).toThrow('clave')
  expect(JSON.stringify(abrir(archivo, CLAVE))).not.toContain(recolector)
  await expect(restaurar(url, CLAVE, archivo)).rejects.toThrow('ya tiene datos')

  await sql.query(`alter table privado.bitacora disable trigger user; truncate privado.organizaciones, privado.bitacora, privado.solicitudes, privado.casos_prensa, privado.ambientales, privado.estudios, privado.fuentes_historicas, privado.hechos, privado.metricas cascade;
    alter table privado.bitacora enable trigger user; delete from cuentas.usuarios`)
  expect((await sql.query('select 1 from privado.reportes')).rows).toEqual([])
  await restaurar(url, CLAVE, archivo)

  expect(await huella()).toBe(antes)
  expect((await sql.query('select 1 from cuentas.usuarios where correo = $1 and factor_activo', [correo])).rows).toHaveLength(1)
  expect((await sql.query(`select 1 from privado.membresias where rol = 'recolector'`)).rows).toEqual([])
  // La base restaurada sigue funcionando y sigue cerrada.
  expect(await fallo(await cuenta(), 'bandeja', { p_organizacion: o.id })).toMatchObject({ status: 403 })
})
