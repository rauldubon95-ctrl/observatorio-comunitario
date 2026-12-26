import 'fake-indexeddb/auto'
import { readdirSync, readFileSync } from 'node:fs'
import { geoArea } from 'd3-geo'
import { feature } from 'topojson-client'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Boveda, borrarTodo, INTENTOS_MAXIMOS } from '../../src/lib/boveda.ts'
import { armarDatos, conUnidad, cortes, grupo, mediana, nivelDe, PALETAS, rangos, relacion, rotulo } from '../../src/lib/capas.ts'
import { sincronizar, type DatosReporte, type ReporteLocal, type Servidor } from '../../src/lib/cola.ts'
import { crearFolio, leerCodigo } from '../../src/lib/folio.ts'
import { limpiarJpeg } from '../../src/lib/foto.ts'
import { fechaHecho, loQueDice, ocurrioEn, respaldoDe, victimas } from '../../src/lib/historia.ts'
import { codigos, LienzoPdf } from '../../src/lib/lienzo.ts'
import { datoPersonal, posibleNombre } from '../../src/lib/privacidad.ts'
import { hijos, nombreZona, ruta, territorio, TERRITORIOS } from '../../src/lib/territorio.ts'
import type { Hecho, Indicador } from '../../src/lib/tipos.ts'

describe('datos personales', () => {
  it.each([
    ['Mi DUI es 01234567-8', 'un número de DUI'],
    ['llame al 7123-4567', 'un número de teléfono'],
    ['llame al 71234567 por favor', 'un número de teléfono'],
    ['tel. 2222 3333', 'un número de teléfono'],
    ['NIT 0614-010190-101-1', 'un NIT'],
    ['escriba a ana.perez@correo.com', 'un correo electrónico'],
  ])('detecta «%s»', (texto, tipo) => expect(datoPersonal(texto)).toBe(tipo))

  it.each(['El problema sigue desde 2024-2025', 'Afecta a 120 hogares en 3 caseríos', 'La calle tiene 1500 metros', 'Costó $12,500.00 en 2023'])(
    'no confunde «%s»', (texto) => expect(datoPersonal(texto)).toBeNull())

  it('avisa si parece nombrar a alguien', () => {
    expect(posibleNombre('El señor Pérez cerró el paso')).toContain('Pérez')
    expect(posibleNombre('El alcalde no ha respondido')).toBeNull()
  })
})

describe('fotos', () => {
  const segmento = (marca: number, cuerpo: string) => [0xff, marca, (cuerpo.length + 2) >> 8, (cuerpo.length + 2) & 255, ...Buffer.from(cuerpo)]
  it('quita ubicación, fecha y comentarios, y conserva la imagen', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, ...segmento(0xe0, 'JFIF'), ...segmento(0xe1, 'Exif GPS 13.69'), ...segmento(0xed, 'Photoshop'),
      ...segmento(0xfe, 'comentario'), ...segmento(0xdb, 'tabla'), ...segmento(0xda, 'x'), 1, 2, 3, 0xff, 0xd9])
    const texto = Buffer.from(limpiarJpeg(jpeg)).toString('latin1')
    expect(texto).not.toMatch(/Exif|GPS|Photoshop|comentario/)
    expect(texto).toContain('tabla')
    expect(texto.endsWith('\x01\x02\x03\xff\xd9')).toBe(true)
  })
  it('rechaza lo que no es JPEG', () => expect(() => limpiarJpeg(new Uint8Array([1, 2, 3, 4]))).toThrow())
})

describe('códigos', () => {
  it('los folios no se repiten y usan un alfabeto sin letras confusas', () => {
    const f = new Set(Array.from({ length: 500 }, crearFolio))
    expect(f.size).toBe(500)
    for (const x of f) expect(x).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/)
  })
  it('acepta el enlace o el código escrito a mano', () => {
    expect(leerCodigo('https://ejemplo.org/unirse#ABCDE-12345-FGHJK-67890')).toBe('ABCDE12345FGHJK67890')
    expect(leerCodigo(' abcde 12345 fghjk 67890 ')).toBe('ABCDE12345FGHJK67890')
    expect(leerCodigo('corto')).toBeNull()
  })
})

