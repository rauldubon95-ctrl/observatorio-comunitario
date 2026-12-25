import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { activarFactor, cliente, cuenta, fallo, folio, idReporte, organizacion, personal, recolector, reporte, rpc, sql, superadministrador, URL_API, CLAVE_PUBLICA, type Cliente, type Organizacion } from './ayuda.ts'

let plataforma: Cliente, a: Organizacion, b: Organizacion, visita: Cliente, sinRol: Cliente, anonimoSinRol: Cliente
let pendiente: string

beforeAll(async () => {
  plataforma = await superadministrador()
  a = await organizacion(plataforma)
  b = await organizacion(plataforma)
  visita = cliente()
  sinRol = await cuenta()
  anonimoSinRol = cliente()
  await anonimoSinRol.auth.signInAnonymously()
  const r = reporte(a)
  await rpc(a.recolector, 'enviar_reporte', { p: r })
  pendiente = await idReporte(r.folio)
})
afterAll(() => sql.end())

const NULO = '00000000-0000-0000-0000-000000000000'

describe('lo que nunca debe estar abierto', () => {
  it('las tablas internas no existen para la API', async () => {
    for (const esquema of ['privado', 'public', 'auth']) {
      const r = await fetch(`${URL_API}/rest/v1/reportes?select=*`, { headers: { apikey: CLAVE_PUBLICA, 'Accept-Profile': esquema } })
      expect(r.status).toBeGreaterThanOrEqual(400)
    }
    expect((await fetch(`${URL_API}/rest/v1/reportes`, { headers: { apikey: CLAVE_PUBLICA, 'Accept-Profile': 'api' } })).status).toBe(404)
  })
  it('ningún rol público tiene permisos sobre el esquema interno', async () => {
    const r = await sql.query(`
      select n.nspname, c.relname, r.rolname from pg_class c join pg_namespace n on n.oid = c.relnamespace, pg_roles r
      where n.nspname in ('privado', 'api') and c.relkind in ('r', 'v', 'm') and r.rolname in ('anon', 'authenticated', 'service_role')
        and has_table_privilege(r.oid, c.oid, 'select, insert, update, delete, truncate')
      union all
      select n.nspname, p.proname, r.rolname from pg_proc p join pg_namespace n on n.oid = p.pronamespace, pg_roles r
      where n.nspname = 'privado' and r.rolname in ('anon', 'authenticated', 'service_role') and has_function_privilege(r.oid, p.oid, 'execute')
      union all
      select 'privado', 'usage', r.rolname from pg_roles r where r.rolname in ('anon', 'authenticated') and has_schema_privilege(r.oid, 'privado', 'usage')`)
    expect(r.rows).toEqual([])
  })
  it('todas las tablas internas tienen RLS activo y ninguna política', async () => {
    const r = await sql.query(`select c.relname from pg_class c where c.relnamespace = 'privado'::regnamespace and c.relkind = 'r' and not c.relrowsecurity`)
    expect(r.rows).toEqual([])
    expect((await sql.query(`select * from pg_policies where schemaname = 'privado'`)).rows).toEqual([])
  })
  it('toda función de la API fija su ruta de búsqueda', async () => {
    const r = await sql.query(`select proname from pg_proc where pronamespace in ('api'::regnamespace, 'privado'::regnamespace)
      and not coalesce(proconfig::text, '') like '%search_path=%'`)
    expect(r.rows).toEqual([])
  })
  it('una visita solo puede ejecutar las cinco funciones públicas', async () => {
    const r = await sql.query(`select proname from pg_proc where pronamespace = 'api'::regnamespace and has_function_privilege('anon', oid, 'execute') order by 1`)
    expect(r.rows.map((x) => x.proname)).toEqual(['categorias', 'enviar_solicitud', 'gestiones_publicas', 'latido', 'mapa_publico'])
  })
  it('un reporte no guarda autor ni hora', async () => {
    const r = await sql.query(`select column_name, data_type from information_schema.columns where table_schema = 'privado' and table_name = 'reportes'`)
    expect(r.rows.filter((c) => /usuario|autor|membresia|creado_por|^ip$/.test(c.column_name))).toEqual([])
    expect(r.rows.filter((c) => /timestamp|time/.test(c.data_type))).toEqual([])
  })
})

