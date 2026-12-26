import { afterAll, describe, expect, it } from 'vitest'
import { recordador } from '../../servidor/nucleo.ts'
import { acceder, activarFactor, anonimo, cerrar, claveNueva, cliente, codigoDeAcceso, correoNuevo, cuenta, entorno, fallo, idDe, pedir, rpc, sql, totp } from './ayuda.ts'

afterAll(cerrar)
const visita = cliente()

describe('contraseñas', () => {
  it.each([['corta', 'abc123'], ['sin números', 'soloLetrasMuyLargas'], ['sin letras', '1234567890123']])('rechaza una contraseña %s', async (_n, clave) =>
    expect(await fallo(visita, 'cuenta/crear', { correo: correoNuevo(), clave, codigo: 'X' })).toMatchObject({ status: 400, hint: 'clave_debil' }))
  it('sin un código vigente no se crea ninguna cuenta', async () => {
    const correo = correoNuevo()
    expect(await fallo(visita, 'cuenta/crear', { correo, clave: claveNueva(), codigo: 'ABCDE-ABCDE-ABCDE-ABCDE' })).toMatchObject({ status: 400, hint: 'codigo' })
    expect((await sql.query('select 1 from cuentas.usuarios where correo = $1', [correo])).rows).toEqual([])
  })
  it('la base nunca ve ni guarda la contraseña', async () => {
    const correo = correoNuevo(), clave = claveNueva(), visto: unknown[] = []
    await sql.query('insert into cuentas.usuarios (correo) values ($1)', [correo])
    const espia = { ...entorno, consultar: (f: any, v: any) => { visto.push(...v); return entorno.consultar(f, v) } }
    expect((await pedir(visita, 'cuenta/crear', { correo, clave, codigo: await codigoDeAcceso(correo) }, {}, espia)).status).toBe(200)
    expect(JSON.stringify(visto)).not.toContain(clave)
    expect((await sql.query('select clave from cuentas.usuarios where correo = $1', [correo])).rows[0].clave).toMatch(/^\$2a\$10\$/)
  })
  it('entrar funciona, y una cuenta inexistente responde igual que una contraseña equivocada', async () => {
    const correo = correoNuevo(), clave = claveNueva()
    await cuenta(false, correo, clave)
    await acceder('entrar', { correo: ` ${correo.toUpperCase()} `, clave })
    const mal = await pedir(visita, 'cuenta/entrar', { correo, clave: claveNueva() }), nadie = await pedir(visita, 'cuenta/entrar', { correo: correoNuevo(), clave })
    expect(mal.status).toBe(401)
    expect(nadie.cuerpo).toEqual(mal.cuerpo)
    expect(nadie.status).toBe(mal.status)
  })
  it('al undécimo intento se bloquea, aunque la contraseña sea correcta', async () => {
    const correo = correoNuevo(), clave = claveNueva()
    await cuenta(false, correo, clave)
    for (let i = 0; i < 10; i++) expect((await fallo(visita, 'cuenta/entrar', { correo, clave: 'x' }))?.status).toBe(401)
    expect((await fallo(visita, 'cuenta/entrar', { correo, clave }))?.status).toBe(429)
  })
  it('un código de acceso cambia la contraseña, cierra las sesiones y sirve una sola vez', async () => {
    const correo = correoNuevo(), vieja = claveNueva(), nueva = claveNueva()
    const c = await cuenta(true, correo, vieja), codigo = await codigoDeAcceso(correo)
    expect((await fallo(visita, 'cuenta/crear', { correo: correoNuevo(), clave: nueva, codigo }))?.status, 'con otro correo').toBe(400)
    const n = await acceder('crear', { correo, clave: nueva, codigo })
    expect((await fallo(c, 'mi_sesion'))?.status).toBe(401)
    expect((await fallo(visita, 'cuenta/entrar', { correo, clave: vieja }))?.status).toBe(401)
    expect((await fallo(visita, 'cuenta/crear', { correo, clave: nueva, codigo }))?.status).toBe(400)
    expect(await rpc(n, 'cuenta/factor'), 'conserva el segundo factor').toEqual({ activo: true })
    const sin = await acceder('crear', { correo, clave: nueva, codigo: await codigoDeAcceso(correo, true) })
    expect(await rpc(sin, 'cuenta/factor'), 'salvo que se pida quitarlo').toMatchObject({ activo: false })
  })
})

