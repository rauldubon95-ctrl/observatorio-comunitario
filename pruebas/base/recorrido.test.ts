import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { TEMAS_NOTICIA } from '../../src/lib/fondos.ts'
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

describe('casos de prensa', () => {
  const caso = (c: Record<string, unknown> = {}) => ({ categoria: 'agua', territorio: 'SV-SV-NORTE-APASTEPEQUE', lugar: 'Caserío inventado', resumen: 'Caso inventado para probar: el agua llega un día por semana.',
    medio: 'Diario de prueba', titulo: 'Título inventado', enlace: `https://diario.prueba/${folio()}`, publicado: '2026-11-02', consultado: '2026-11-03', visible: true, ...c })
  const guardar = async (c: Record<string, unknown> = {}): Promise<string> => {
    const d = caso(c), k = Object.keys(d)
    return (await sql.query(`insert into privado.casos_prensa (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning codigo`, Object.values(d))).rows[0].codigo
  }
  const publicos = () => rpc<any[]>(visita, 'casos_prensa')
  it('se ven con su fuente, y los ocultos no', async () => {
    const visible = await guardar(), oculto = await guardar({ visible: false })
    const todos = await publicos()
    expect(todos.find((x) => x.codigo === visible)).toMatchObject({ nivel: 3, medio: 'Diario de prueba', titulo: 'Título inventado', publicado: '2026-11-02' })
    expect(todos.some((x) => x.codigo === oculto)).toBe(false)
    expect((await rpc<any[]>(visita, 'mapa_publico')).some((x) => x.codigo.startsWith('PRE-'))).toBe(false)
  })
  it.each([
    ['un tema sensible por distrito', { categoria: 'tierra', lugar: '' }], ['un tema sensible con el lugar escrito', { categoria: 'tierra', territorio: 'SV-SV-NORTE' }],
    ['todo el país', { territorio: 'SV' }], ['un teléfono', { resumen: 'Caso inventado, llamar al 7123-4567 para más datos.' }], ['un enlace que no es https', { enlace: 'javascript:alert(1)' }],
    ['sin nota', { enlace: null }], ['consultado antes de publicarse', { consultado: '2026-11-01' }],
    ['un tema sensible con un punto en el mapa', { categoria: 'tierra', territorio: 'SV-SV-NORTE', lugar: '', longitud: -88.7, latitud: 13.6 }], ['media coordenada', { longitud: -88.7 }], ['un punto en otro continente', { longitud: 2.1, latitud: 13.6 }],
    ['un punto sin decir de qué lugar es', { lugar: '', longitud: -88.7, latitud: 13.6 }],
  ])('no se guarda con %s', async (_n, c) => { await expect(guardar(c)).rejects.toThrow() })
  it('un tema sensible se guarda por municipio y sin lugar', async () => expect(await guardar({ categoria: 'tierra', territorio: 'SV-SV-NORTE', lugar: '' })).toMatch(/^PRE-/))
  it('se puede pedir su corrección y solo la plataforma lo retira', async () => {
    const codigo = await guardar()
    await rpc(visita, 'enviar_solicitud', { p_tipo: 'correccion', p_mensaje: 'La nota dice otra cosa.', p_publicacion: codigo })
    for (const c of [visita, o.recolector, o.moderador, o.admin]) expect((await fallo(c, 'retirar_publicacion', { p_codigo: codigo, p_motivo: 'No corresponde' }))?.status).toBeOneOf([401, 403])
    await rpc(plataforma, 'retirar_publicacion', { p_codigo: codigo, p_motivo: 'La nota fue corregida' })
    expect((await publicos()).some((x) => x.codigo === codigo)).toBe(false)
  })
})