describe('bóveda del teléfono', () => {
  const FRASE = crearFolio()
  beforeEach(borrarTodo)
  it('solo abre con la clave correcta y nada queda legible', async () => {
    const b = await Boveda.crear(FRASE, 1000)
    await b.escribir('reportes', [{ descripcion: 'El pozo está seco' }])
    b.cerrar()
    expect(await Boveda.abrir('otra-clave')).toBe(INTENTOS_MAXIMOS - 1)
    const a = await Boveda.abrir(FRASE)
    expect(a).toBeInstanceOf(Boveda)
    expect(await (a as Boveda).leer('reportes')).toEqual([{ descripcion: 'El pozo está seco' }])
    const { openDB } = await import('idb')
    const db = await openDB('observatorio')
    const crudo = (await db.getAll('kv')).map((v) => (v?.datos ? Buffer.from(v.datos).toString('latin1') : JSON.stringify(v))).join()
    expect(crudo).not.toContain('pozo')
    db.close()
    ;(a as Boveda).cerrar()
  })
  it('borra todo al agotar los intentos', async () => {
    ;(await Boveda.crear(FRASE, 1000)).cerrar()
    for (let i = 1; i <= INTENTOS_MAXIMOS; i++) expect(await Boveda.abrir('mala-clave')).toBe(INTENTOS_MAXIMOS - i)
    expect(await Boveda.existe()).toBe(false)
  })
  it('exige una clave de largo suficiente', async () => { await expect(Boveda.crear('1234')).rejects.toThrow() })
})

describe('envío sin señal', () => {
  const datos = { descripcion: 'El pozo está seco' } as DatosReporte
  const nuevo = (folio: string): ReporteLocal => ({ folio, titulo: 'Agua', fecha: '2026-12-25', correccion: false, datos })
  const servidor = (enviar: Servidor['enviar'], consultar: Servidor['consultar'] = async () => []): Servidor => ({ enviar, consultar })

  it('sin señal conserva todo', async () => {
    const guardar = vi.fn(async () => {})
    const r = await sincronizar([nuevo('A'), nuevo('B')], servidor(async () => ({ message: 'fetch failed' }), async () => null), guardar)
    expect(r.every((x) => x.datos)).toBe(true)
    expect(guardar).not.toHaveBeenCalled()
  })
  it('al enviar borra el contenido del teléfono y conserva el folio', async () => {
    const r = await sincronizar([nuevo('A')], servidor(async () => null), async () => {})
    expect(r[0]).toEqual({ folio: 'A', titulo: 'Agua', fecha: '2026-12-25', correccion: false, estado: 'recibido' })
  })
  it('un reporte rechazado por el servidor no detiene a los demás', async () => {
    const r = await sincronizar([nuevo('A'), nuevo('B')],
      servidor(async (d) => (d.folio === 'A' ? { message: 'Falta algo', hint: 'dato_invalido' } : null)), async () => {})
    expect(r[0]!.error).toBe('Falta algo')
    expect(r[0]!.datos).toBeDefined()
    expect(r[1]!.datos).toBeUndefined()
  })
  it('trae el estado y la nota del moderador', async () => {
    const r = await sincronizar([{ folio: 'A', titulo: '', fecha: '', correccion: false, estado: 'recibido' }],
      servidor(async () => null, async () => [{ folio: 'A', estado: 'devuelto', nota: 'Aclare la zona', codigo_publico: null }]), async () => {})
    expect(r[0]).toMatchObject({ estado: 'devuelto', nota: 'Aclare la zona' })
  })
})

describe('territorio de El Salvador', () => {
  it('tiene 14 departamentos, 44 municipios y 262 distritos', () =>
    expect([1, 2, 3].map((n) => TERRITORIOS.filter((t) => t.nivel === n).length)).toEqual([14, 44, 262]))
  it('cada distrito pertenece a un solo municipio y ningún municipio queda vacío', () => {
    expect(new Set(TERRITORIOS.map((t) => t.codigo)).size).toBe(TERRITORIOS.length)
    for (const t of TERRITORIOS.filter((t) => t.nivel === 3)) expect(territorio(t.padre!)?.nivel).toBe(2)
    for (const t of TERRITORIOS.filter((t) => t.nivel === 2)) expect(hijos(t.codigo).length).toBeGreaterThan(0)
  })
  it('todos los distritos aparecen en el mapa', () => {
    const mapa = JSON.parse(readFileSync('public/geo/sv.json', 'utf8'))
    const enMapa = new Set(mapa.objects.distritos.geometries.map((g: { properties: { c: string } }) => g.properties.c))
    expect(TERRITORIOS.filter((t) => t.nivel === 3 && !enMapa.has(t.codigo))).toEqual([])
  })
  it('cada forma se dibuja por dentro y no al revés', () => {
    const mapa = JSON.parse(readFileSync('public/geo/sv.json', 'utf8'))
    const areas = (feature(mapa, mapa.objects.distritos) as unknown as GeoJSON.FeatureCollection).features.map((f) => geoArea(f) * 6371 ** 2)
    expect(Math.max(...areas)).toBeLessThan(1000)
    expect(areas.reduce((a, b) => a + b)).toBeGreaterThan(19_000)
    expect(areas.reduce((a, b) => a + b)).toBeLessThan(22_000)
  })
  it('nombra las zonas', () => {
    expect(ruta('SV-SV-NORTE-APASTEPEQUE').map((t) => t.nombre)).toEqual(['El Salvador', 'San Vicente', 'San Vicente Norte', 'Apastepeque'])
    expect(nombreZona('SV-SV')).toBe('Departamento de San Vicente')
  })
})