describe('segundo factor', () => {
  it('calcula los códigos del estándar RFC 6238', async () => {
    for (const [segundos, codigo] of [[59, '287082'], [1111111109, '081804'], [1111111111, '050471'], [1234567890, '005924'], [2000000000, '279037'], [20000000000, '353130']] as const)
      expect((await sql.query(`select cuentas.codigo_temporal('12345678901234567890'::bytea, $1) c`, [Math.floor(segundos / 30)])).rows[0].c).toBe(codigo)
    expect((await sql.query(`select cuentas.base32('12345678901234567890'::bytea) b`)).rows[0].b).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ')
  })
  it('el secreto se guarda cifrado y no se vuelve a mostrar', async () => {
    const c = await cuenta(false), secreto = await activarFactor(c)
    const id = await idDe(c)
    const { factor } = (await sql.query('select factor from cuentas.usuarios where id = $1', [id])).rows[0]
    expect(factor.toString('latin1')).not.toContain(secreto)
    await expect(sql.query(`select extensions.pgp_sym_decrypt_bytea(factor, 'otra llave') from cuentas.usuarios where id = $1`, [id])).rejects.toThrow()
    expect(await rpc(c, 'cuenta/factor')).toEqual({ activo: true })
  })
  it('un código sirve una sola vez y la ficha anterior deja de servir', async () => {
    const correo = correoNuevo(), clave = claveNueva(), c = await cuenta(false, correo, clave)
    const { secreto } = await rpc(c, 'cuenta/factor'), antes = cliente(c.ficha), codigo = totp(secreto)
    await acceder('confirmar', { codigo }, c)
    expect((await rpc(c, 'mi_sesion')).segundo_factor).toBe(true)
    expect((await fallo(antes, 'mi_sesion'))?.status).toBe(401)
    const otra = await acceder('entrar', { correo, clave })
    expect((await rpc(otra, 'mi_sesion')).segundo_factor).toBe(false)
    expect((await fallo(otra, 'cuenta/confirmar', { codigo }))?.status).toBe(401)
    await acceder('confirmar', { codigo: totp(secreto, Date.now() + 30_000) }, otra)
  })
  it('se bloquea al adivinar', async () => {
    const c = await cuenta(false), { secreto } = await rpc(c, 'cuenta/factor')
    const malo = totp(secreto) === '000000' ? '111111' : '000000'
    for (let i = 0; i < 10; i++) expect((await fallo(c, 'cuenta/confirmar', { codigo: malo }))?.status).toBe(401)
    expect((await fallo(c, 'cuenta/confirmar', { codigo: totp(secreto) }))?.status).toBe(429)
  })
  it('quien recolecta no puede activarlo', async () => expect((await fallo(await anonimo(), 'cuenta/factor'))?.status).toBe(403))
})

describe('sesiones', () => {
  it('salir la termina en el servidor', async () => {
    const c = await cuenta(false)
    await rpc(c, 'cuenta/salir')
    expect((await fallo(c, 'mi_sesion'))?.status).toBe(401)
  })
  it('vence sin uso, se renueva al trabajar y nunca pasa del tope', async () => {
    const c = await cuenta(false), poner = (vence: string, tope: string) => sql.query(`update cuentas.sesiones set vence = now() + $2::interval, tope = now() + $3::interval where huella = cuentas.huella_ficha($1)`, [c.ficha, vence, tope])
    const minutos = async () => Number((await sql.query('select extract(epoch from vence - now()) / 60 m from cuentas.sesiones where huella = cuentas.huella_ficha($1)', [c.ficha])).rows[0].m)
    await poner('10 minutes', '5 hours'); await rpc(c, 'mi_sesion')
    expect(await minutos()).toBeGreaterThan(55)
    await poner('10 minutes', '20 minutes'); await rpc(c, 'mi_sesion')
    expect(await minutos()).toBeLessThan(21)
    await poner('-1 minute', '5 hours')
    expect((await fallo(c, 'mi_sesion'))?.status).toBe(401)
  })
  it('la base solo guarda la huella de la ficha', async () => {
    const c = await cuenta(false)
    expect((await sql.query('select s::text t from cuentas.sesiones s')).rows.some((r) => r.t.includes(c.ficha))).toBe(false)
  })
})