describe('pantalla de noticias', () => {
  const nota = (c: Record<string, unknown> = {}) => ({ categoria: 'agua', territorio: 'SV-SV-NORTE-APASTEPEQUE', lugar: 'Cantón inventado', medio: 'Diario de prueba', titulo: 'Título inventado', enlace: `https://diario.prueba/${folio()}`,
    publicado: '2026-03-04', resumen: 'Resumen inventado: la calle se inunda cada invierno.', hogares: '1_a_10', gestion: 'enviada', ...c })
  const guardar = (p: Record<string, unknown>) => rpc<string>(plataforma, 'guardar_prensa', { p })
  const publico = async (codigo: string) => (await rpc<any[]>(visita, 'casos_prensa')).find((x) => x.codigo === codigo)
  it('se guarda oculta, se publica, se corrige y se quita', async () => {
    const n = nota(), codigo = await guardar(n)
    expect(await publico(codigo)).toBeUndefined()
    expect((await rpc<any[]>(plataforma, 'prensa')).find((x) => x.codigo === codigo)).toMatchObject({ ...n, visible: false })
    await sql.query(`update privado.casos_prensa set consultado = '2026-03-05' where codigo = $1`, [codigo])
    expect(await guardar({ ...n, codigo, visible: true })).toBe(codigo)
    expect(await publico(codigo)).toMatchObject({ consultado: '2026-03-05', lugar: 'Cantón inventado', nivel: 3 })
    await guardar({ ...n, codigo, visible: true, territorio: 'SV-SV-SUR', lugar: '', resumen: 'Resumen corregido después de leer otra vez la nota.' })
    const corregida = await publico(codigo)
    expect(corregida).toMatchObject({ territorio: 'SV-SV-SUR', nivel: 2, resumen: 'Resumen corregido después de leer otra vez la nota.' })
    expect(corregida.consultado > '2026-03-05').toBe(true)
    await guardar({ ...n, codigo, visible: false })
    expect(await publico(codigo)).toBeUndefined()
  })
  it('el punto se guarda a unos cien metros, se conserva al corregir el texto y se borra al cambiar de lugar', async () => {
    const sinDecirlo = nota({ visible: true }), n = { ...sinDecirlo, longitud: -88.701234, latitud: 13.698765 }, codigo = await guardar(n), punto = async () => { const { lon, lat } = await publico(codigo); return [lon, lat] }
    expect(await punto()).toEqual([-88.701, 13.699])
    await guardar({ ...sinDecirlo, codigo, resumen: 'Resumen corregido, pero la nota habla del mismo lugar.' })
    expect(await punto()).toEqual([-88.701, 13.699])
    await guardar({ ...sinDecirlo, codigo, lugar: 'Otro cantón inventado' })
    expect(await punto()).toEqual([null, null])
    await guardar({ ...n, codigo })
    await guardar({ ...n, codigo, longitud: null, latitud: null })
    expect(await punto()).toEqual([null, null])
    await expect(guardar(nota({ categoria: 'tierra', territorio: 'SV-SV-NORTE', lugar: '', longitud: -88.7, latitud: 13.6 }))).rejects.toThrow('ningún punto')
  })
  it('todo tema que admite marca tiene su color, y los sensibles no', async () => {
    const temas = await rpc<any[]>(visita, 'categorias'), conColor = TEMAS_NOTICIA.flatMap((t) => t.categorias)
    expect(conColor.toSorted()).toEqual(temas.filter((t) => !t.sensible && t.codigo !== 'otros').map((t) => t.codigo).toSorted())
  })
  it('explica qué falta', async () => {
    const repetida = nota()
    await guardar(repetida)
    for (const [cambio, mensaje] of [[{ resumen: 'Corto' }, 'resumen'], [{ enlace: 'http://diario.prueba/x' }, 'https'], [{ medio: '' }, 'medio'], [{ publicado: '2999-01-01' }, 'futura'], [{ publicado: null }, 'fecha'], [{ territorio: 'SV' }, 'lugar'],
      [{ categoria: 'tierra' }, 'municipio'], [{ codigo: 'PRE-00000000' }, 'No existe'], [{ enlace: repetida.enlace }, 'ya está registrada']] as const)
      await expect(guardar(nota(cambio)), JSON.stringify(cambio)).rejects.toThrow(mensaje)
  })
})

