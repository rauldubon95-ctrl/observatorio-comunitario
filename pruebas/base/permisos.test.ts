import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { activarFactor, anonimo, cerrar, cliente, codigoDeAcceso, correoNuevo, cuenta, fallo, folio, idDe, idReporte, organizacion, pedir, personal, puerta, recolector, reporte, rpc, sql, superadministrador, type Cliente, type Organizacion } from './ayuda.ts'

let plataforma: Cliente, a: Organizacion, b: Organizacion, visita: Cliente, sinRol: Cliente, anonimoSinRol: Cliente
let pendiente: string

beforeAll(async () => {
  plataforma = await superadministrador()
  a = await organizacion(plataforma)
  b = await organizacion(plataforma)
  visita = cliente()
  sinRol = await cuenta()
  anonimoSinRol = await anonimo()
  const r = reporte(a)
  await rpc(a.recolector, 'enviar_reporte', { p: r })
  pendiente = await idReporte(r.folio)
  await sql.query(`insert into privado.valores (indicador, territorio, periodo, valor) values ('poblacion', 'SV-SV-NORTE-APASTEPEQUE', 2024, 1) on conflict do nothing`)
})
afterAll(cerrar)

const NULO = '00000000-0000-0000-0000-000000000000'

describe('lo que nunca debe estar abierto', () => {
  it('el servidor solo puede ejecutar diez funciones y no alcanza ninguna tabla', async () => {
    const f = await sql.query(`select n.nspname || '.' || p.proname f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('api', 'privado', 'cuentas', 'puerta', 'extensions') and has_schema_privilege('puerta', n.oid, 'usage') and has_function_privilege('puerta', p.oid, 'execute') order by 1`)
    expect(f.rows.map((x) => x.f)).toEqual(['cambiar_clave', 'confirmar_factor', 'contar', 'crear_cuenta', 'entrar', 'iniciar_factor', 'latido', 'llamar', 'salir', 'unirse'].map((x) => `puerta.${x}`))
    const t = await sql.query(`select c.oid::regclass::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname not in ('pg_catalog', 'information_schema') and n.nspname !~ '^pg_' and c.relkind in ('r', 'v', 'm', 'p', 'S') and has_table_privilege('puerta', c.oid, 'select, insert, update, delete, truncate')`)
    expect(t.rows).toEqual([])
    expect((await sql.query(`select rolsuper, rolcreaterole, rolcreatedb, rolbypassrls, rolreplication from pg_roles where rolname = 'puerta'`)).rows[0]).toEqual({ rolsuper: false, rolcreaterole: false, rolcreatedb: false, rolbypassrls: false, rolreplication: false })
    expect((await sql.query(`select 1 from pg_auth_members where member = 'puerta'::regrole`)).rows).toEqual([])
  })
  it('con la credencial del servidor robada no se lee ni se suplanta a nadie', async () => {
    const admin = await idDe(a.admin)
    for (const q of ['select * from privado.reportes', 'select * from cuentas.usuarios', 'select * from cuentas.sesiones', 'select * from public.migraciones',
      `select api.bandeja('${a.id}')`, `select cuentas.abrir_sesion('${admin}', true)`, `select privado.codigo_de_acceso('x@y.org')`, 'create table public.x (y int)', 'create schema x', 'create temp table x (y int)'])
      await expect(puerta.query(q), q).rejects.toThrow(/permission denied/)
    // Fijar la identidad a mano no sirve: la puerta siempre la reescribe.
    const db = await puerta.connect()
    try {
      await db.query(`select set_config('observatorio.usuario', $1, false), set_config('observatorio.factor', 'si', false)`, [admin])
      await expect(db.query(`select puerta.llamar(null, 'bandeja', $1)`, [JSON.stringify({ p_organizacion: a.id })])).rejects.toMatchObject({ code: 'PT401' })
      await expect(db.query(`select puerta.llamar($2, 'bandeja', $1)`, [JSON.stringify({ p_organizacion: a.id }), a.recolector.ficha])).rejects.toMatchObject({ code: 'PT403' })
    } finally { db.release(true) }
  })
  it('todas las tablas internas tienen RLS activo y ninguna política', async () => {
    const r = await sql.query(`select c.relname from pg_class c where c.relnamespace in ('privado'::regnamespace, 'cuentas'::regnamespace) and c.relkind = 'r' and not c.relrowsecurity`)
    expect(r.rows).toEqual([])
    expect((await sql.query(`select * from pg_policies where schemaname in ('privado', 'cuentas')`)).rows).toEqual([])
  })
  it('toda función de la API fija su ruta de búsqueda', async () => {
    const r = await sql.query(`select proname from pg_proc where pronamespace in ('api'::regnamespace, 'privado'::regnamespace, 'cuentas'::regnamespace, 'puerta'::regnamespace)
      and not coalesce(proconfig::text, '') like '%search_path=%'`)
    expect(r.rows).toEqual([])
  })
  it('una visita solo puede pedir las catorce funciones públicas', async () => {
    const r = await sql.query(`select proname from pg_proc where pronamespace = 'api'::regnamespace order by 1`)
    const abiertas = []
    for (const { proname } of r.rows) if ((await fallo(visita, proname))?.status !== 401) abiertas.push(proname)
    expect(abiertas).toEqual(['ambiente', 'casos_prensa', 'categorias', 'contexto', 'datos_mapa', 'enviar_solicitud', 'estudios', 'gestiones_publicas', 'historia', 'indicadores', 'mapa_publico', 'presion_agua', 'revisar_codigo', 'valores_indicador'])
  })
  it('un reporte no guarda autor ni hora', async () => {
    const r = await sql.query(`select column_name, data_type from information_schema.columns where table_schema = 'privado' and table_name = 'reportes'`)
    expect(r.rows.filter((c) => /usuario|autor|membresia|creado_por|^ip$/.test(c.column_name))).toEqual([])
    expect(r.rows.filter((c) => /timestamp|time/.test(c.data_type))).toEqual([])
  })
  it('de quien recolecta no queda correo, contraseña, dirección ni hora de uso', async () => {
    const id = await idDe(a.recolector)
    expect((await sql.query('select correo, clave, factor, factor_activo from cuentas.usuarios where id = $1', [id])).rows).toEqual([{ correo: null, clave: null, factor: null, factor_activo: false }])
    const s = async () => (await sql.query(`select s::text, vence = date_trunc('day', vence, 'America/El_Salvador') dia from cuentas.sesiones s where usuario = $1`, [id])).rows
    const antes = await s()
    await rpc(a.recolector, 'mi_trabajo')
    expect(await s()).toEqual(antes)
    expect(antes[0].dia).toBe(true)
    const c = await sql.query(`select column_name from information_schema.columns where table_schema = 'cuentas'`)
    expect(c.rows.filter((x) => /ip|direccion|agente|equipo|ultim/.test(x.column_name))).toEqual([])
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
    ['invitar_organizacion', () => ({ p_nombre: `Espacio ${folio()}`, p_tipo: 'colaborar' }), ['plataforma']],
    ['activar_organizacion', () => ({ p_id: a.id, p_activa: true }), ['plataforma']],
    ['solicitudes', () => ({}), ['plataforma']],
    ['prensa', () => ({}), ['plataforma']],
    ['guardar_prensa', () => ({ p: { categoria: 'agua', territorio: 'SV-SV', medio: 'Medio de prueba', titulo: 'Nota de prueba', enlace: `https://diario.prueba/${folio()}`, publicado: '2026-01-02', resumen: 'Resumen inventado para probar permisos.' } }), ['plataforma']],
    ['hechos', () => ({}), ['plataforma']],
    ['guardar_hecho', () => ({ p: { nombre: 'Hecho inventado', desde: '1981-01-02', territorio: 'SV-SV', fuentes: [{ fuente: 'procuraduria', minimo: 3 }] } }), ['plataforma']],
    ['guardar_fuente_historica', () => ({ p_nombre: 'Informe inventado (1990)', p_enlace: `https://informe.prueba/${folio()}`, p_respaldo: 1 }), ['plataforma']],
    ['casos_ambientales', () => ({}), ['plataforma']],
    ['guardar_ambiental', () => ({ p: { nombre: 'Caso inventado', tipo: 'agua', estado: 'abierto', territorio: 'SV-SV', resumen: 'Resumen inventado para probar permisos.', fuentes: [{ nombre: 'Medio de prueba', titulo: 'Nota de prueba', enlace: 'https://diario.prueba/nota' }] } }), ['plataforma']],
    ['estudios_todos', () => ({}), ['plataforma']],
    ['guardar_estudio', () => ({ p: { autores: 'Autora Inventada', anio: '2020', titulo: 'Estudio inventado', publicado_en: 'Revista de prueba', tipo: 'articulo', enlace: `https://revista.prueba/${folio()}`, resumen: 'Resumen inventado para probar permisos.', casos: [] } }), ['plataforma']],
    ['metricas', () => ({ p_dias: 7 }), ['plataforma']],
    ['corregir_valor', () => ({ p_indicador: 'poblacion', p_territorio: 'SV-SV-NORTE-APASTEPEQUE', p_valor: 1000, p_motivo: 'Valor inventado para probar' }), ['plataforma']],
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

describe('métricas del sitio', () => {
  const total = async () => (await sql.query(`select tipo, detalle, sum(cantidad)::int n from privado.metricas group by 1, 2 order by 1, 2`)).rows.map((x) => `${x.tipo}.${x.detalle} ${x.n}`)
  const contar = (t: unknown) => puerta.query('select puerta.contar($1)', [typeof t === 'string' ? t : JSON.stringify(t)])
  it('suma lo que está en la lista e ignora lo demás', async () => {
    await sql.query('delete from privado.metricas')
    await contar([['visita', 'sv', 2], ['pagina', 'mapa', 3], ['descarga', 'ficha_pdf', 1]])
    await contar([['pagina', 'mapa', 1], ['pagina', '<script>', 1], ['pagina', 'SV-MO', 5], ['otra', 'mapa', 1], ['pagina', 'historia', -4], ['pagina', 'historia', '1; drop table x'], ['ia', null, 1], ['ia'], {}, 'x', 7])
    await contar([])
    await contar(`[${'["pagina","mapa",1],'.repeat(900)}["pagina","mapa",1]]`)
    expect(await total()).toEqual(['descarga.ficha_pdf 1', 'pagina.mapa 4', 'visita.sv 2'])
  })
  it('un número exagerado no desborda el total', async () => {
    await sql.query('delete from privado.metricas')
    await contar([['pagina', 'mapa', 999999]])
    expect(await total()).toEqual(['pagina.mapa 5000'])
  })
  it('la tabla no tiene dónde guardar quién visitó', async () =>
    expect((await sql.query(`select column_name from information_schema.columns where table_schema = 'privado' and table_name = 'metricas' order by 1`)).rows.map((x) => x.column_name)).toEqual(['cantidad', 'detalle', 'dia', 'tipo']))
  it('la plataforma ve los totales y el estado, sin contenido de reportes', async () => {
    await sql.query('delete from privado.metricas')
    await sql.query(`insert into privado.metricas values ((now() at time zone 'America/El_Salvador')::date, 'visita', 'sv', 4), ((now() at time zone 'America/El_Salvador')::date - 8, 'visita', 'otro', 9), ((now() at time zone 'America/El_Salvador')::date - 300, 'visita', 'otro', 50)`)
    const m = await rpc(plataforma, 'metricas', { p_dias: 7 })
    expect(m.dias).toHaveLength(7)
    expect(m.dias.at(-1)).toMatchObject({ visitas: 4, descargas: 0 })
    expect(m.totales).toEqual([{ tipo: 'visita', detalle: 'sv', actual: 4, anterior: 0 }, { tipo: 'visita', detalle: 'otro', actual: 0, anterior: 9 }])
    expect(m.estado.por_revisar).toBeGreaterThan(0)
    expect(JSON.stringify(m)).not.toContain(pendiente)
    expect((await rpc(plataforma, 'metricas', { p_dias: 100000 })).dias).toHaveLength(366)
  })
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

describe('invitar en un solo paso', () => {
  const invitar = (p: Record<string, unknown>) => rpc<{ organizacion: string; codigo: string }>(plataforma, 'invitar_organizacion', p)
  const tipo = async (codigo: unknown) => (await rpc(visita, 'revisar_codigo', { p_codigo: codigo })).tipo
  it.each(['ong', 'adesco', 'universidad', 'otra', 'colaborar'])('«%s» genera un código que sirve, sin pedir el correo de nadie', async (p_tipo) => {
    const p_nombre = `Espacio ${folio()}`, { organizacion: id, codigo } = await invitar({ p_nombre, p_tipo, p_etiqueta: p_tipo === 'colaborar' ? null : 'Presidencia' })
    expect(codigo).toMatch(/^([0-9A-HJKMNP-TV-Z]{5}-){3}[0-9A-HJKMNP-TV-Z]{5}$/)
    expect((await rpc<any[]>(plataforma, 'organizaciones')).find((o) => o.id === id)).toMatchObject({ nombre: p_nombre, tipo: p_tipo, correo: null, administradores: 0 })
    const c = await personal(codigo, 'Persona Invitada')
    expect((await rpc(c, 'mi_sesion')).membresias).toEqual([{ organizacion: id, nombre: p_nombre, rol: 'administrador' }])
  })
  it('cada código es distinto y nadie puede calcular el siguiente', async () => {
    const r = await sql.query('select privado.codigo_aleatorio(20) c from generate_series(1, 5000)')
    expect(new Set(r.rows.map((x) => x.c)).size).toBe(5000)
    // Sale del generador criptográfico de la base, no de random().
    expect((await sql.query(`select prosrc from pg_proc where proname = 'codigo_aleatorio'`)).rows[0].prosrc).toContain('gen_random_bytes')
  })
  it('es todo o nada: si falta un dato no queda un espacio a medias', async () => {
    const p_nombre = `Espacio ${folio()}`
    await expect(invitar({ p_nombre, p_tipo: 'ong' })).rejects.toThrow()
    await expect(invitar({ p_nombre, p_tipo: 'inventado', p_etiqueta: 'X' })).rejects.toThrow('Elija a quién invita')
    expect((await sql.query('select 1 from privado.organizaciones where nombre = $1', [p_nombre])).rows).toEqual([])
    await invitar({ p_nombre, p_tipo: 'colaborar' })
    await expect(invitar({ p_nombre: p_nombre.toUpperCase(), p_tipo: 'colaborar' })).rejects.toThrow('Ya existe un espacio')
  })
  it('revisar un código dice para qué sirve y nada más', async () => {
    const nueva = await rpc(a.admin, 'crear_invitacion', { p_organizacion: a.id, p_rol: 'moderador', p_etiqueta: 'Revisión' })
    expect(await rpc(visita, 'revisar_codigo', { p_codigo: nueva })).toEqual({ tipo: 'invitacion' })
    expect(await rpc(visita, 'revisar_codigo', { p_codigo: await rpc(a.admin, 'crear_invitacion', { p_organizacion: a.id, p_rol: 'recolector', p_etiqueta: 'Campo' }) })).toEqual({ tipo: 'recolectar' })
    const correo = correoNuevo(); await cuenta(false, correo)
    expect(await rpc(visita, 'revisar_codigo', { p_codigo: await codigoDeAcceso(correo) })).toEqual({ tipo: 'acceso' })
    await personal(nueva, 'Persona Revisora')
    for (const x of [nueva, folio().slice(0, 20), '', null, `x' or 1=1 --`]) expect(await tipo(x), String(x)).toBeNull()
  })
  it('revisar no gasta el código, y uno vencido, anulado o de un espacio suspendido no sirve', async () => {
    const { organizacion: id, codigo } = await invitar({ p_nombre: `Espacio ${folio()}`, p_tipo: 'colaborar' })
    for (let i = 0; i < 3; i++) expect(await tipo(codigo)).toBe('invitacion')
    await rpc(plataforma, 'activar_organizacion', { p_id: id, p_activa: false }); expect(await tipo(codigo)).toBeNull()
    await rpc(plataforma, 'activar_organizacion', { p_id: id, p_activa: true }); expect(await tipo(codigo)).toBe('invitacion')
    await sql.query(`update privado.invitaciones set vence = now() - interval '1 minute' where huella = privado.huella($1)`, [codigo]); expect(await tipo(codigo)).toBeNull()
    await sql.query(`update privado.invitaciones set vence = now() + interval '1 day', revocada = true where huella = privado.huella($1)`, [codigo]); expect(await tipo(codigo)).toBeNull()
  })
})

describe('el correo de cada cuenta', () => {
  it('no sale por ninguna función, ni siquiera hacia la plataforma', async () => {
    const correos = (await sql.query('select correo from cuentas.usuarios where correo is not null')).rows.map((x) => x.correo as string)
    expect(correos.length).toBeGreaterThan(5)
    const org = { p_organizacion: a.id }, pedidos: [string, Record<string, unknown>][] = [['mi_sesion', {}], ['mi_trabajo', {}], ['equipo', org], ['bitacora', org], ['bandeja', org], ['levantamientos', org], ['exportar_reportes', org], ['ver_reporte', { p_id: pendiente }],
      ['organizaciones', {}], ['solicitudes', {}], ['metricas', { p_dias: 7 }], ['mapa_publico', {}], ['prensa', {}]]
    for (const c of [visita, a.recolector, a.moderador, a.admin, plataforma]) for (const [f, args] of pedidos) {
      const texto = JSON.stringify((await pedir(c, f, args)).cuerpo)
      expect(correos.filter((x) => texto.includes(x)), f).toEqual([])
    }
  })
  it('ninguna función al alcance del sitio lee la columna del correo', async () => {
    // La única que lo devuelve es «iniciar_factor», y solo a su dueño, para ponerle nombre en su aplicación de códigos.
    const r = await sql.query(`select n.nspname || '.' || p.proname f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('api', 'puerta') and p.prosrc ~* 'usuarios' and p.prosrc ~* 'correo' order by 1`)
    expect(r.rows.map((x) => x.f)).toEqual(['api.dar_de_baja', 'puerta.crear_cuenta', 'puerta.entrar', 'puerta.iniciar_factor'])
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
    const c = await cuenta(false)
    for (let i = 0; i < 10; i++) expect((await rpc(c, 'canjear_invitacion', { p_codigo: folio().slice(0, 20) })).ok).toBe(false)
    expect((await fallo(c, 'canjear_invitacion', { p_codigo: 'X' }))?.status).toBe(429)
  })
  it('un código que no sirve no deja ninguna cuenta', async () => {
    const n = async () => (await sql.query('select count(*)::int n from cuentas.usuarios')).rows[0].n
    const antes = await n()
    await expect(recolector(folio().slice(0, 20))).rejects.toThrow('no es válido')
    expect(await n()).toBe(antes)
  })
})

describe('bajas y suspensiones', () => {
  it('dar de baja a un recolector borra su cuenta y corta el acceso de inmediato', async () => {
    const c = await recolector(await rpc(a.admin, 'crear_invitacion', { p_organizacion: a.id, p_rol: 'recolector', p_etiqueta: 'Temporal' }))
    const id = await idDe(c)
    const equipo = await rpc(a.admin, 'equipo', { p_organizacion: a.id })
    await rpc(a.admin, 'dar_de_baja', { p_membresia: equipo.miembros.find((m: any) => m.etiqueta === 'Temporal').id })
    expect((await sql.query('select 1 from cuentas.usuarios where id = $1 union all select 1 from cuentas.sesiones where usuario = $1', [id])).rows).toEqual([])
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