describe('la puerta', () => {
  it.each([
    ['una función que no existe', 'borrar_todo', {}, 404], ['una función interna', 'mantenimiento', {}, 404], ['un dato que sobra', 'gestiones_publicas', { p_codigo: 'X', otro: 1 }, 400],
    ['un dato que falta', 'gestiones_publicas', {}, 400], ['una lista en lugar de datos', 'mapa_publico', [], 400],
  ])('rechaza %s', async (_n, f, datos, estado) => expect((await pedir(visita, f, datos)).status).toBe(estado))
  it('un nombre con SQL no llega a la base', async () => {
    for (const f of ['mapa_publico();drop table x', 'mapa_publico%27', '..%2Fx', 'privado.reportes', 'cuenta/borrar', 'mapa_publico/otro']) expect((await pedir(visita, f)).status).toBe(404)
    await expect(entorno.consultar('llamar', [null, `mapa_publico() t; drop schema privado cascade; --`, '{}'])).rejects.toMatchObject({ code: 'PT404' })
  })
  it('un texto con SQL se trata como texto', async () => {
    expect(await rpc(visita, 'gestiones_publicas', { p_codigo: `x' or 1=1; drop schema privado cascade; --` })).toEqual([])
    expect((await sql.query(`select to_regclass('privado.reportes') is not null existe`)).rows[0].existe).toBe(true)
  })
  it('un dato con otra forma se rechaza sin mostrar detalles de la base', async () => {
    const c = await cuenta()
    const r = await pedir(c, 'bandeja', { p_organizacion: 'no-es-un-id' })
    expect(r).toMatchObject({ status: 400, cuerpo: { mensaje: 'Revise los datos e intente de nuevo.', pista: 'dato_invalido' } })
    expect((await pedir(visita, 'mapa_publico', {}, { body: '{mal' })).status).toBe(400)
  })
  it('un fallo inesperado no revela nada', async () => {
    const roto = { ...entorno, consultar: async () => { throw Object.assign(new Error('relation "privado.x" does not exist'), { code: '42P01' }) } }
    expect(await pedir(visita, 'mapa_publico', {}, {}, roto)).toMatchObject({ status: 500, cuerpo: { mensaje: 'El servicio no respondió. Intente más tarde.', pista: null } })
  })
  it('exige método, formato, origen y tamaño', async () => {
    expect((await pedir(visita, 'mapa_publico', {}, { method: 'GET', body: null })).status).toBe(405)
    expect((await pedir(visita, 'mapa_publico', {}, { headers: { 'Content-Type': 'text/plain' } })).status).toBe(415)
    expect((await pedir(visita, 'mapa_publico', {}, { headers: { 'Content-Type': 'application/json', Origin: 'https://otro.sitio' } })).status).toBe(403)
    expect((await pedir(visita, 'enviar_solicitud', { p_mensaje: 'x'.repeat(800_000) })).status).toBe(413)
  })
  it('frena por dirección, con un límite aparte para las cuentas', async () => {
    const vistos: string[] = [], e = { ...entorno, permitir: async (q: string, t: string) => { vistos.push(`${q} ${t}`); return t === 'general' } }
    const con = { headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.7' } }
    expect((await pedir(visita, 'cuenta/entrar', {}, con, e)).status).toBe(429)
    expect((await pedir(visita, 'mapa_publico', {}, con, e)).status).toBe(200)
    expect(vistos).toEqual(['192.0.2.7 cuenta', '192.0.2.7 general'])
  })
  it('lo público se recuerda un momento, y nada más', async () => {
    let veces = 0
    const e = { ...entorno, consultar: (f: any, v: any) => { veces++; return entorno.consultar(f, v) } }
    const pide = (r: ReturnType<typeof recordador>, accion: string, ficha = '') => r(new Request(`https://x.prueba/api/${accion}`, { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ficha}` } }), () => e)
    const r = recordador(60_000)
    const cuerpos = [await (await pide(r, 'mapa_publico')).text(), await (await pide(r, 'mapa_publico')).text()]
    expect([veces, cuerpos[0] === cuerpos[1]]).toEqual([1, true])
    const c = await cuenta(false)
    await pide(r, 'mi_sesion', c.ficha!)
    expect((await pide(r, 'mi_sesion')).status).toBe(401)
    expect(veces).toBe(3)
    // Con sesión no se usa lo recordado; y cada pregunta distinta se recuerda aparte.
    await pide(r, 'mapa_publico', c.ficha!)
    expect(veces).toBe(4)
    const capa = async (i: string) => (await (await r(new Request('https://x.prueba/api/valores_indicador', { method: 'POST', body: JSON.stringify({ p_indicador: i }), headers: { 'Content-Type': 'application/json' } }), () => e)).json())
    const una = await capa('no_existe'); await capa('no_existe'); await capa('tampoco')
    expect([una, veces]).toEqual([[], 6])
    const sin = recordador(0)
    await pide(sin, 'mapa_publico'); await new Promise((x) => setTimeout(x, 2)); await pide(sin, 'mapa_publico')
    expect(veces).toBe(8)
  })
  it('las respuestas no se guardan en caché', async () => expect((await pedir(visita, 'mapa_publico')).cabeceras.get('Cache-Control')).toBe('no-store'))
})