describe('capas de datos', () => {
  const D = 'SV-SV-NORTE-APASTEPEQUE', corregir = (i: string, valor: number | null, t = D, motivo = 'Valor inventado para la prueba') => rpc(plataforma, 'corregir_valor', { p_indicador: i, p_territorio: t, p_valor: valor, p_motivo: motivo })
  const valor = async (i: string, t = D) => (await rpc<any[]>(visita, 'valores_indicador', { p_indicador: i })).find((x) => x.territorio === t)?.valor
  const OTRO = 'SV-SV-NORTE-SANTA-CLARA', SIN = 'SV-CA-ESTE-VICTORIA'
  beforeAll(async () => {
    // Territorio, periodo y valor inventados: estas pruebas no dependen de los archivos de datos/capas.
    await sql.query('begin; delete from privado.valores; delete from privado.cuerpos_agua; commit')
    // Dos distritos con datos. Los demás del departamento, en cero, para que el departamento quede completo.
    await sql.query(`insert into privado.valores (indicador, territorio, periodo, valor) select i, codigo, 2024, 0 from privado.territorios, unnest('{poblacion,area_km2,sin_sanitario,viviendas_ocupadas}'::text[]) i
      where nivel = 3 and codigo like 'SV-SV-%' and codigo not in ($1, $2)`, [D, OTRO])
    await sql.query(`insert into privado.valores (indicador, territorio, periodo, valor) values ('poblacion', $1, 2020, 1), ('poblacion', $1, 2024, 1000), ('area_km2', $1, 2024, 10), ('sin_sanitario', $1, 2024, 20), ('viviendas_ocupadas', $1, 2024, 300),
      ('poblacion', $2, 2024, 3000), ('area_km2', $2, 2024, 10), ('sin_sanitario', $2, 2024, 40), ('viviendas_ocupadas', $2, 2024, 100), ('productores_maiz', 'SV-SV', 2025, 100)`, [D, OTRO])
    await sql.query(`insert into privado.cuerpos_agua values ('Laguna inventada', 'lago', 5)`)
    await sql.query(`insert into privado.orillas select 'Laguna inventada', unnest($1::text[])`, [[D, OTRO, SIN]])
  })
  it('usa el dato más reciente y calcula a partir de él', async () => {
    expect([await valor('poblacion'), await valor('densidad'), await valor('maiz_por_mil', 'SV-SV')]).toEqual([1000, 100, 25])
    expect((await rpc<any[]>(visita, 'indicadores')).find((x) => x.codigo === 'densidad')).toMatchObject({ calculado: true, periodo: 2024, nivel: 3, niveles: [1, 2, 3] })
  })
  it('un municipio y un departamento suman los conteos y promedian los porcentajes según las viviendas de cada distrito', async () => {
    expect([await valor('poblacion', 'SV-SV'), await valor('poblacion', 'SV-SV-NORTE'), await valor('densidad', 'SV-SV')]).toEqual([4000, 4000, 200])
    // (20% de 300 viviendas + 40% de 100) / 400 = 25%. El promedio simple, 30%, sería un error.
    expect(await valor('sin_sanitario', 'SV-SV')).toBe(25)
    const de = (t: string) => rpc<any[]>(visita, 'contexto', { p_territorio: t })
    expect((await de('SV-SV')).find((x) => x.indicador === 'sin_sanitario')).toEqual({ indicador: 'sin_sanitario', valor: 25, mediana: 25 })
    expect((await de('SV-SV')).map((x) => x.indicador)).toContain('productores_maiz')
  })
  it('si a un distrito le falta el dato, su municipio y su departamento quedan sin dato', async () => {
    await sql.query(`insert into privado.valores (indicador, territorio, periodo, valor) values ('escuelas', $1, 2024, 7)`, [D])
    expect([await valor('escuelas'), await valor('escuelas', 'SV-SV-NORTE'), await valor('escuelas', 'SV-SV')]).toEqual([7, undefined, undefined])
    // Las rutas de bus no se pueden sumar: una misma ruta pasa por varios distritos.
    await sql.query(`insert into privado.valores (indicador, territorio, periodo, valor) select 'rutas_bus', codigo, 2026, 2 from privado.territorios where nivel = 3 and codigo like 'SV-SV-%'`)
    expect(await valor('rutas_bus', 'SV-SV')).toBeUndefined()
  })
  it('cada promedio pesa con un conteo, y lo auxiliar no se publica', async () => {
    const malos = await sql.query(`select i.codigo from privado.indicadores i left join privado.indicadores p on p.codigo = i.peso where i.nivel = 3 and not i.calculado
      and ((left(i.unidad, 1) = '%' and i.agrega is distinct from 'promedio' and i.codigo <> 'via_pavimentada') or (i.agrega = 'promedio' and p.agrega is distinct from 'suma'))`)
    expect(malos.rows).toEqual([])
    const publicos = (await rpc<any[]>(visita, 'indicadores')).map((x) => x.codigo)
    expect(publicos).toContain('sin_sanitario')
    expect(publicos).not.toContain('viviendas_ocupadas')
  })
  it('las fórmulas usan los mismos datos y nunca dividen por cero', async () => {
    await sql.query(`insert into privado.valores (indicador, territorio, periodo, valor) values ('maiz_qq', 'SV-SV', 2025, 500), ('maiz_mz', 'SV-SV', 2025, 20), ('frijol_qq', 'SV-SV', 2025, 9), ('frijol_mz', 'SV-SV', 2025, 0)`)
    expect([await valor('rendimiento_maiz', 'SV-SV'), await valor('maiz_km2', 'SV-SV'), await valor('rendimiento_frijol', 'SV-SV')]).toEqual([25, 25, undefined])
    const sueltos = await sql.query('select codigo from privado.indicadores where calculado <> exists (select 1 from privado.formulas f where f.indicador = codigo)')
    expect(sueltos.rows).toEqual([])
  })
  it('al corregir un dato cambian el mapa, los cálculos, la comparación y la presión sobre el agua', async () => {
    const agua = async () => (await rpc<any[]>(visita, 'presion_agua'))[0]
    expect(await agua()).toMatchObject({ personas: 4000, densidad: 200, sin_sanitario: 35, recoleccion_basura: null, sin_dato: 1 })
    await corregir('poblacion', 5000)
    expect([await valor('poblacion'), await valor('densidad'), await valor('maiz_por_mil', 'SV-SV')]).toEqual([5000, 500, 12.5])
    expect((await rpc<any[]>(visita, 'contexto', { p_territorio: D })).find((x) => x.indicador === 'densidad')).toMatchObject({ indicador: 'densidad', valor: 500 })
    expect(await agua()).toMatchObject({ personas: 8000, densidad: 400, sin_sanitario: 27.5 })
    const b = (await sql.query(`select detalle from privado.bitacora where accion = 'corregir_valor' and objeto = $1 order by id desc limit 1`, [`poblacion ${D}`])).rows[0].detalle
    expect(b).toEqual({ antes: 1000, ahora: 5000, motivo: 'Valor inventado para la prueba' })
  })
  it('lo que no tiene dato no aparece como cero', async () => {
    expect(await valor('poblacion', SIN)).toBeUndefined()
    expect(await rpc(visita, 'contexto', { p_territorio: SIN })).toEqual([])
    expect(await rpc(visita, 'valores_indicador', { p_indicador: 'no_existe' })).toEqual([])
  })
  it('el mapa recibe en una sola consulta lo mismo que cada capa por separado, y lo que falta va vacío', async () => {
    const m = await rpc<{ indicadores: string[]; valores: Record<string, (number | null)[]> }>(visita, 'datos_mapa')
    expect(m.indicadores).toEqual((await rpc<any[]>(visita, 'indicadores')).map((i) => i.codigo))
    for (const [n, i] of m.indicadores.entries()) {
      const junto = Object.entries(m.valores).filter(([, v]) => v[n] !== null).map(([territorio, v]) => ({ territorio, valor: v[n] })).sort((a, b) => a.territorio.localeCompare(b.territorio, 'en'))
      expect(junto, i).toEqual((await rpc<any[]>(visita, 'valores_indicador', { p_indicador: i })).sort((a, b) => a.territorio.localeCompare(b.territorio, 'en')))
    }
    expect(m.valores[D]![m.indicadores.indexOf('maiz_por_mil')]).toBeNull()
    expect(m.valores[SIN]).toBeUndefined()
  })
  it.each([['un dato calculado', 'densidad', 5, D, 'calcula'], ['otro nivel de territorio', 'poblacion', 5, 'SV-SV', 'nivel'], ['más del 100 %', 'sin_sanitario', 101, D, 'fuera'], ['un valor negativo', 'poblacion', -1, D, 'fuera'], ['nada', 'poblacion', null, D, 'Escriba']] as const)(
    'no acepta %s', async (_n, i, v, t, mensaje) => { await expect(corregir(i, v, t)).rejects.toThrow(mensaje) })
  it('pide de dónde sale el dato', async () => { await expect(corregir('poblacion', 5, D, 'porque sí')).rejects.toThrow('de dónde') })
})

