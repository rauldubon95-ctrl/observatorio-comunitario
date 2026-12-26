import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { cerrar, sinBarreras, sql, totp, vigilar } from './ayuda.ts'

const marca = randomBytes(3).toString('hex')
const CLAVE = randomBytes(9).toString('hex')
const CONTRASENA = `Aa1${randomBytes(12).toString('hex')}`
let plataforma: Page, admin: Page, segunda: Page, telefono: Page, secretoAdmin: string
const problemas: string[] = []

async function abrir(navegador: Browser, opciones = {}) {
  const c = await navegador.newContext({ permissions: ['clipboard-read', 'clipboard-write'], ...opciones })
  const p = await c.newPage()
  vigilar(p, problemas)
  return p
}
async function crearCuenta(p: Page, correo: string, enlace: string) {
  await p.goto(enlace)
  await p.getByLabel('Correo institucional').fill(correo)
  await p.getByLabel('Contraseña').fill(CONTRASENA)
  await p.getByRole('button', { name: 'Crear cuenta' }).click()
}
async function segundoFactor(p: Page) {
  const secreto = await p.getByTestId('secreto').innerText()
  await expect.poll(() => p.getByAltText('Código QR para la aplicación de códigos').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
  await p.getByLabel('Código de 6 números').fill(totp(secreto))
  await p.getByRole('button', { name: 'Confirmar' }).click()
  return secreto
}
async function entrarConInvitacion(p: Page, enlace: string, nombre: string) {
  await crearCuenta(p, `${nombre.toLowerCase().replaceAll(' ', '.')}.${marca}@ejemplo.org`, enlace)
  await p.getByLabel('Su nombre').fill(nombre)
  await p.getByRole('button', { name: 'Unirme a la organización' }).click()
  return segundoFactor(p)
}
async function invitar(p: Page, etiqueta: string, rol?: string) {
  if (rol) await p.getByLabel('Qué hará').selectOption(rol)
  await p.getByLabel('Etiqueta').fill(etiqueta)
  await p.getByRole('button', { name: 'Crear invitación' }).click()
  return p.getByTestId('enlace').innerText()
}
async function llenar(p: Page, tema: string, texto: string) {
  await p.getByRole('radio', { name: tema }).check()
  await p.getByLabel('Departamento').selectOption({ label: 'San Vicente' })
  await p.getByLabel('Municipio').selectOption({ label: 'San Vicente Norte' })
  await p.getByLabel('Distrito (opcional)').selectOption({ label: 'Apastepeque' })
  await p.getByRole('radio', { name: 'Más de un año' }).check()
  await p.getByRole('radio', { name: '11 a 50 hogares' }).check()
  await p.getByRole('radio', { name: 'Sí', exact: true }).first().check()
  await p.getByLabel('Describa el problema').fill(texto)
}

test.describe.configure({ mode: 'serial' })
test.beforeAll(async ({ browser }) => {
  await sql.query('delete from privado.publicaciones; delete from privado.casos_prensa')
  ;[plataforma, admin, segunda] = await Promise.all([abrir(browser), abrir(browser), abrir(browser)])
  telefono = await abrir(browser, { viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true })
})
test.afterAll(cerrar)

test('la plataforma agrega una organización e invita a quien la administra', async () => {
  const correo = `plataforma.${marca}@ejemplo.org`
  const codigo = (await sql.query('select privado.nombrar_superadministrador($1) c', [correo])).rows[0].c
  await crearCuenta(plataforma, correo, `/organizaciones#${codigo}`)
  await expect(plataforma.getByRole('heading', { name: 'Proteja su cuenta' })).toBeVisible()
  await sinBarreras(plataforma)
  await segundoFactor(plataforma)
  await plataforma.getByLabel('Nombre').fill(`ADESCO de prueba ${marca}`)
  await plataforma.getByLabel('Tipo').selectOption('adesco')
  await plataforma.getByLabel('Correo institucional').fill('adesco@ejemplo.org')
  await plataforma.getByRole('button', { name: 'Agregar organización' }).click()
  const enlace = await invitar(plataforma, 'Presidencia')
  await sinBarreras(plataforma)
  secretoAdmin = await entrarConInvitacion(admin, enlace, 'Persona Administradora')
  await expect(admin.getByRole('heading', { name: `ADESCO de prueba ${marca}` })).toBeVisible()
})

test('quien administra crea un levantamiento y arma su equipo', async () => {
  await admin.getByRole('button', { name: 'Levantamientos' }).click()
  await admin.getByRole('button', { name: 'Nuevo levantamiento' }).click()
  await admin.getByLabel('Nombre').fill('Diagnóstico comunitario')
  await admin.getByRole('checkbox', { name: 'Agua y saneamiento' }).check()
  await admin.getByRole('checkbox', { name: 'Conflicto de tierra o desalojo' }).check()
  await admin.getByRole('button', { name: 'Agregar pregunta' }).click()
  await admin.getByLabel('Pregunta 1').fill('¿Cuál es su teléfono?')
  await admin.getByRole('button', { name: 'Guardar levantamiento' }).click()
  await expect(admin.getByRole('alert')).toContainText('pide un dato personal')
  await admin.getByLabel('Pregunta 1').fill('¿De dónde traen agua?')
  await admin.getByLabel('Tipo de respuesta').selectOption('opcion')
  await admin.getByLabel('Opciones, una por línea').fill('Pipa\nRío\nVecinos')
  await sinBarreras(admin)
  await admin.getByRole('button', { name: 'Guardar levantamiento' }).click()
  await expect(admin.getByText('2 temas, 1 preguntas propias')).toBeVisible()
  await admin.getByRole('button', { name: 'Equipo' }).click()
  const revisa = await invitar(admin, 'Segunda revisión', 'moderador')
  await entrarConInvitacion(segunda, revisa, 'Persona Revisora')
  await admin.getByRole('button', { name: 'Hacer otra invitación' }).click()
  const recolecta = await invitar(admin, 'Recolector 1', 'recolector')
  await sinBarreras(admin)

  await telefono.goto(recolecta)
  await sinBarreras(telefono)
  await telefono.getByLabel('Cree una clave para este teléfono').fill(CLAVE)
  await telefono.getByLabel('Escriba la clave otra vez').fill(CLAVE)
  await telefono.getByRole('checkbox').check()
  await telefono.getByRole('button', { name: 'Unirme' }).click()
  await expect(telefono.getByRole('heading', { name: 'Diagnóstico comunitario' })).toBeVisible()
  expect(telefono.url()).not.toContain('#')
})

test('se registra sin señal y se envía al recuperarla', async () => {
  await telefono.evaluate(() => navigator.serviceWorker.ready)
  await telefono.context().setOffline(true)
  await telefono.reload()
  await telefono.getByLabel('Clave de este teléfono').fill('clave-equivocada')
  await telefono.getByRole('button', { name: 'Abrir' }).click()
  await expect(telefono.getByRole('alert')).toContainText('Quedan 9 intentos')
  await telefono.getByLabel('Clave de este teléfono').fill(CLAVE)
  await telefono.getByRole('button', { name: 'Abrir' }).click()
  await telefono.getByRole('button', { name: 'Nuevo reporte' }).click()

  await llenar(telefono, 'Agua y saneamiento', 'El pozo está seco. Llamen al 7123-4567 para verlo.')
  await expect(telefono.getByText('Parece que escribió un número de teléfono')).toBeVisible()
  await expect(telefono.getByRole('button', { name: 'Guardar y enviar' })).toBeDisabled()
  await telefono.getByLabel('Describa el problema').fill('El pozo comunitario está seco y las familias compran agua en pipa.')
  await telefono.getByRole('radio', { name: 'Pipa' }).check()
  await telefono.getByLabel('Foto del problema').setInputFiles('pruebas/recorrido/foto-con-ubicacion.jpg')
  await expect(telefono.getByText('Foto lista, sin fecha ni ubicación ocultas.')).toBeVisible()
  await sinBarreras(telefono)
  await telefono.getByRole('button', { name: 'Guardar y enviar' }).click()
  await expect(telefono.getByText('Guardado, falta enviar')).toBeVisible()

  // Lo guardado en el teléfono no se puede leer sin la clave.
  const crudo = await telefono.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((r) => { const p = indexedDB.open('observatorio'); p.onsuccess = () => r(p.result) })
    const todo = await new Promise<any[]>((r) => { const p = db.transaction('kv').objectStore('kv').getAll(); p.onsuccess = () => r(p.result) })
    db.close()
    return todo.map((v) => (v?.datos ? new TextDecoder('latin1').decode(v.datos) : JSON.stringify(v))).join() + JSON.stringify(localStorage) + JSON.stringify(sessionStorage)
  })
  expect(crudo).not.toMatch(/pozo|Agua|access_token/)

  await telefono.context().setOffline(false)
  await telefono.getByRole('button', { name: 'Actualizar' }).click()
  await expect(telefono.getByText('En revisión')).toBeVisible()
  const f = (await sql.query(`select foto from privado.reportes where descripcion like 'El pozo comunitario está seco y las familias%'`)).rows.map((r) => r.foto?.toString('latin1') ?? '').join()
  expect(f).toContain('JFIF')
  expect(f).not.toMatch(/Exif|GPS/)
})