describe('matriz de permisos', () => {
  type Caso = [funcion: string, args: () => Record<string, unknown>, permitidos: string[]]
  const casos: Caso[] = [
    ['mi_trabajo', () => ({}), ['sinRol', 'anonimoSinRol', 'recolector', 'moderador', 'admin', 'plataforma', 'otroAdmin', 'otroModerador']],
    ['bandeja', () => ({ p_organizacion: a.id }), ['moderador', 'admin']],
    ['ver_reporte', () => ({ p_id: pendiente }), ['moderador', 'admin']],
    ['levantamientos', () => ({ p_organizacion: a.id }), ['moderador', 'admin']],
    ['exportar_reportes', () => ({ p_organizacion: a.id }), ['admin']],
    ['equipo', () => ({ p_organizacion: a.id }), ['admin', 'plataforma']],
    ['bitacora', () => ({ p_organizacion: a.id }), ['admin']],
    ['crear_invitacion', () => ({ p_organizacion: a.id, p_rol: 'recolector', p_etiqueta: 'Prueba' }), ['admin']],
    ['crear_invitacion', () => ({ p_organizacion: a.id, p_rol: 'administrador', p_etiqueta: 'Prueba' }), ['plataforma']],
    ['guardar_levantamiento', () => ({ p_organizacion: a.id, p: { nombre: 'Otro', categorias: ['agua'] } }), ['admin']],
    ['organizaciones', () => ({}), ['plataforma']],
    ['crear_organizacion', () => ({ p_nombre: `Org ${folio()}`, p_tipo: 'ong', p_correo: 'a@b.org' }), ['plataforma']],
    ['activar_organizacion', () => ({ p_id: a.id, p_activa: true }), ['plataforma']],
    ['solicitudes', () => ({}), ['plataforma']],
  ]
  const quienes = (): Record<string, Cliente> => ({
    visita, sinRol, anonimoSinRol, recolector: a.recolector, moderador: a.moderador, admin: a.admin, plataforma,
    otroAdmin: b.admin, otroModerador: b.moderador,
  })
  it.each(casos)('%s', async (funcion, args, permitidos) => {
    for (const [nombre, c] of Object.entries(quienes())) {
      const e = await fallo(c, funcion, args())
      if (permitidos.includes(nombre)) expect(e, `${nombre} debería poder`).toBeNull()
      else {
        expect(e, `${nombre} NO debería poder`).not.toBeNull()
        expect([401, 403]).toContain(e!.status)
      }
    }
  })
  it('acciones sobre reportes ajenos', async () => {
    for (const [nombre, c] of Object.entries(quienes())) {
      if (nombre === 'moderador' || nombre === 'admin') continue
      for (const [f, args] of [
        ['aprobar_reporte', { p_id: pendiente, p_resumen: 'Resumen público de prueba.', p_territorio: 'SV-SV' }],
        ['decidir_reporte', { p_id: pendiente, p_decision: 'rechaza', p_nota: 'No corresponde' }],
        ['ver_reporte', { p_id: NULO }],
      ] as const) expect((await fallo(c, f, args))?.status, `${nombre} ${f}`).toBeOneOf([401, 403])
    }
  })
  it('la plataforma solo ve a quienes administran, no al resto del equipo', async () => {
    const roles = async (c: Cliente) => new Set((await rpc(c, 'equipo', { p_organizacion: a.id })).miembros.map((m: any) => m.rol))
    expect(await roles(plataforma)).toEqual(new Set(['administrador']))
    expect((await roles(a.admin)).has('recolector')).toBe(true)
  })
  it('la plataforma no puede leer reportes sin publicar', async () =>
    expect((await fallo(plataforma, 'ver_reporte', { p_id: pendiente }))?.status).toBe(403))
})

describe('segundo factor', () => {
  it('sin él, el personal no ve nada', async () => {
    const codigo = await rpc(a.admin, 'crear_invitacion', { p_organizacion: a.id, p_rol: 'moderador', p_etiqueta: 'Nueva' })
    const c = await personal(codigo, 'Persona Nueva', false)
    expect(await fallo(c, 'bandeja', { p_organizacion: a.id })).toMatchObject({ status: 403, hint: 'falta_segundo_factor' })
    await activarFactor(c)
    expect(await fallo(c, 'bandeja', { p_organizacion: a.id })).toBeNull()
  })
})