describe('historia', () => {
  const hecho = (c: Record<string, unknown> = {}) => ({ nombre: 'Caserío inventado', desde: '1981-05-02', hasta: '1981-05-04', territorio: 'SV-SV-NORTE-APASTEPEQUE', lugar: 'Cantón inventado', resumen: 'Resumen inventado.', atribucion: '', nota: '',
    fuentes: [{ fuente: 'procuraduria', minimo: 10, maximo: 20, detalle: 'entre 10 y 20' }, { fuente: 'comision_verdad', minimo: 15, maximo: null, detalle: 'al menos 15' }], ...c })
  const guardar = (p: Record<string, unknown>) => rpc<string>(plataforma, 'guardar_hecho', { p })
  const publico = async (codigo: string) => (await rpc(visita, 'historia')).hechos.find((x: any) => x.codigo === codigo)
  it('se guarda oculto, se publica con todas sus fuentes, se corrige y se quita', async () => {
    const codigo = await guardar(hecho())
    expect(await publico(codigo)).toBeUndefined()
    await guardar(hecho({ codigo, visible: true }))
    const h = await publico(codigo)
    expect(h).toMatchObject({ precision: 'distrito', desde: '1981-05-02', fuentes: [{ fuente: 'comision_verdad', minimo: 15, maximo: null }, { fuente: 'procuraduria', minimo: 10, maximo: 20 }] })
    expect(h.visible).toBeUndefined()
    await sql.query('update privado.hechos set lon = -88.7, lat = 13.7 where codigo = $1', [codigo])
    expect((await publico(codigo)).precision).toBe('lugar')
    await guardar(hecho({ codigo, visible: true, territorio: 'SV-CA' }))
    expect(await publico(codigo)).toMatchObject({ precision: 'departamento', lon: null })
    await guardar(hecho({ codigo, visible: false }))
    expect(await publico(codigo)).toBeUndefined()
  })
  it('explica qué falta', async () => {
    for (const [cambio, mensaje] of [[{ nombre: '' }, 'nombre'], [{ desde: '1995-01-01', hasta: '1995-01-01' }, '1992'], [{ desde: '' }, 'fecha'], [{ hasta: '1981-01-01' }, 'fecha final'], [{ territorio: 'SV' }, 'lugar'], [{ fuentes: [] }, 'fuente'],
      [{ fuentes: [{ fuente: 'inventada' }] }, 'fuente'], [{ fuentes: [{ fuente: 'procuraduria', minimo: 9, maximo: 3 }] }, 'cifra mayor'], [{ codigo: 'no-existe-1981' }, 'No existe'], [{ resumen: 'Contacto: 7123-4567' }, 'teléfono']] as const)
      await expect(guardar(hecho(cambio)), JSON.stringify(cambio)).rejects.toThrow(mensaje)
  })
  it('se puede agregar un informe y citarlo', async () => {
    const fuente = await rpc<string>(plataforma, 'guardar_fuente_historica', { p_nombre: 'Informe inventado (1990)', p_enlace: 'https://informe.prueba/1', p_respaldo: 2 })
    const codigo = await guardar(hecho({ visible: true, fuentes: [{ fuente, minimo: 3, maximo: 3 }] }))
    expect((await publico(codigo)).fuentes).toEqual([{ fuente, minimo: 3, maximo: 3, detalle: '' }])
    await expect(rpc(plataforma, 'guardar_fuente_historica', { p_nombre: 'Informe inventado', p_enlace: 'javascript:alert(1)', p_respaldo: 1 })).rejects.toThrow('https')
  })
})

