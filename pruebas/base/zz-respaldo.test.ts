// Corre al final: vacía la base para comprobar que el respaldo la reconstruye.
import { randomBytes } from 'node:crypto'
import { afterAll, expect, it } from 'vitest'
import { abrir, crear, restaurar } from '../../scripts/respaldo.mjs'
import { cuenta, fallo, idDe, idReporte, organizacion, reporte, rpc, sql, superadministrador } from './ayuda.ts'

afterAll(() => sql.end())
const url = (sql.options as { connectionString: string }).connectionString
const CLAVE = randomBytes(16).toString('hex')

it('el respaldo cifrado reconstruye la base sin cuentas de recolectores', async () => {
  const plataforma = await superadministrador()
  const o = await organizacion(plataforma)
  const r = reporte(o)
  await rpc(o.recolector, 'enviar_reporte', { p: r })
  await rpc(o.moderador, 'aprobar_reporte', { p_id: await idReporte(r.folio), p_resumen: 'Resumen público para el respaldo.', p_territorio: 'SV-SV' })
  const huella = async () => (await sql.query(`select md5(string_agg(t::text, '|' order by t::text)) h from (
    select r::text t from privado.reportes r union all select p::text from privado.publicaciones p union all select b::text from privado.bitacora b union all select x::text from privado.revisiones x) q`)).rows[0].h
  const antes = await huella()
  const correo = (await o.admin.auth.getUser()).data.user!.email!
  const recolector = await idDe(o.recolector)

  const { archivo, filas } = await crear(url, CLAVE)
  expect(filas['privado.reportes']).toBeGreaterThan(0)
  expect(archivo.toString('latin1')).not.toContain('pozo')
  expect(() => abrir(archivo, CLAVE.toUpperCase() + 'x')).toThrow('clave')
  expect(JSON.stringify(abrir(archivo, CLAVE))).not.toContain(recolector)
  await expect(restaurar(url, CLAVE, archivo)).rejects.toThrow('ya tiene datos')

  await sql.query(`alter table privado.bitacora disable trigger user; truncate privado.organizaciones, privado.bitacora, privado.solicitudes cascade;
    alter table privado.bitacora enable trigger user; delete from auth.users`)
  expect((await sql.query('select 1 from privado.reportes')).rows).toEqual([])
  await restaurar(url, CLAVE, archivo)

  expect(await huella()).toBe(antes)
  expect((await sql.query('select 1 from auth.users where email = $1', [correo])).rows).toHaveLength(1)
  expect((await sql.query(`select 1 from auth.mfa_factors f join auth.users u on u.id = f.user_id where u.email = $1 and f.status = 'verified'`, [correo])).rows).toHaveLength(1)
  expect((await sql.query(`select 1 from privado.membresias where rol = 'recolector'`)).rows).toEqual([])
  // La base restaurada sigue funcionando y sigue cerrada.
  expect(await fallo(await cuenta(), 'bandeja', { p_organizacion: o.id })).toMatchObject({ status: 403 })
})
