import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { datoPersonal } from '../../src/lib/privacidad.ts'
import { cerrar, cliente, cuenta, entorno, fallo, folio, idDe, idReporte, organizacion, pedir, personal, puerta, recolector, reporte, rpc, sql, superadministrador, type Cliente, type Organizacion } from './ayuda.ts'

let plataforma: Cliente, o: Organizacion, otra: Organizacion
const visita = cliente()
const RESUMEN = 'Pozo comunitario seco. Las familias compran agua en pipa.'

beforeAll(async () => {
  await sql.query('delete from privado.publicaciones')
  plataforma = await superadministrador()
  o = await organizacion(plataforma)
  otra = await organizacion(plataforma)
})
afterAll(cerrar)

const jpeg = (extra: number[] = []) => {
  const seg = (m: number, n: number) => [0xff, m, 0, n + 2, ...Array(n).fill(7)]
  return Buffer.from([0xff, 0xd8, ...seg(0xe0, 14), ...extra, ...seg(0xdb, 60), 0xff, 0xda, 0, 3, 1, ...Array(300).fill(9), 0xff, 0xd9]).toString('base64')
}
async function publicar(cambios: Record<string, unknown> = {}, zona = 'SV-SV-NORTE-APASTEPEQUE', resumen = RESUMEN) {
  const r = reporte(o, cambios)
  await rpc(o.recolector, 'enviar_reporte', { p: r })
  const id = await idReporte(r.folio)
  return { folio: r.folio, id, ...(await rpc(o.moderador, 'aprobar_reporte', { p_id: id, p_resumen: resumen, p_territorio: zona })) }
}