describe('casos ambientales', () => {
  const caso = (c: Record<string, unknown> = {}) => ({ nombre: 'Río inventado', tipo: 'vertidos', estado: 'abierto', desde: 2020, territorio: 'SV-SV-NORTE-APASTEPEQUE', lugar: 'Río inventado', resumen: 'Resumen inventado de lo que afirma la fuente.', situacion: '', nota: '',
    fuentes: [{ nombre: 'Medio de prueba', titulo: 'Nota uno', enlace: 'https://diario.prueba/1', publicado: '2026-01-02' }, { nombre: 'Universidad de prueba', titulo: 'Estudio', enlace: 'https://estudio.prueba/2', publicado: null }], ...c })
  const guardar = (p: Record<string, unknown>) => rpc<string>(plataforma, 'guardar_ambiental', { p })
  const publico = async (codigo: string) => (await rpc<any[]>(visita, 'ambiente')).find((x) => x.codigo === codigo)
  it('se guarda oculto, se publica con sus fuentes en orden, se corrige y se quita', async () => {
    const codigo = await guardar(caso())
    expect(await publico(codigo)).toBeUndefined()
    await guardar(caso({ codigo, visible: true }))
    const c = await publico(codigo)
    expect(c).toMatchObject({ precision: 'distrito', desde: 2020, fuentes: [{ titulo: 'Nota uno', publicado: '2026-01-02' }, { titulo: 'Estudio', publicado: null }] })
    expect(c.visible).toBeUndefined()
    await sql.query('update privado.ambientales set lon = -88.7, lat = 13.7 where codigo = $1', [codigo])
    expect((await publico(codigo)).precision).toBe('lugar')
    // Al cambiar de territorio, el punto anterior ya no vale.
    await guardar(caso({ codigo, visible: true, territorio: 'SV-CA' }))
    expect(await publico(codigo)).toMatchObject({ precision: 'departamento', lon: null, lat: null })
    await guardar(caso({ codigo, visible: false }))
    expect(await publico(codigo)).toBeUndefined()
  })
  it('explica qué falta', async () => {
    const f = caso().fuentes[0]!
    for (const [cambio, mensaje] of [[{ nombre: '' }, 'nombre'], [{ resumen: 'corto' }, 'resumen'], [{ tipo: 'otro' }, 'tipo'], [{ estado: '' }, 'estado'], [{ territorio: 'SV' }, 'lugar'], [{ fuentes: [] }, 'fuente'], [{ fuentes: [{ ...f, enlace: 'javascript:alert(1)' }] }, 'https'], [{ fuentes: [{ ...f, titulo: '' }] }, 'título'],
      [{ codigo: 'no-existe' }, 'No existe'], [{ resumen: 'Para más información escriba a persona@correo.org hoy.' }, 'correo'], [{ situacion: 'Contacto: 7123-4567' }, 'teléfono']] as const)
      await expect(guardar(caso(cambio)), JSON.stringify(cambio)).rejects.toThrow(mensaje)
  })
  it('un punto fuera del país no entra ni directo en la base', async () => {
    await expect(sql.query(`insert into privado.ambientales (codigo, nombre, tipo, territorio, resumen, lon, lat) values ('fuera', 'Fuera', 'agua', 'SV-SV', 'Resumen inventado para la prueba.', -80, 10)`)).rejects.toThrow('check')
  })
})

