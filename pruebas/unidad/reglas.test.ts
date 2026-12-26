import 'fake-indexeddb/auto'
import { readdirSync, readFileSync } from 'node:fs'
import { geoArea } from 'd3-geo'
import { feature } from 'topojson-client'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Boveda, borrarTodo, INTENTOS_MAXIMOS } from '../../src/lib/boveda.ts'
import { conUnidad, cortes, grupo, mediana, PALETAS, rangos } from '../../src/lib/capas.ts'
import { sincronizar, type DatosReporte, type ReporteLocal, type Servidor } from '../../src/lib/cola.ts'
import { crearFolio, leerCodigo } from '../../src/lib/folio.ts'
import { limpiarJpeg } from '../../src/lib/foto.ts'
import { datoPersonal, posibleNombre } from '../../src/lib/privacidad.ts'
import { hijos, nombreZona, ruta, territorio, TERRITORIOS } from '../../src/lib/territorio.ts'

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
})