describe('capas del mapa', () => {
  it('cada tema tiene su paleta, y siempre va de claro a oscuro', () => {
    const claridad = (h: string) => [1, 3, 5].reduce((n, i, k) => n + [0.2126, 0.7152, 0.0722][k]! * (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2, 0)
    const sql = readdirSync('base/migraciones').map((a) => readFileSync(`base/migraciones/${a}`, 'utf8')).join('\n')
    const temas = new Set([...sql.matchAll(/^ {2}\('[a-z0-9_]+', '([A-ZÁÉÍÓÚ][^']+)', '[^']+', '[^']+', '[^']+', [123], \d, '[a-z0-9_]+', \d+, (?:true|false), (?:true|false)\)/gm)].map((x) => x[1]!))
    expect(temas.size).toBeGreaterThan(6)
    // «Vivienda» pasó a llamarse «Vivienda y hogar».
    for (const t of temas) expect(PALETAS, t).toHaveProperty([t === 'Vivienda' ? 'Vivienda y hogar' : t])
    for (const colores of Object.values(PALETAS)) { expect(colores).toHaveLength(5); expect(colores.map(claridad)).toEqual(colores.map(claridad).sort((a, b) => b - a)) }
  })
  it('reparte en grupos parecidos, sin grupos vacíos', () => {
    const v = Array.from({ length: 100 }, (_, i) => i), c = cortes(v)
    expect(c).toEqual([0, 20, 40, 60, 80])
    expect([0, 19, 20, 99].map((n) => grupo(n, c))).toEqual([0, 0, 1, 4])
    expect(cortes([0, 0, 0, 0, 0, 0, 0, 0, 5, 9])).toEqual([0, 5])
    expect(cortes([])).toEqual([])
  })
  it('la leyenda no repite límites y dice el máximo', () => {
    expect(rangos([0, 20, 40], 99, 0)).toEqual(['0 a 19', '20 a 39', '40 a 99'])
    expect(rangos([1.5, 8.2], 30, 1)).toEqual(['1.5 a 8.1', '8.2 a 30'])
  })
  it('mediana y unidades', () => {
    expect([mediana([3, 1, 2]), mediana([4, 1, 2, 3])]).toEqual([2, 2.5])
    expect(conUnidad(1234.5, { unidad: 'habitantes por km²', decimales: 0 })).toMatch(/^1,23[45] habitantes por km²$/)
    expect(conUnidad(12.34, { unidad: '% de viviendas', decimales: 1 })).toBe('12.3% de viviendas')
  })
  it('un dato nunca mezcla distritos, municipios y departamentos', () => {
    const d = armarDatos([], { indicadores: ['a', 'b'], valores: { 'SV-SV': [9, 1], 'SV-SV-NORTE': [5, null], 'SV-SV-NORTE-APASTEPEQUE': [2, 0], 'NO-EXISTE': [7, 7] } })
    expect([...d.de('a')]).toEqual([['SV-SV-NORTE-APASTEPEQUE', 2]])
    expect([...d.de('a', 1)]).toEqual([['SV-SV', 9]])
    expect([d.en('a', 'SV-SV-NORTE'), d.en('b', 'SV-SV-NORTE'), d.en('b', 'SV-SV-NORTE-APASTEPEQUE'), d.en('a', 'NO-EXISTE')]).toEqual([5, undefined, 0, undefined])
  })
  it('un dato que solo existe por departamento se muestra por departamento', () => {
    const i = { nivel: 1, niveles: [1], nombre: 'Estudiantes por docente', unidad: 'estudiantes por docente', periodo: 2024 } as unknown as Indicador
    expect(nivelDe(i, 3)).toBe(1)
    expect(nivelDe({ ...i, nivel: 3, niveles: [1, 2, 3] }, 2)).toBe(2)
    expect(rotulo(i)).toBe('Estudiantes por docente, 2024')
  })
  it('la relación va de -1 a 1 y no depende de valores extremos', () => {
    expect(relacion([[1, 2], [2, 3], [3, 9], [4, 9000]])).toBeCloseTo(1)
    expect(relacion([[1, 9], [2, 5], [3, 1]])).toBeCloseTo(-1)
    expect(relacion([[1, 1], [1, 2], [2, 1], [2, 2]])).toBeCloseTo(0)
  })
  it('las escuelas del mapa pertenecen a distritos que existen y no repiten código', () => {
    const vistas = new Set<number>(), archivos = readdirSync('public/geo/escuelas')
    expect(archivos).toHaveLength(14)
    for (const a of archivos) for (const [distrito, lista] of Object.entries(JSON.parse(readFileSync(`public/geo/escuelas/${a}`, 'utf8')) as Record<string, [number, string, number, number][]>)) {
      expect(territorio(distrito)?.nivel).toBe(3)
      expect(`${ruta(distrito)[1]!.codigo}.json`).toBe(a)
      for (const [codigo, , lon, lat] of lista) { expect(vistas.has(codigo)).toBe(false); vistas.add(codigo); expect(lon > -90.2 && lon < -87.6 && lat > 13.1 && lat < 14.5).toBe(true) }
    }
    expect(vistas.size).toBe(4987)
  })
})