describe('estudios', () => {
  const guardar = (p: Record<string, unknown>) => rpc<string>(plataforma, 'guardar_estudio', { p })
  const publico = async (codigo: string) => (await rpc<any[]>(visita, 'estudios')).find((x) => x.codigo === codigo)
  const estudio = (c: Record<string, unknown> = {}) => ({ autores: 'Autora Inventada y Autor Inventado', anio: '2020', titulo: 'Estudio inventado del agua', publicado_en: 'Revista de prueba', tipo: 'articulo', enlace: `https://revista.prueba/${folio()}`, abierto: true, resumen: 'Resumen inventado de lo que encontró el estudio.', casos: [], ...c })
  const caso = (visible: boolean, codigo?: string) => rpc<string>(plataforma, 'guardar_ambiental', { p: { codigo, visible, nombre: 'Laguna inventada', tipo: 'agua', estado: 'abierto', territorio: 'SV-SV', resumen: 'Resumen inventado de lo que afirma la fuente.', fuentes: [{ nombre: 'Medio de prueba', titulo: 'Nota', enlace: 'https://diario.prueba/9' }] } })
  it('se guarda oculto, se publica, se corrige y se quita', async () => {
    const e = estudio(), codigo = await guardar(e)
    expect(await publico(codigo)).toBeUndefined()
    await guardar({ ...e, codigo, visible: true })
    expect(await publico(codigo)).toMatchObject({ anio: 2020, abierto: true, casos: [] })
    expect((await publico(codigo)).visible).toBeUndefined()
    await guardar({ ...e, codigo, visible: false })
    expect(await publico(codigo)).toBeUndefined()
  })
  it('un caso sin publicar no se delata por sus estudios', async () => {
    const oculto = await caso(false), abierto = await caso(true)
    const solo = await guardar(estudio()), solito = estudio({ codigo: solo, visible: true, casos: [oculto] })
    await guardar(solito)
    expect(await publico(solo)).toBeUndefined()
    await guardar({ ...solito, casos: [oculto, abierto] })
    expect((await publico(solo)).casos).toEqual([abierto])
    await caso(true, oculto)
    expect((await publico(solo)).casos).toEqual([oculto, abierto].sort())
  })
  it('explica qué falta', async () => {
    const e = estudio(); await guardar(e)
    for (const [cambio, mensaje] of [[{ autores: '' }, 'quiénes'], [{ anio: '20' }, 'año'], [{ titulo: '' }, 'título'], [{ publicado_en: '' }, 'publicó'], [{ tipo: 'blog' }, 'tipo'], [{ enlace: 'javascript:alert(1)' }, 'https'], [{ enlace: e.enlace }, 'Ya hay'], [{ resumen: 'corto' }, 'resumen'],
      [{ casos: ['no-existe'] }, 'no existe'], [{ casos: null }, 'casos'], [{ codigo: 'no-existe' }, 'No existe'], [{ resumen: 'Para más datos escriba a persona@correo.org hoy.' }, 'correo']] as const)
      await expect(guardar(estudio(cambio)), JSON.stringify(cambio)).rejects.toThrow(mensaje)
  })
})