describe('invitaciones', () => {
  it('sirven una sola vez', async () => {
    const codigo = await rpc(a.admin, 'crear_invitacion', { p_organizacion: a.id, p_rol: 'recolector', p_etiqueta: 'Recolector 2' })
    await recolector(codigo)
    await expect(recolector(codigo)).rejects.toThrow('ya se usó')
  })
  it('vencidas o revocadas no sirven', async () => {
    const vencida = await rpc(a.admin, 'crear_invitacion', { p_organizacion: a.id, p_rol: 'recolector', p_etiqueta: 'Vencida' })
    await sql.query(`update privado.invitaciones set vence = now() - interval '1 minute' where huella = privado.huella($1)`, [vencida])
    await expect(recolector(vencida)).rejects.toThrow()
    const revocada = await rpc(a.admin, 'crear_invitacion', { p_organizacion: a.id, p_rol: 'recolector', p_etiqueta: 'Revocada' })
    const equipo = await rpc(a.admin, 'equipo', { p_organizacion: a.id })
    await rpc(a.admin, 'revocar_invitacion', { p_id: equipo.invitaciones.find((i: any) => i.etiqueta === 'Revocada').id })
    await expect(recolector(revocada)).rejects.toThrow()
  })
  it('el código no queda guardado, solo su huella', async () => {
    const codigo: string = await rpc(a.admin, 'crear_invitacion', { p_organizacion: a.id, p_rol: 'recolector', p_etiqueta: 'Huella' })
    const r = await sql.query('select i::text as fila from privado.invitaciones i')
    expect(r.rows.some((x) => x.fila.includes(codigo) || x.fila.includes(codigo.replaceAll('-', '')))).toBe(false)
  })
  it('un código de personal no sirve para una cuenta anónima, ni al revés', async () => {
    const codigo = await rpc(a.admin, 'crear_invitacion', { p_organizacion: a.id, p_rol: 'moderador', p_etiqueta: 'Cruce' })
    await expect(recolector(codigo)).rejects.toThrow('personal')
    const otro = await rpc(a.admin, 'crear_invitacion', { p_organizacion: a.id, p_rol: 'recolector', p_etiqueta: 'Cruce 2' })
    await expect(personal(otro, 'Persona X', false)).rejects.toThrow('recolectar')
  })
  it('después de diez intentos fallidos se bloquea', async () => {
    const c = cliente()
    await c.auth.signInAnonymously()
    for (let i = 0; i < 10; i++) expect((await rpc(c, 'canjear_invitacion', { p_codigo: folio().slice(0, 20) })).ok).toBe(false)
    expect((await fallo(c, 'canjear_invitacion', { p_codigo: 'X' }))?.status).toBe(429)
  })
})

describe('bajas y suspensiones', () => {
  it('dar de baja a un recolector borra su cuenta y corta el acceso de inmediato', async () => {
    const c = await recolector(await rpc(a.admin, 'crear_invitacion', { p_organizacion: a.id, p_rol: 'recolector', p_etiqueta: 'Temporal' }))
    const id = (await c.auth.getUser()).data.user!.id
    const equipo = await rpc(a.admin, 'equipo', { p_organizacion: a.id })
    await rpc(a.admin, 'dar_de_baja', { p_membresia: equipo.miembros.find((m: any) => m.etiqueta === 'Temporal').id })
    expect((await sql.query('select 1 from auth.users where id = $1 union all select 1 from auth.sessions where user_id = $1', [id])).rows).toEqual([])
    expect((await fallo(c, 'enviar_reporte', { p: reporte(a) }))?.status).toBe(401)
  })
  it('un administrador no puede dar de baja a otro administrador ni a gente de otra organización', async () => {
    const mia = (await rpc(a.admin, 'equipo', { p_organizacion: a.id })).miembros.find((m: any) => m.rol === 'administrador').id
    expect((await fallo(a.admin, 'dar_de_baja', { p_membresia: mia }))?.status).toBe(403)
    expect((await fallo(b.admin, 'dar_de_baja', { p_membresia: mia }))?.status).toBe(403)
  })
  it('suspender una organización corta a todo su equipo', async () => {
    await rpc(plataforma, 'activar_organizacion', { p_id: b.id, p_activa: false })
    expect((await fallo(b.admin, 'bandeja', { p_organizacion: b.id }))?.status).toBe(403)
    expect((await fallo(b.recolector, 'enviar_reporte', { p: reporte(b) }))?.status).toBe(403)
    await rpc(plataforma, 'activar_organizacion', { p_id: b.id, p_activa: true })
    expect(await fallo(b.admin, 'bandeja', { p_organizacion: b.id })).toBeNull()
  })
})

describe('bitácora', () => {
  it('no se puede cambiar ni borrar, ni siquiera desde la base', async () => {
    for (const q of ['update privado.bitacora set accion = $$x$$', 'delete from privado.bitacora', 'truncate privado.bitacora'])
      await expect(sql.query(q)).rejects.toThrow('bitácora')
  })
  it('registra al personal pero nunca a quien recolecta', async () => {
    const rol = await sql.query(`select distinct b.accion from privado.bitacora b join privado.membresias m on m.usuario = b.actor where m.rol = 'recolector'`)
    expect(rol.rows).toEqual([])
    expect((await rpc<any[]>(a.admin, 'bitacora', { p_organizacion: a.id })).length).toBeGreaterThan(3)
  })
})