describe('historia', () => {
  const cita = (minimo: number | null, maximo: number | null, detalle = '', fuente = 'f') => ({ fuente, minimo, maximo, detalle })
  const hecho = (...fuentes: ReturnType<typeof cita>[]) => ({ fuentes, desde: '1980-01-01', hasta: '1980-01-01', territorio: 'SV-SV-NORTE-APASTEPEQUE' }) as unknown as Hecho
  it('escribe las fechas', () => {
    const f = (desde: string, hasta = desde) => fechaHecho({ desde, hasta })
    expect([f('1981-12-11'), f('1981-12-10', '1981-12-11'), f('1980-06-30', '1980-07-02'), f('1980-12-31', '1981-01-02')])
      .toEqual(['11 de diciembre de 1981', '10 al 11 de diciembre de 1981', '30 de junio al 2 de julio de 1980', '31 de diciembre de 1980 al 2 de enero de 1981'])
  })
  it('muestra el rango de las fuentes y no inventa una cifra', () => {
    expect([victimas(hecho(cita(12, 12))), victimas(hecho(cita(300, null))), victimas(hecho(cita(200, null), cita(1000, 1000))), victimas(hecho(cita(null, null)))])
      .toEqual(['12 víctimas', 'Al menos 300 víctimas', 'De 200 a 1,000 víctimas, según la fuente', 'Sin cifra en las fuentes'])
    expect([loQueDice(cita(17, 17, 'registro de una organización')), loQueDice(cita(300, null, 'no menos de 300 personas')), loQueDice(cita(null, null))])
      .toEqual(['Registro de una organización: 17 víctimas.', 'No menos de 300 personas.', 'La registra.'])
  })
  it('el respaldo es el de la fuente más sólida, y el lugar cuenta en todos sus niveles', () => {
    const fuentes = [{ codigo: 'f', respaldo: 1 }, { codigo: 'g', respaldo: 3 }] as never
    expect([respaldoDe(hecho(cita(1, 1)), fuentes), respaldoDe(hecho(cita(1, 1), cita(1, 1, '', 'g')), fuentes)]).toEqual([1, 3])
    expect(['SV-SV', 'SV-SV-NORTE', 'SV-SV-NORTE-APASTEPEQUE', 'SV-SV-SUR', 'SV-S'].map((z) => ocurrioEn(hecho(), z))).toEqual([true, true, true, false, false])
  })
})

describe('fichas en PDF', () => {
  it('escribe tildes y comillas, y cambia por «?» lo que la letra no tiene', () =>
    expect(codigos('Ñá«–😀').map((n) => n.toString(16))).toEqual(['d1', 'e1', 'ab', '96', '3f']))
  it('es un PDF bien formado', async () => {
    const pdf = new LienzoPdf(100, 100, 'Año 1')
    pdf.texto('Masahuat (norte) \\ sur', 10, 20, 12, '#000000')
    const t = new TextDecoder('latin1').decode(await (await pdf.archivo()).arrayBuffer())
    expect(t.startsWith('%PDF-1.')).toBe(true)
    expect(t.trimEnd().endsWith('%%EOF')).toBe(true)
    // Cada objeto está donde dice la tabla del final.
    const tabla = Number(/startxref\s+(\d+)/.exec(t)![1])
    expect(t.slice(tabla, tabla + 4)).toBe('xref')
    ;[...t.slice(tabla).matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => expect(t.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`)).toBe(true))
  })
})