describe('envío', () => {
  it('se guarda con la fecha de El Salvador, aunque la conexión traiga otra zona horaria', async () => {
    // A cualquier hora, al menos una de estas dos zonas está en un día distinto al de El Salvador.
    for (const zona of ['Pacific/Kiritimati', 'Etc/GMT+12']) {
      const c = await puerta.connect()
      try {
        await c.query(`set timezone to '${zona}'`)
        const mensaje = `Pido corregir esta publicación ${folio()}`
        const { status } = await pedir(visita, 'enviar_solicitud', { p_tipo: 'correccion', p_mensaje: mensaje }, {}, {
          ...entorno, consultar: async (f, v) => (await c.query({ text: `select puerta.${f}($1::text, $2::text, $3::text)`, values: v, rowMode: 'array' })).rows[0]![0],
        })
        expect(status).toBe(200)
        const { recibida } = (await sql.query('select recibida::text from privado.solicitudes where mensaje = $1', [mensaje])).rows[0]
        expect(recibida).toBe(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/El_Salvador' }).format(new Date()))
      } finally { c.release(true) }
    }
  })
  it('todo lo que alcanza el servidor lleva fijada la zona horaria', async () => {
    const { rows } = await sql.query(`select p.proname from pg_proc p where p.pronamespace = 'puerta'::regnamespace and has_function_privilege('puerta', p.oid, 'execute')
      and not coalesce(p.proconfig, '{}') @> '{TimeZone=America/El_Salvador}'`)
    expect(rows).toEqual([])
  })
  it('repetir el envío no duplica', async () => {
    const r = reporte(o)
    expect(await rpc(o.recolector, 'enviar_reporte', { p: r })).toEqual({ ok: true, repetido: false })
    expect(await rpc(o.recolector, 'enviar_reporte', { p: r })).toEqual({ ok: true, repetido: true })
    expect((await sql.query('select count(*)::int n from privado.reportes where huella_folio = privado.huella($1)', [r.folio])).rows[0].n).toBe(1)
  })
  it.each([
    ['DUI', { descripcion: 'Escriban a mi número 01234567-8 para más detalle.' }, 'dato_personal'],
    ['teléfono', { descripcion: 'El pozo está seco, llamen al 7123-4567 por favor.' }, 'dato_personal'],
    ['descripción corta', { descripcion: 'Sin agua' }, 'dato_invalido'],
    ['categoría ajena al levantamiento', { categoria: 'salud' }, 'dato_invalido'],
    ['territorio inventado', { territorio: 'SV-XX' }, 'dato_invalido'],
    ['aviso viejo', { aviso: '2020-01' }, 'aviso'],
    ['respuesta de otro tipo', { respuestas: { dias: 'muchos' } }, 'dato_invalido'],
    ['folio débil', { folio: 'ABC' }, 'dato_invalido'],
    ['foto que no es JPEG', { foto: Buffer.alloc(500, 1).toString('base64') }, 'foto'],
    ['foto con ubicación oculta', { foto: jpeg([0xff, 0xe1, 0, 8, 69, 120, 105, 102, 0, 0]) }, 'foto_con_datos'],
    ['foto con comentario', { foto: jpeg([0xff, 0xfe, 0, 4, 1, 1]) }, 'foto_con_datos'],
  ])('rechaza: %s', async (_n, cambios, hint) => expect(await fallo(o.recolector, 'enviar_reporte', { p: reporte(o, cambios) })).toMatchObject({ status: 400, hint }))

  it('no se puede enviar al levantamiento de otra organización', async () =>
    expect((await fallo(o.recolector, 'enviar_reporte', { p: reporte(otra) }))?.status).toBe(403))

  it('en temas sensibles descarta ubicación y foto aunque lleguen', async () => {
    const r = reporte(o, { categoria: 'tierra', latitud: 13.9, longitud: -88.7, foto: jpeg() })
    await rpc(o.recolector, 'enviar_reporte', { p: r })
    const f = (await sql.query('select latitud, longitud, foto from privado.reportes where huella_folio = privado.huella($1)', [r.folio])).rows[0]
    expect(f).toEqual({ latitud: null, longitud: null, foto: null })
  })
  it('en los demás guarda la foto y redondea la ubicación', async () => {
    const r = reporte(o, { latitud: 14.09612345, longitud: -88.74987654, foto: jpeg() })
    await rpc(o.recolector, 'enviar_reporte', { p: r })
    const v = await rpc(o.moderador, 'ver_reporte', { p_id: await idReporte(r.folio) })
    expect([v.latitud, v.longitud, v.foto]).toEqual([14.0961, -88.7499, jpeg()])
    expect(v).not.toHaveProperty('huella_folio')
  })
  it('un levantamiento asignado solo lo ve quien fue asignado', async () => {
    const nuevo = await recolector(await rpc(o.admin, 'crear_invitacion', { p_organizacion: o.id, p_rol: 'recolector', p_etiqueta: 'Asignado' }))
    const yo = (await rpc(o.admin, 'equipo', { p_organizacion: o.id })).miembros.find((m: any) => m.etiqueta === 'Asignado').id
    const id = await rpc(o.admin, 'guardar_levantamiento', { p_organizacion: o.id, p: { nombre: 'Solo asignados', categorias: ['agua'], asignados: [yo] } })
    const nombres = async (c: Cliente) => (await rpc(c, 'mi_trabajo')).levantamientos.map((l: any) => l.nombre)
    expect(await nombres(nuevo)).toContain('Solo asignados')
    expect(await nombres(o.recolector)).not.toContain('Solo asignados')
    expect((await fallo(o.recolector, 'enviar_reporte', { p: reporte({ levantamiento: id }) }))?.status).toBe(403)
  })
  it('frena más de treinta envíos por hora', async () => {
    const c = await recolector(await rpc(o.admin, 'crear_invitacion', { p_organizacion: o.id, p_rol: 'recolector', p_etiqueta: 'Rápido' }))
    for (let i = 0; i < 30; i++) await rpc(c, 'enviar_reporte', { p: reporte(o) })
    expect((await fallo(c, 'enviar_reporte', { p: reporte(o) }))?.status).toBe(429)
  })
  it('un levantamiento no puede pedir datos personales', async () =>
    expect(await fallo(o.admin, 'guardar_levantamiento', { p_organizacion: o.id,
      p: { nombre: 'Malo', categorias: ['agua'], preguntas: [{ id: 'x', texto: '¿Cuál es su nombre completo?', tipo: 'texto' }] } })).toMatchObject({ hint: 'dato_personal' }))
})

it('el teléfono y la base usan la misma regla de datos personales', async () => {
  const casos = ['DUI 01234567-8', '012345678', '7123-4567', '71234567', '2222 3333', '3345.6789', '0614-010190-101-1', 'a.b@c.org', '2024-2025', '20242025', '1999 2001',
    '120 hogares', 'Costó $12,500.00', 'km 1234', 'código 12345', 'x7123-4567', '7123-45678', '(7123-4567)', 'ñ7123-4567']
  for (const c of casos) expect([c, (await sql.query('select privado.dato_personal($1) d', [c])).rows[0].d]).toEqual([c, datoPersonal(c)])
})

describe('corrección', () => {
  it('vuelve al teléfono con nota, se corrige y pide revisión nueva', async () => {
    const r = reporte(o)
    await rpc(o.recolector, 'enviar_reporte', { p: r })
    const id = await idReporte(r.folio)
    await rpc(o.moderador, 'decidir_reporte', { p_id: id, p_decision: 'devuelve', p_nota: 'Aclare desde cuándo ocurre.' })
    expect(await rpc(o.recolector, 'consultar_folios', { p_folios: [r.folio, folio()] })).toEqual([{ folio: r.folio, estado: 'devuelto', nota: 'Aclare desde cuándo ocurre.', codigo_publico: null }])
    expect((await rpc(o.recolector, 'recuperar_devuelto', { p_folio: r.folio })).descripcion).toBe(r.descripcion)
    expect(await fallo(otra.recolector, 'corregir_reporte', { p: r })).toMatchObject({ status: 403 })
    await rpc(o.recolector, 'corregir_reporte', { p: { ...r, desde: '1_a_6_meses' } })
    expect(await rpc(o.moderador, 'ver_reporte', { p_id: id })).toMatchObject({ estado: 'recibido', ronda: 2, desde: '1_a_6_meses' })
    expect(await fallo(o.recolector, 'corregir_reporte', { p: r })).toMatchObject({ status: 400 })
  })
})

describe('publicación', () => {
  it('muestra la zona mayor hasta juntar tres reportes', async () => {
    const primero = await publicar()
    const zona = async (c: string) => (await rpc<any[]>(visita, 'mapa_publico')).find((p) => p.codigo === c)
    expect(await zona(primero.codigo)).toMatchObject({ territorio: 'SV-SV', nivel: 1 })
    await publicar({}, 'SV-SV-NORTE-SANTA-CLARA').catch(() => null)
    await publicar({ territorio: 'SV-SV-NORTE-SANTA-CLARA' }, 'SV-SV-NORTE-SANTA-CLARA')
    const tercero = await publicar({ territorio: 'SV-SV-NORTE-SAN-ILDEFONSO' }, 'SV-SV-NORTE-SAN-ILDEFONSO')
    expect(await zona(tercero.codigo)).toMatchObject({ territorio: 'SV-SV-NORTE', nivel: 2 })
    await publicar(); await publicar()
    expect(await zona(primero.codigo)).toMatchObject({ territorio: 'SV-SV-NORTE-APASTEPEQUE', nivel: 3 })
    expect(await zona(tercero.codigo)).toMatchObject({ territorio: 'SV-SV-NORTE', nivel: 2 })
  })
  it('lo público no trae nada que identifique', async () => {
    const f = (await rpc<any[]>(visita, 'mapa_publico'))[0]
    expect(Object.keys(f).sort()).toEqual(['categoria', 'codigo', 'gestion', 'hogares', 'nivel', 'periodo', 'resumen', 'territorio'])
    expect(f.periodo).toMatch(/-01$/)
  })
  it('un tema sensible exige dos personas y no baja de municipio', async () => {
    const r = reporte(o, { categoria: 'tierra', descripcion: 'Varias familias recibieron aviso de desalojo este mes.' })
    await rpc(o.recolector, 'enviar_reporte', { p: r })
    const id = await idReporte(r.folio)
    const args = { p_id: id, p_resumen: 'Familias con aviso de desalojo piden acompañamiento.', p_territorio: 'SV-SV-NORTE' }
    expect(await fallo(o.moderador, 'aprobar_reporte', { ...args, p_territorio: 'SV-SV-NORTE-APASTEPEQUE' })).toMatchObject({ status: 400 })
    expect(await rpc(o.moderador, 'aprobar_reporte', args)).toEqual({ publicado: false, faltan: 1 })
    expect(await rpc(o.moderador, 'aprobar_reporte', args)).toEqual({ publicado: false, faltan: 1 })
    // Si la segunda persona cambia el texto, la primera debe volver a aprobar.
    const cambiado = { ...args, p_resumen: 'Familias con aviso de desalojo piden apoyo legal.' }
    expect(await rpc(o.admin, 'aprobar_reporte', cambiado)).toEqual({ publicado: false, faltan: 1 })
    const fin = await rpc(o.moderador, 'aprobar_reporte', cambiado)
    expect(fin.publicado).toBe(true)
    const p = (await sql.query('select periodo::text from privado.publicaciones where codigo = $1', [fin.codigo])).rows[0].periodo
    expect(p).toMatch(/-(01|04|07|10)-01$/)
  })
  it('no publica datos personales ni zonas que no contienen el lugar', async () => {
    const r = reporte(o)
    await rpc(o.recolector, 'enviar_reporte', { p: r })
    const id = await idReporte(r.folio)
    expect(await fallo(o.moderador, 'aprobar_reporte', { p_id: id, p_resumen: 'Contacto del afectado: 7123-4567, urgente.', p_territorio: 'SV-SV' })).toMatchObject({ hint: 'dato_personal' })
    expect(await fallo(o.moderador, 'aprobar_reporte', { p_id: id, p_resumen: RESUMEN, p_territorio: 'SV-LI' })).toMatchObject({ status: 400 })
  })
  it('seguimiento visible y retiro', async () => {
    const p = await publicar()
    await rpc(o.moderador, 'agregar_gestion', { p_codigo: p.codigo, p_institucion: 'ANDA', p_fecha: '2026-12-01', p_resultado: 'enviada', p_nota: '' })
    expect(await rpc(visita, 'gestiones_publicas', { p_codigo: p.codigo })).toHaveLength(1)
    expect((await fallo(o.moderador, 'retirar_publicacion', { p_codigo: p.codigo, p_motivo: 'Prueba' }))?.status).toBe(403)
    await rpc(o.admin, 'retirar_publicacion', { p_codigo: p.codigo, p_motivo: 'A solicitud' })
    expect((await rpc<any[]>(visita, 'mapa_publico')).some((x) => x.codigo === p.codigo)).toBe(false)
    expect(await rpc(visita, 'gestiones_publicas', { p_codigo: p.codigo })).toEqual([])
  })
})

describe('solicitudes sobre datos', () => {
  it('se reciben sin cuenta, vencen en 20 días hábiles y al resolver se borra el contacto', async () => {
    const { vence } = await rpc(visita, 'enviar_solicitud', { p_tipo: 'retiro', p_mensaje: 'Pido retirar esta publicación.', p_contacto: 'x@y.org' })
    const dias = (Date.parse(vence) - Date.now()) / 864e5
    expect(dias).toBeGreaterThan(24)
    expect(dias).toBeLessThan(31)
    const s = (await rpc<any[]>(plataforma, 'solicitudes')).find((x) => !x.resuelta && x.contacto === 'x@y.org')
    await rpc(plataforma, 'resolver_solicitud', { p_id: s.id, p_resolucion: 'Se retiró porque identificaba a una familia.' })
    expect((await rpc<any[]>(plataforma, 'solicitudes')).find((x) => x.id === s.id)).toMatchObject({ contacto: null })
  })
})

describe('limpieza', () => {
  it('borra rechazados viejos, fotos viejas, contadores y cuentas sin uso', async () => {
    const viejo = reporte(o), publicado = await publicar({ foto: jpeg(), latitud: 14, longitud: -88 })
    await rpc(o.recolector, 'enviar_reporte', { p: viejo })
    const id = await idReporte(viejo.folio)
    await rpc(o.moderador, 'decidir_reporte', { p_id: id, p_decision: 'rechaza', p_nota: 'Duplicado' })
    const uid = await idDe(await cuenta(false)), vencida = await cuenta(false)
    await sql.query(`update cuentas.sesiones set vence = now() - interval '1 minute' where usuario = $1`, [await idDe(vencida)])
    await sql.query('update privado.reportes set cerrado = current_date - 91 where id = any($1)', [[id, publicado.id]])
    await sql.query('update cuentas.usuarios set creado = current_date - 8 where id = $1', [uid])
    await sql.query(`update privado.uso set ventana = ventana - interval '3 days'`)
    await sql.query(`update privado.mantenimientos set ultimo = '2000-01-01'`)
    await entorno.consultar('latido', [])
    expect(await idReporte(viejo.folio)).toBeUndefined()
    const p = (await sql.query('select foto, latitud from privado.reportes where id = $1', [publicado.id])).rows[0]
    expect(p).toEqual({ foto: null, latitud: null })
    expect((await sql.query('select 1 from cuentas.usuarios where id = $1', [uid])).rows).toEqual([])
    expect((await sql.query('select 1 from cuentas.sesiones where vence < now()')).rows).toEqual([])
    expect((await sql.query('select 1 from privado.uso')).rows).toEqual([])
  })
})

it('una cuenta de personal en dos organizaciones no mezcla permisos', async () => {
  const c = await personal(await rpc(o.admin, 'crear_invitacion', { p_organizacion: o.id, p_rol: 'moderador', p_etiqueta: 'Doble' }), 'Persona Doble')
  expect(await fallo(c, 'bandeja', { p_organizacion: o.id })).toBeNull()
  expect((await fallo(c, 'bandeja', { p_organizacion: otra.id }))?.status).toBe(403)
})