test('se devuelve, se corrige y se publica sin punto exacto', async ({ browser }) => {
  await admin.getByRole('button', { name: 'Por revisar' }).click()
  await admin.getByRole('button', { name: 'Revisar', exact: true }).click()
  await admin.getByLabel('Nota para quien lo recolectó').fill('Aclare desde cuándo ocurre.')
  await admin.getByRole('button', { name: 'Devolver para corregir' }).click()
  await telefono.getByRole('button', { name: 'Actualizar' }).click()
  await expect(telefono.getByText('Aclare desde cuándo ocurre.')).toBeVisible()
  await telefono.getByRole('button', { name: 'Corregir' }).click()
  await telefono.getByRole('radio', { name: 'De 1 a 6 meses' }).check()
  await telefono.getByRole('button', { name: 'Guardar y enviar' }).click()
  await expect(telefono.getByText('En revisión')).toBeVisible()

  await admin.getByRole('button', { name: 'Actualizar' }).click()
  await admin.getByRole('button', { name: 'Revisar', exact: true }).click()
  await expect(admin.getByText('De 1 a 6 meses')).toBeVisible()
  await admin.getByLabel('Resumen público').fill('Pozo comunitario seco. Las familias compran agua en pipa.')
  await sinBarreras(admin)
  await admin.getByRole('button', { name: 'Aprobar y publicar' }).click()
  await expect(admin.getByText(/Publicado con el código OBS-/)).toBeVisible()

  const visita = await abrir(browser)
  await visita.goto('/')
  await expect(visita.getByText('Departamento de San Vicente')).toBeVisible()
  await expect(visita.getByText('Apastepeque')).toHaveCount(0)
  await sinBarreras(visita)
  await visita.getByRole('link', { name: 'Agua y saneamiento' }).click()
  await expect(visita.getByText('todavía no registra gestiones')).toBeVisible()
  await sinBarreras(visita)
})