describe('transporte y satélite', () => {
  it('las rutas se cargan en los tres niveles y nunca se suman; la flota solo por departamento', async () => {
    const poner = (i: string, t: string, v: number) => sql.query('insert into privado.valores (indicador, territorio, periodo, valor) values ($1, $2, 2026, $3)', [i, t, v])
    for (const [t, v] of [['SV-UN-SUR-CONCHAGUA', 5], ['SV-UN-SUR-LA-UNION', 4], ['SV-UN-SUR', 6], ['SV-UN', 7]] as const) await poner('rutas_bus', t, v)
    const rutas = new Map((await rpc<any[]>(visita, 'valores_indicador', { p_indicador: 'rutas_bus' })).map((x) => [x.territorio, x.valor]))
    expect(['SV-UN-SUR-CONCHAGUA', 'SV-UN-SUR', 'SV-UN'].map((t) => rutas.get(t))).toEqual([5, 6, 7])
    await expect(poner('rutas_bus', 'SV', 9)).rejects.toThrow('nivel')
    await expect(poner('flota', 'SV-UN-SUR', 9)).rejects.toThrow('nivel')
    await expect(poner('flota_tasa', 'SV-UN', 9)).rejects.toThrow('calcula')
  })
  it('los porcentajes de árboles salen de las hectáreas sumadas, también por municipio', async () => {
    const [a, b] = ['SV-SS-OESTE-APOPA', 'SV-SS-OESTE-NEJAPA'], hoy = async (i: string, t: string) => (await rpc<any[]>(visita, 'valores_indicador', { p_indicador: i })).find((x) => x.territorio === t)?.valor
    await sql.query(`insert into privado.valores (indicador, territorio, periodo, valor) select i, t, p, v from (values ('area_km2', $1, 2024, 10), ('area_km2', $2, 2024, 30), ('arboles_ha', $1, 2021, 500), ('arboles_ha', $2, 2021, 300), ('arboles2000_ha', $1, 2000, 400), ('arboles2000_ha', $2, 2000, 0), ('perdida_ha', $1, 2025, 100), ('perdida_ha', $2, 2025, 0)) x(i, t, p, v)
      on conflict (indicador, territorio, periodo) do update set valor = excluded.valor`, [a, b])
    expect([await hoy('arboles_pct', a), await hoy('perdida_pct', a), await hoy('perdida_pct', b)]).toEqual([50, 25, undefined])
    expect(await hoy('arboles_pct', 'SV-SS-OESTE')).toBeCloseTo(20, 1)
    expect((await rpc<any[]>(visita, 'indicadores')).map((x) => x.codigo)).not.toContain('arboles2000_ha')
  })
})

describe('solicitudes sobre datos', () => {
  it('quien ofrece ayuda deja un contacto y no gasta el cupo de quien pide una corrección', async () => {
    const usados = async () => (await sql.query(`select accion, sum(veces)::int n from privado.uso where accion in ('solicitud', 'colaborar') group by 1`)).rows as { accion: string; n: number }[]
    await expect(rpc(visita, 'enviar_solicitud', { p_tipo: 'colaborar', p_mensaje: 'Puedo ayudar con los mapas.' })).rejects.toThrow('correo o un teléfono')
    const antes = (await usados()).find((x) => x.accion === 'solicitud')?.n
    await rpc(visita, 'enviar_solicitud', { p_tipo: 'colaborar', p_mensaje: 'Puedo ayudar con los mapas.', p_contacto: 'x@y.org' })
    expect((await usados()).find((x) => x.accion === 'solicitud')?.n).toBe(antes)
    expect((await rpc<any[]>(plataforma, 'solicitudes')).find((x) => x.tipo === 'colaborar')).toMatchObject({ contacto: 'x@y.org' })
  })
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