test('un tema sensible no pide ubicación ni foto y necesita dos personas', async () => {
  await telefono.getByRole('button', { name: 'Nuevo reporte' }).click()
  await llenar(telefono, 'Conflicto de tierra o desalojo', 'Varias familias recibieron aviso de desalojo y piden orientación.')
  await expect(telefono.getByText('Ayudas opcionales')).toHaveCount(0)
  await telefono.getByRole('button', { name: 'Guardar y enviar' }).click()
  // El primero ya figura publicado y solo el nuevo queda en revisión.
  await expect(telefono.getByText('Publicado')).toBeVisible()
  await expect(telefono.getByText('En revisión')).toHaveCount(1)

  await admin.getByRole('button', { name: 'Actualizar' }).click()
  await admin.getByRole('button', { name: 'Revisar', exact: true }).click()
  await expect(admin.getByLabel('Zona que se mostrará').locator('option')).toHaveText(['Departamento de San Vicente', 'Municipio de San Vicente Norte'])
  await admin.getByLabel('Resumen público').fill('Familias con aviso de desalojo piden orientación legal.')
  await admin.getByRole('button', { name: 'Aprobar', exact: true }).click()
  await expect(admin.getByText('Falta que otra persona')).toBeVisible()
  await segunda.getByRole('button', { name: 'Actualizar' }).click()
  await segunda.getByRole('button', { name: 'Revisar', exact: true }).click()
  await segunda.getByRole('button', { name: 'Aprobar', exact: true }).click()
  await expect(segunda.getByText(/Publicado con el código/)).toBeVisible()
})

test('el personal sale y vuelve a entrar con contraseña y código', async () => {
  await admin.getByRole('button', { name: 'Cerrar sesión' }).click()
  await admin.getByLabel('Correo institucional').fill(`persona.administradora.${marca}@ejemplo.org`)
  await admin.getByLabel('Contraseña').fill('no-es-la-contrasena-1')
  await admin.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(admin.getByRole('alert')).toContainText('no son correctos')
  await admin.getByLabel('Contraseña').fill(CONTRASENA)
  await admin.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(admin.getByRole('heading', { name: 'Código de seguridad' })).toBeVisible()
  await expect(admin.getByTestId('secreto')).toHaveCount(0)
  await admin.getByLabel('Código de 6 números').fill(totp(secretoAdmin, Date.now() + 30_000))
  await admin.getByRole('button', { name: 'Confirmar' }).click()
  await expect(admin.getByRole('heading', { name: `ADESCO de prueba ${marca}` })).toBeVisible()
})

test('salir ya cierra la bóveda y deja la página', async () => {
  await telefono.route('https://es.wikipedia.org/**', (r) => r.fulfill({ body: 'ok' }))
  await telefono.getByRole('button', { name: 'Salir ya' }).click()
  await telefono.waitForURL('https://es.wikipedia.org/**')
  await telefono.goto('/recolectar')
  await expect(telefono.getByRole('heading', { name: 'Abrir' })).toBeVisible()
})

test('la plataforma agrega una noticia y corrige un dato, y el mapa cambia', async ({ browser }) => {
  await sql.query('delete from privado.valores; delete from privado.cuerpos_agua')
  await sql.query(`insert into privado.valores (indicador, territorio, periodo, valor) select i, t.codigo, 2024, v from privado.territorios t, (values ('poblacion', 1000), ('area_km2', 10), ('agua_chorro', 80)) x(i, v) where t.nivel = 3
    on conflict (indicador, territorio, periodo) do update set valor = excluded.valor`)
  await sql.query(`insert into privado.cuerpos_agua values ('Laguna del recorrido', 'lago', 5) on conflict do nothing`)
  await sql.query(`insert into privado.orillas values ('Laguna del recorrido', 'SV-SV-NORTE-APASTEPEQUE') on conflict do nothing`)
  await plataforma.getByRole('button', { name: 'Noticias' }).click()
  await plataforma.getByRole('button', { name: 'Agregar noticia' }).click()
  await plataforma.getByLabel('Enlace').fill(`https://diario.prueba/${marca}`)
  await plataforma.getByLabel('Título').fill(`Nota inventada ${marca}`)
  await plataforma.getByLabel('Medio').fill('Diario de prueba')
  await plataforma.getByLabel('Fecha de la nota').fill('2026-03-04')
  await plataforma.getByLabel('Tema').selectOption({ label: 'Conflicto de tierra o desalojo' })
  await expect(plataforma.getByText('Tema sensible.')).toBeVisible()
  await expect(plataforma.getByLabel('Distrito')).toHaveCount(0)
  await plataforma.getByLabel('Tema').selectOption({ label: 'Agua y saneamiento' })
  await plataforma.getByLabel('Resumen').fill(`Resumen inventado ${marca}: el agua llega un día por semana.`)
  await plataforma.getByLabel('Departamento').selectOption({ label: 'San Vicente' })
  await plataforma.getByLabel('Municipio (opcional)').selectOption({ label: 'San Vicente Norte' })
  await plataforma.getByLabel('Distrito (opcional)').selectOption({ label: 'Apastepeque' })
  await sinBarreras(plataforma)
  await plataforma.getByRole('button', { name: 'Guardar sin publicar' }).click()
  await expect(plataforma.getByText('Noticia guardada sin publicar')).toBeVisible()
  await plataforma.getByRole('listitem').filter({ hasText: marca }).getByRole('button', { name: 'Publicar' }).click()
  await expect(plataforma.getByText('Noticia publicada')).toBeVisible()
  await sinBarreras(plataforma)

  await plataforma.getByRole('button', { name: 'Datos del mapa' }).click()
  await plataforma.getByLabel('Dato', { exact: true }).selectOption({ label: 'Población, 2024' })
  await plataforma.getByLabel('Departamento').selectOption({ label: 'San Vicente' })
  await plataforma.getByLabel('Municipio').selectOption({ label: 'San Vicente Norte' })
  await plataforma.getByLabel('Distrito').selectOption({ label: 'Apastepeque' })
  await expect(plataforma.getByText('1,000 personas')).toBeVisible()
  await plataforma.getByLabel('Valor correcto (personas)').fill('7000')
  await plataforma.getByLabel('De dónde sale el dato correcto').fill('Dato inventado para la prueba')
  await sinBarreras(plataforma)
  await plataforma.getByRole('button', { name: 'Guardar dato' }).click()
  await expect(plataforma.getByText('7,000 personas')).toBeVisible()

  const visita = await abrir(browser)
  await visita.goto('/')
  await visita.getByLabel('Color del mapa').selectOption({ label: 'Densidad de población' })
  await visita.getByLabel('Mostrar ríos y lagos').check()
  await expect(visita.getByText('Densidad de población, habitantes por km², 2024')).toBeVisible()
  await expect(visita.getByText('OpenStreetMap')).toBeVisible()
  await expect(visita.locator('svg title', { hasText: 'Apastepeque: 700 habitantes por km². 1 publicación' })).toHaveCount(1)
  await sinBarreras(visita)
  await visita.getByLabel('Fuente').selectOption('prensa')
  await visita.getByRole('listitem').filter({ hasText: marca }).getByRole('link', { name: 'Agua y saneamiento' }).click()
  await expect(visita.getByRole('link', { name: `Nota inventada ${marca}` })).toHaveAttribute('href', `https://diario.prueba/${marca}`)
  await expect(visita.getByRole('row', { name: /Densidad de población/ })).toContainText('700')
  await sinBarreras(visita)
  await visita.goto('/analisis')
  await expect(visita.getByRole('row', { name: /Laguna del recorrido/ })).toContainText(/7,000.*Sin dato/)
  await sinBarreras(visita)
  const descarga = visita.waitForEvent('download')
  await visita.getByRole('button', { name: 'Descargar para QGIS' }).click()
  const mapa = JSON.parse(readFileSync(await (await descarga).path(), 'utf8'))
  expect(mapa.features).toHaveLength(262)
  expect(mapa.features.find((f: any) => f.properties.distrito === 'Apastepeque').properties).toMatchObject({ poblacion: 7000, densidad: 700, casos_prensa: 1, departamento: 'San Vicente' })
})

test('páginas públicas accesibles, solicitud y cabeceras', async ({ page }) => {
  vigilar(page, problemas)
  for (const r of ['/acerca', '/analisis', '/privacidad', '/organizaciones', '/no-existe']) { await page.goto(r); await page.getByRole('heading', { level: 1 }).waitFor(); await sinBarreras(page) }
  const h = (await page.goto('/solicitud'))!.headers()
  expect(h['content-security-policy']).toContain("default-src 'none'")
  expect(h['referrer-policy']).toBe('no-referrer')
  await page.getByLabel('Explique su solicitud').fill('Quiero saber qué datos míos guardan.')
  await page.getByRole('button', { name: 'Enviar solicitud' }).click()
  await expect(page.getByText('Solicitud recibida')).toBeVisible()
  expect(problemas).toEqual([])
})
