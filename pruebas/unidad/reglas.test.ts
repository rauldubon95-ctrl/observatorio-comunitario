import 'fake-indexeddb/auto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { geoArea } from 'd3-geo'
import { feature } from 'topojson-client'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { A_PIE, ajustar, encuadre, hacia, metros, TODO, TOPE, topeDe } from '../../src/componentes/acercar.ts'
import { Boveda, borrarTodo, INTENTOS_MAXIMOS } from '../../src/lib/boveda.ts'
import { armarDatos, conUnidad, cortes, grupo, mediana, nivelDe, PALETAS, rangos, relacion, rotulo } from '../../src/lib/capas.ts'
import { sincronizar, type DatosReporte, type ReporteLocal, type Servidor } from '../../src/lib/cola.ts'
import { llegada, pagina } from '../../src/lib/contar.ts'
import { adentro, ALTO, ANCHO, plano, type Topo } from '../../src/lib/dibujo.ts'
import { crearFolio, leerCodigo } from '../../src/lib/folio.ts'
import { acomodar, avisosDe, cuadros, DE_CERCA, LETREROS, type Indice, type Lugar } from '../../src/lib/fondos.ts'
import { anchoDe, enPantalla, PUNTOS, PUNTOS_CASA, tramosRectos, type Casas, type Vias } from '../../src/lib/vias.ts'
import { coinciden, limpio, sitiosDe } from '../../src/lib/ubicar.ts'
import { limpiarJpeg } from '../../src/lib/foto.ts'
import { fechaHecho, loQueDice, ocurrioEn, respaldoDe, victimas } from '../../src/lib/historia.ts'
import { codigos, LienzoPdf } from '../../src/lib/lienzo.ts'
import { datoPersonal, posibleNombre } from '../../src/lib/privacidad.ts'
import { encuadrar } from '../../src/lib/mapaficha.ts'
import { columnas, lineas, marcas, movimientos, pares, piramide } from '../../src/lib/graficas.ts'
import { desglose, leerHechos, leerInternet } from '../../src/lib/resumen.ts'
import { graficasDe } from '../../src/lib/informeSeries.ts'
import { armarSeries, cambioAnual, cambioCensal, categorias, cuadroCensos, edadesDe, equivalencia, juicio, leerCategoria, leerSeries, textoCambio, tramo, type ArchivoEdades, type ArchivoSeries } from '../../src/lib/series.ts'
import { construir, edades } from '../../scripts/series/construir.mjs'
import { hijos, nombreZona, ruta, territorio, TERRITORIOS } from '../../src/lib/territorio.ts'
import type { Hecho, Indicador } from '../../src/lib/tipos.ts'
import { atenderTexto, equivalente, type Lector } from '../../servidor/texto.ts'
import { contador, programa } from '../../servidor/visitas.ts'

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
    const mapa = JSON.parse(readFileSync('public/geo/territorio.json', 'utf8'))
    const enMapa = new Set(mapa.objects.distritos.geometries.map((g: { properties: { c: string } }) => g.properties.c))
    expect(TERRITORIOS.filter((t) => t.nivel === 3 && !enMapa.has(t.codigo))).toEqual([])
  })
  it('cada forma se dibuja por dentro y no al revés', () => {
    const mapa = JSON.parse(readFileSync('public/geo/territorio.json', 'utf8'))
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

describe('mapa de la ficha', () => {
  it('el lugar se ve completo, centrado y sin deformarse, sea alto, ancho o muy pequeño', () => {
    for (const [a, b, x, y] of [[10, 10, 110, 40], [10, 10, 30, 210], [300, 200, 301, 201]] as const) {
      const [vx, vy, w, h] = encuadrar([[a, b], [x, y]], 1135, 610)
      expect(w / h).toBeCloseTo(1135 / 610)
      expect([vx < a, vy < b, vx + w > x, vy + h > y]).toEqual([true, true, true, true])
      expect([vx + w / 2, vy + h / 2]).toEqual([expect.closeTo((a + x) / 2), expect.closeTo((b + y) / 2)])
      expect(w).toBeGreaterThanOrEqual(16)
    }
  })
  it('un lugar normal ocupa casi todo el cuadro', () => {
    const [, , w, h] = encuadrar([[0, 0], [100, 100]], 1135, 610)
    expect(Math.max(100 / w, 100 / h)).toBeGreaterThan(0.85)
  })
})

describe('mapa con satélite', () => {
  it('al acercar no se mueve el punto señalado y nunca se sale del mapa', () => {
    const v = hacia(TODO, 4, 200, 100)
    expect([v.k, (200 - v.x) * v.k, (100 - v.y) * v.k]).toEqual([4, 200, 100])
    expect(hacia(v, 0.01, 400, 230)).toEqual(TODO)
    expect(hacia(TODO, 9999, 799, 459).k).toBe(TOPE)
    expect(hacia(TODO, 9999, 799, 459, 250).k).toBe(250)
    expect(ajustar(2, 9999, -5)).toEqual({ k: 2, x: 400, y: 0 })
  })
  it('cada departamento, municipio y distrito se puede ver completo y más de cerca que su nivel de arriba', () => {
    const { silueta } = plano(JSON.parse(readFileSync('public/geo/territorio.json', 'utf8')) as Topo, '')
    expect(silueta('SV-NO-EXISTE')).toBeNull()
    for (const t of TERRITORIOS.filter((x) => x.nivel > 0)) {
      const [[a, b], [c, d]] = silueta(t.codigo)!.caja, v = encuadre([[a, b], [c, d]])
      expect(v.x <= a + 0.01 && v.y <= b + 0.01 && v.x + ANCHO / v.k >= c - 0.01 && v.y + ALTO / v.k >= d - 0.01, t.codigo).toBe(true)
      if (t.nivel > 1) expect(v.k, t.codigo).toBeGreaterThanOrEqual(encuadre(silueta(t.padre!)!.caja).k - 0.01)
      expect(v.k, t.codigo).toBeGreaterThan(1.3)
    }
  })
  it('el país y cualquier departamento se acercan hasta ver unas tres cuadras', () => {
    const topo = JSON.parse(readFileSync('public/geo/territorio.json', 'utf8')) as Topo
    expect(topeDe(plano(topo, '').mundo)).toBe(TOPE)
    for (const d of ['', ...TERRITORIOS.filter((t) => t.nivel === 1).map((t) => t.codigo)]) { const { mundo } = plano(topo, d), m = metros(mundo, topeDe(mundo)); expect(m > 290 && m < 310, `${d} ${m}`).toBe(true) }
  })
  it('lo que solo se sabe por distrito se marca al ver el distrito completo, nunca entre las casas', () => {
    const { silueta, mundo } = plano(JSON.parse(readFileSync('public/geo/territorio.json', 'utf8')) as Topo, '')
    for (const t of TERRITORIOS.filter((x) => x.nivel === 3)) expect(metros(mundo, encuadre(silueta(t.codigo)!.caja).k), t.codigo).toBeGreaterThan(A_PIE)
    expect(avisosDe({ aviso: true, aPie: true, fondo: 'terreno' }, true)).toEqual([DE_CERCA.limites, DE_CERCA.sinLugar])
    expect(avisosDe({ aviso: true, aPie: false, fondo: 'imagen' }, true)).toEqual([DE_CERCA.limites, DE_CERCA.imagen])
    expect(avisosDe({ aviso: false, aPie: false, fondo: 'imagen' }, true)).toEqual([])
  })
  it('las casas y los lugares públicos del plano caben en su celda y sus nombres no traen datos personales', () => {
    const filas = (JSON.parse(readFileSync('public/teselas/indice.json', 'utf8')) as Indice).casas!['14']!
    let casas = 0
    const nombres = new Set<string>()
    for (const [y, tramos] of Object.entries(filas)) for (const [a, b] of tramos) for (let x = a; x <= b; x++) {
      const { c, r, l } = JSON.parse(readFileSync(`public/teselas/casas/14/${x}/${y}.json`, 'utf8')) as Casas
      let i = 0, px = 0, py = 0
      while (i < c.length) { px += c[i + 1]!; py += c[i + 2]!; if (c[i]! < 3 || px < -600 || px > PUNTOS_CASA + 600 || py < -600 || py > PUNTOS_CASA + 600) expect.fail(`${x} ${y} ${i}`); i += 1 + c[i]! * 2; casas++ }
      if (i !== c.length || !r.every(([g, d]) => g > 0 && d.length % 2 === 0) || !l.every(([k, n, lx, ly]) => 'semibgc'.includes(k) && n && lx >= 0 && lx <= PUNTOS_CASA && ly >= 0 && ly <= PUNTOS_CASA)) expect.fail(`${x} ${y}`)
      l.forEach(([, n]) => nombres.add(n))
    }
    expect(casas).toBeGreaterThan(500_000)
    expect(nombres.size).toBeGreaterThan(2000)
    expect([...nombres].filter((t) => datoPersonal(t))).toEqual([])
  })
  it('las calles de cerca son del país, tienen clase conocida y sus nombres no traen datos personales', () => {
    const filas = (JSON.parse(readFileSync('public/teselas/indice.json', 'utf8')) as Indice).vias!['13']!
    let trazos = 0
    const nombres = new Set<string>()
    for (const [y, tramos] of Object.entries(filas)) for (const [a, b] of tramos) for (let x = a; x <= b; x++) {
      const { n, v } = JSON.parse(readFileSync(`public/teselas/vias/13/${x}/${y}.json`, 'utf8')) as Vias
      n.forEach((t) => nombres.add(t)); trazos += v.length
      if (!v.every(([c, k, p]) => anchoDe(c, 16) > 0 && k < n.length && p.length % 2 === 0 && p[0]! >= 0 && p[0]! <= PUNTOS && p[1]! >= 0 && p[1]! <= PUNTOS)) expect.fail(`${x} ${y}`)
    }
    expect(trazos).toBeGreaterThan(50_000)
    expect(nombres.size).toBeGreaterThan(5000)
    expect([...nombres].filter((t) => datoPersonal(t))).toEqual([])
  })
  it('una calle se dibuja donde le toca y su nombre va derecho, dentro del cuadro y solo si cabe', () => {
    const cuadro = { archivo: '', x: 100, y: 50, lado: 10 }, vias: Vias = { n: ['Calle Uno'], v: [['f', 0, [0, 0, PUNTOS / 2, 0]], ['f', -1, [PUNTOS, PUNTOS, 5, 5]]] }
    expect(enPantalla([{ cuadro, vias }], [100, 50, 5, 2], 0.01)).toEqual([{ clase: 'f', nombre: 'Calle Uno', p: [0, 0, 500, 0] }])
    const cuadroVisible: [number, number, number, number] = [0, 0, 600, 400]
    expect(tramosRectos([50, 100, 450, 100], 80, 4, cuadroVisible)).toEqual([{ x: 250, y: 100, giro: 0 }])
    // Trazada al revés, el nombre no queda de cabeza.
    expect(tramosRectos([450, 100, 50, 100], 80, 4, cuadroVisible)[0]!.giro).toBeCloseTo(0)
    expect(tramosRectos([50, 100, 100, 100], 80, 4, cuadroVisible)).toEqual([])
    expect(tramosRectos([50, 100, 90, 100, 90, 140, 50, 140, 50, 180], 80, 4, cuadroVisible)).toEqual([])
    expect(tramosRectos([700, 100, 1100, 100], 80, 4, cuadroVisible)).toEqual([])
  })
  it('pide solo los cuadros que existen y que se ven', () => {
    const indice = { imagen: { 8: { 117: [[63, 65]] as [number, number][] }, 9: { 234: [[126, 126], [130, 131]] as [number, number][] } } }, tesela = (z: number, x: number, y: number): [number, number, number] => { const l = 512 / 2 ** (z - 8); return [(x - 63 * 2 ** (z - 8)) * l, (y - 117 * 2 ** (z - 8)) * l, l] }
    const mundo = 512 * 256
    expect(cuadros(indice, 'imagen', mundo, 1, [0, 0, 800, 460], tesela).map((c) => c.archivo)).toEqual(['/teselas/imagen/8/63/117.webp', '/teselas/imagen/8/64/117.webp'])
    expect(cuadros(indice, 'imagen', mundo, 2, [0, 0, 400, 230], tesela).map((c) => c.archivo)).toEqual(['/teselas/imagen/9/126/234.webp'])
    expect(cuadros(indice, 'no-existe', mundo, 1, [0, 0, 800, 460], tesela)).toEqual([])
  })
  it('el rótulo de un lugar cae dentro de ese lugar, aunque esté partido o tenga forma de herradura', () => {
    expect(adentro([[[[0, 0], [10, 0], [10, 10], [8, 10], [8, 2], [2, 2], [2, 10], [0, 10]]]])).toEqual([5, 10 / 12])
    expect(adentro([[[[0, 0], [1, 0], [1, 1], [0, 1]]], [[[100, 0], [120, 0], [120, 12], [100, 12]]]])![0]).toBe(110)
    expect(adentro([])).toBeUndefined()
  })
  it('los nombres no se enciman y primero van los más importantes', () => {
    const lugar = (nombre: string, x: number, clase: Lugar[3]) => ({ nombre, x, y: 100, clase }), vista: [number, number, number, number] = [0, 0, 800, 460]
    const lista = [lugar('Ciudad', 100, 1), lugar('Pegado', 120, 3), lugar('Lejos', 400, 3), lugar('Fuera', 900, 1), lugar('Cortado', 790, 1)]
    expect(acomodar(lista, 12, vista, 1).map((l) => l.nombre)).toEqual(['Ciudad', 'Lejos'])
    expect(acomodar(lista, 9, vista, 1).map((l) => l.nombre)).toEqual(['Ciudad'])
    expect(acomodar(lista, 12, vista, 1, [[0, 0, 300, 200]]).map((l) => l.nombre)).toEqual(['Lejos'])
  })
  it('los nombres de lugares son del país, tienen clase conocida y no traen datos personales', () => {
    const lista = JSON.parse(readFileSync('public/geo/lugares.json', 'utf8')) as Lugar[]
    expect(lista.length).toBeGreaterThan(3000)
    for (const [nombre, lon, lat, clase] of lista) {
      expect(LETREROS[clase], nombre).toBeDefined()
      expect(lon > -90.2 && lon < -87.6 && lat > 13.1 && lat < 14.5, nombre).toBe(true)
      expect(datoPersonal(nombre), nombre).toBeFalsy()
    }
  })
  it('todo cuadro del índice es un archivo del sitio', () => {
    const indice = JSON.parse(readFileSync('public/teselas/indice.json', 'utf8')) as Indice
    for (const [capa, niveles] of Object.entries(indice)) for (const [z, filas] of Object.entries(niveles)) for (const [y, tramos] of Object.entries(filas)) for (const [a, b] of tramos) for (const x of [a, b]) expect(existsSync(`public/teselas/${capa}/${z}/${x}/${y}.${['vias', 'casas'].includes(capa) ? 'json' : 'webp'}`), `${capa} ${z} ${x} ${y}`).toBe(true)
  })
})

describe('lecturas del análisis', () => {
  const hecho = (codigo: string, desde: string, territorio: string | null): Hecho => ({ codigo, nombre: codigo, desde, hasta: desde, territorio, lugar: '', lon: null, lat: null, precision: 'distrito', resumen: '', atribucion: '', nota: '', fuentes: [{ fuente: 'f', minimo: null, maximo: null, detalle: '' }] })
  const hechos = [hecho('a', '1980-01-01', 'SV-MO-NORTE-PERQUIN'), hecho('b', '1980-02-01', 'SV-MO-NORTE-PERQUIN'), hecho('c', '1981-01-01', 'SV-CA'), hecho('d', '1974-01-01', null)]
  it('cuenta lo que hay y separa lo que no se sabe', () => {
    const frases = leerHechos(hechos, [{ codigo: 'f', nombre: 'F', enlace: '', respaldo: 1 }], '').join(' ')
    expect(frases).toContain('Morazán (2) y Cabañas (1) reúnen 3 de los 4 hechos, el 75 %')
    expect(frases).toContain('2 no se pueden ubicar en un distrito')
    expect(leerHechos(hechos.slice(0, 2), [], '')).toEqual([])
  })
  it('el internet del país sale de contar hogares, no de promediar porcentajes', () => {
    const distritos = TERRITORIOS.filter((t) => t.nivel === 3).slice(0, 40), en = (n: number) => (n === 0 ? [80, 9000, 90, 9000, 10] : [20, 100, 60, 100, 70])
    const datos = armarDatos([], { indicadores: ['internet', 'hogares_completos', 'uso_internet', 'personas_3', 'sin_conexion'], valores: Object.fromEntries(distritos.map((t, n) => [t.codigo, en(n)])) })
    const b = leerInternet(datos)!
    expect(b.nacional).toBeCloseTo((100 * (7200 + 39 * 20)) / (9000 + 3900))
    expect(b.mitad).toBe(20)
    expect(b.frases[1]).toMatch(/^1 distritos? reúnen? la mitad de los hogares con internet, aunque solo tienen? el 70 %/)
    expect(b.frases[2]).toContain('En 39 de los 40 distritos')
    expect(leerInternet(armarDatos([], { indicadores: ['internet'], valores: { [distritos[0]!.codigo]: [80] } }))).toBeUndefined()
  })
  it('el detalle por territorio no pierde ningún registro', () => {
    const d = desglose(hechos)
    expect(d.map((x) => [x.departamento, x.n])).toEqual([['Morazán', 2], ['Cabañas', 1], ['Sin departamento conocido', 1]])
    expect(d[1]!.filas).toEqual([{ municipio: 'No se sabe', distrito: 'No se sabe', n: 1, codigos: [2] }])
  })
})

describe('series de tiempo', () => {
  const archivo = JSON.parse(readFileSync('public/geo/series.json', 'utf8')) as ArchivoSeries, d = armarSeries(archivo), hojas = TERRITORIOS.filter((t) => t.nivel === 3), gente = JSON.parse(readFileSync('public/geo/edades.json', 'utf8')) as ArchivoEdades
  const filas = (a: string) => { const [cabeza, ...f] = readFileSync(`datos/series/${a}.csv`, 'utf8').trim().split(/\r?\n/).map((l) => l.split(',')); return new Map(f.map((x) => [x[0]!, Object.fromEntries(cabeza!.map((c, i) => [c, Number(x[i])]))])) }
  it('el archivo sale tal cual de los datos: nadie lo editó a mano', () => { expect(JSON.parse(JSON.stringify(construir()))).toEqual(archivo); expect(JSON.parse(JSON.stringify(edades()))).toEqual(gente) })
  it('los conteos suman de distrito a municipio, departamento y país', () => {
    for (const s of d.series.filter((x) => x.forma === 'conteo')) for (const t of TERRITORIOS.filter((x) => x.nivel < 3)) d.de(s.codigo, t.codigo).forEach((v, i) => {
      const partes = hijos(t.codigo).map((h) => d.de(s.codigo, h.codigo)[i] ?? null)
      if (v === null || partes.includes(null)) return
      // Las hectáreas se redondean en cada nivel; lo demás se cuenta y tiene que dar exacto.
      // El censo de 2024 dejó personas, hogares y viviendas sin distrito: cuentan solo en el total del país.
      if (!t.nivel && s.censal && s.periodos[i] === 2024) expect(v, s.codigo).toBeGreaterThanOrEqual(partes.reduce((n, p) => n! + p!, 0)!)
      else expect(Math.abs(v - partes.reduce((n, p) => n! + p!, 0)!), `${s.codigo} ${t.codigo} ${s.periodos[i]}`).toBeLessThanOrEqual(s.codigo === 'perdida_arboles' ? partes.length / 2 : 0)
    })
  })
  it('el porcentaje de 2007 de un municipio sale de sumar, no de promediar', () => {
    const censo = filas('censo-2007'), suyos = hijos('SV-CH-SUR').map((h) => censo.get(h.codigo)!), suma = (c: string) => suyos.reduce((n, f) => n + f[c]!, 0)
    const bueno = (100 * (suma('agua_dentro') + suma('agua_patio'))) / suma('hogares'), promedio = suyos.reduce((n, f) => n + (100 * (f.agua_dentro! + f.agua_patio!)) / f.hogares!, 0) / suyos.length
    expect(d.de('agua_chorro', 'SV-CH-SUR')[0]).toBeCloseTo(bueno, 1)
    expect(Math.abs(bueno - promedio)).toBeGreaterThan(1)
  })
  it('hay un municipio de 2007 por cada distrito, con los dos censos', () => {
    expect(filas('censo-2007').size).toBe(262)
    for (const s of d.series.filter((x) => x.censal)) for (const t of hojas) expect(cambioCensal(d, s.codigo, t.codigo)?.desde.anio, `${s.codigo} ${t.codigo}`).toBe(2007)
  })
  it('si se corrige un dato en la base, cambia el último valor de la serie', () => {
    const otra = armarSeries(archivo, armarDatos([], { indicadores: ['internet'], valores: { 'SV-SS': [12.3] } }))
    expect(otra.de('internet', 'SV-SS')).toEqual([d.de('internet', 'SV-SS')[0], 12.3])
    expect(otra.de('internet', 'SV')).toEqual(d.de('internet', 'SV'))
  })
  it('dice qué era cada lugar en 2007', () => {
    expect(equivalencia('SV-SS-NORTE-AGUILARES')).toContain('era un municipio')
    expect(equivalencia('SV-SS-NORTE')).toMatch(/no existía en 2007[\s\S]*3 municipios: Aguilares, El Paisnal y Guazapa/)
    expect(equivalencia('SV-SS')).toContain('19 municipios')
  })
  it('la lectura avisa cuando un dato no es del lugar o hay que tomarlo con cuidado', () => {
    const leer = (t: string) => leerSeries(d, t).join(' ')
    expect(leer('SV-SS-NORTE-AGUILARES')).toContain('La pobreza solo se mide por departamento')
    expect(leer('SV-CH-SUR-SAN-ISIDRO-LABRADOR')).toContain('hay que tomarlo con cuidado')
    expect(leer('SV-SS-NORTE-AGUILARES')).not.toContain('hay que tomarlo con cuidado')
    for (const t of TERRITORIOS) expect(leer(t.codigo), t.codigo).not.toMatch(/NaN|undefined|Infinity|\bnull\b/)
  })
  it('los cambios se escriben en puntos, en porcentaje o en su unidad', () => {
    const c = (codigo: string, t: string) => textoCambio(cambioCensal(d, codigo, t), d.serie(codigo))
    expect([c('internet', 'SV'), c('poblacion', 'SV'), c('personas_hogar', 'SV'), textoCambio(undefined, d.serie('internet'))]).toEqual(['+37.9 puntos', '+5%', '-1', 'Sin dato'])
    expect([tramo([2000, 2001, 2002]), tramo([2022, 2023, 2025])]).toEqual(['de 2000 a 2002', 'en 2022, 2023 y 2025'])
  })
  it('la tendencia de cada año compara tres años con tres años', () => {
    const v = d.de('nacimientos', 'SV') as number[], c = cambioAnual(d, 'nacimientos', 'SV')!
    expect(c.desde.valor).toBeCloseTo((v[0]! + v[1]! + v[2]!) / 3)
    expect(c.ultimos).toEqual([2014, 2015, 2016])
    expect(cambioAnual(d, 'fallecidos_viales', 'SV')).toBeUndefined()
  })
  it('cada categoría trae sus datos, sus notas y una lectura que cuadra con ellos', () => {
    expect(categorias(d)).toEqual(['Acceso a servicios', 'Educación', 'Migración', 'Vivienda y hogar', 'Trabajo y bienes', 'Población'])
    expect(categorias(d).flatMap((x) => cuadroCensos(d, x, 'SV').filas).length).toBe(d.series.filter((s) => s.censal).length)
    for (const { codigo: t } of TERRITORIOS) for (const tema of categorias(d)) {
      const { filas, notas } = cuadroCensos(d, tema, t), texto = leerCategoria(d, tema, t).join(' ')
      expect(texto, `${tema} ${t}`).toMatch(/\S/); expect(texto, `${tema} ${t}`).not.toMatch(/NaN|undefined|Infinity|\bnull\b/)
      expect([...new Set(filas.flatMap((f) => f.notas))].sort((a, b) => a - b)).toEqual(notas.map((_, i) => i + 1))
    }
    expect(cuadroCensos(d, 'Población', 'SV-CH-SUR-SAN-ISIDRO-LABRADOR').notas.join(' ')).toContain('no hayan contado igual')
    expect(leerCategoria(d, 'Acceso a servicios', 'SV-SS-NORTE-AGUILARES')).toEqual(['De 8 datos, 6 mejoraron y 2 empeoraron.', 'Lo que más cambió: hogares con internet en la casa, de 1.4% a 44.2%.', 'Al revés que en el país: con recolección municipal de basura, que aquí bajó y en el país subió.'])
  })
  it('solo califica lo que tiene un lado mejor, y no compara lo que no mide lo mismo', () => {
    const ver = (codigo: string, t = 'SV') => { const s = d.serie(codigo), c = cambioCensal(d, codigo, t)!; return [juicio(c, s), textoCambio(c, s)] }
    expect([ver('sin_sanitario'), ver('aguas_grises'), ver('nacio_otro')]).toEqual([['mejora', '-2.6 puntos'], ['empeora', '+4.5 puntos'], ['', '+5.3 puntos']])
    expect(ver('exterior')).toEqual(['', 'No se compara'])
    expect(d.series.filter((s) => s.tema === 'Migración' || s.codigo === 'jefa_mujer').map((s) => s.mejor)).toEqual(Array(6).fill(undefined))
  })
  it('las edades y la migración suman lo que tienen que sumar', () => {
    for (const a of [2007, 2024] as const) for (const t of ['SV', 'SV-SS', 'SV-SS-NORTE', 'SV-SS-NORTE-AGUILARES']) { const { hombres, mujeres } = edadesDe(gente, t, a); expect([...hombres, ...mujeres].reduce((x, y) => x + y, 0)).toBeCloseTo(100); expect(hombres.slice(0, 3).concat(mujeres.slice(0, 3)).reduce((x, y) => x + y, 0)).toBeCloseTo(d.de('ninez', t)[a === 2007 ? 0 : 1]!, 0) }
    // En 2007 quien salió de un municipio llegó a otro: el país recibe a los mismos que despide.
    const f = [...filas('censo-2007-tomo-iv').values()], suma = (k: string) => f.reduce((n, x) => n + x[k]!, 0)
    expect(suma('nacio_otro')).toBe(suma('viven_fuera')); expect(suma('nacio_otro') + suma('nacio_pais') + suma('nacio_aqui')).toBe(5744113)
  })
  it('las gráficas se pueden dibujar en todos los lugares', () => {
    expect([marcas(9.9, true), marcas(9.9), marcas(3.3, true)]).toEqual([[0, 5], [0, 2.5, 5, 7.5], [0, 1, 2, 3]])
    for (const { codigo: t } of TERRITORIOS) for (const g of [lineas(d.serie('nacimientos').periodos, [{ nombre: '', color: '', valores: d.de('nacimientos', t), rotular: true }], { ancho: 340, alto: 220, tam: 13 }), columnas(d.serie('perdida_arboles').periodos, d.de('perdida_arboles', t), { ancho: 340, alto: 220, tam: 13 }, { promedio: true }), 
      ...categorias(d).flatMap((tema) => { const g = graficasDe(d, tema, t); return [pares(g.pares, { ancho: 340, tam: 13 }), movimientos(g.movimientos, g.colores, { ancho: 340, tam: 13 })] }), piramide(gente.grupos, edadesDe(gente, t, 2007), edadesDe(gente, t, 2024), { ancho: 340, alto: 400, tam: 13 })])
      expect(JSON.stringify(g.trazos), t).not.toMatch(/NaN|null|Infinity/)
  })
})

describe('visitas', () => {
  it('reconoce programas de IA y buscadores, y no confunde a una persona', () => {
    const de = (ua: string) => { const q = programa(new Request('https://x.prueba/', { headers: { 'User-Agent': ua } })); return q && `${q.tipo}.${q.nombre}` }
    expect(['Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)', 'Mozilla/5.0 (compatible; ChatGPT-User/1.0)', 'Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)', 'Mozilla/5.0 (compatible; Claude-User/1.0)',
      'Mozilla/5.0 (compatible; PerplexityBot/1.0)', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'Mozilla/5.0 (compatible; bingbot/2.0)', 'cosa-crawler/3'].map(de))
      .toEqual(['ia.chatgpt', 'ia.chatgpt', 'ia.claude', 'ia.claude', 'ia.perplexity', 'buscador.google', 'buscador.bing', 'buscador.otro'])
    expect(['Mozilla/5.0 (Linux; Android 14; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1 [FBAN/FBIOS]', 'Mozilla/5.0 (Linux; Android 10; CUBOT X30) Chrome/120', ''].map(de)).toEqual([undefined, undefined, undefined, undefined])
  })
  it('junta lo contado en un solo envío y no se rompe si falla', async () => {
    vi.useFakeTimers({ now: 1_000_000 })
    const enviado: string[] = [], enviar = async (t: string) => { enviado.push(t) }, sumar = contador(20_000)
    await sumar([['pagina', 'mapa']], enviar)
    const a = sumar([['pagina', 'mapa'], ['pagina', 'historia']], enviar), b = sumar([['pagina', 'mapa']], enviar)
    expect(enviado).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(20_000)
    await Promise.all([a, b])
    expect(enviado.map((t) => JSON.parse(t))).toEqual([[['pagina', 'mapa', 1]], [['pagina', 'mapa', 2], ['pagina', 'historia', 1]]])
    const queja = vi.spyOn(console, 'error').mockReturnValue(undefined)
    await vi.advanceTimersByTimeAsync(30_000)
    await expect(sumar([['pagina', 'mapa']], () => Promise.reject(new Error('sin base')))).resolves.toBeUndefined()
    queja.mockRestore(); vi.useRealTimers()
  })
  it('de dónde llegó la visita se envía en grupos, nunca el enlace', () => {
    const de = (r: string) => llegada(r, 'sitio.prueba')
    expect(['', 'https://sitio.prueba/historia', 'https://www.google.com/', 'https://l.facebook.com/l.php?u=1', 'https://m.youtube.com/watch?v=1', 'https://chatgpt.com/', 'https://gemini.google.com/app', 'https://rauldubon.org/x', 'https://facebook.com.malo.prueba/', 'no es un enlace'].map(de))
      .toEqual(['directo', 'directo', 'google', 'facebook', 'youtube', 'ia', 'ia', 'rauldubon', 'otro', 'directo'])
  })
  it('las pantallas de quien recolecta y del personal no se cuentan', () => {
    expect(['/', '/publicacion/PRE-1', '/analisis', '/historia', '/ambiente', '/transporte'].map(pagina)).toEqual(['mapa', 'publicacion', 'analisis', 'historia', 'ambiente', 'transporte'])
    expect(['/recolectar', '/unirse', '/organizaciones', '/cualquier-cosa'].map(pagina)).toEqual([undefined, undefined, undefined, undefined])
  })
})

describe('punto de una noticia', () => {
  const sitio = (nombre: string, que = 'Cantón') => ({ nombre, que, lon: -89, lat: 13.7 })
  it('reconoce el nombre aunque cambien las tildes, las mayúsculas o la palabra que dice qué es', () => {
    expect(limpio('Cantón El Pinalón')).toBe(limpio('el pinalon'))
    const sitios = [sitio('El Pinalón'), sitio('El Pino'), sitio('Centro Escolar Caserío Los Ranchos, Cantón El Pinalón', 'Escuela')]
    expect(coinciden('Caserío Los Ranchos, cantón El Pinalón', sitios).map((s) => s.nombre)).toEqual([sitios[2]!.nombre, 'El Pinalón'])
    expect(coinciden('Colonia que no existe', sitios)).toEqual([])
    expect(coinciden('El', sitios)).toEqual([])
  })
  it('solo propone lugares que están dentro del territorio elegido', async () => {
    vi.stubGlobal('fetch', async (u: string) => new Response(readFileSync(`public${u}`)))
    const deSanSalvador = await sitiosDe('SV-SS-CENTRO-SAN-SALVADOR'), deUsulutan = await sitiosDe('SV-US-ESTE-USULUTAN')
    vi.unstubAllGlobals()
    expect(deSanSalvador.length).toBeGreaterThan(50)
    expect(deUsulutan.length).toBeGreaterThan(20)
    for (const s of deSanSalvador) if (Math.abs(s.lon + 89.2) > 0.12 || Math.abs(s.lat - 13.69) > 0.12) expect.fail(JSON.stringify(s))
    for (const s of deUsulutan) if (Math.abs(s.lon + 88.45) > 0.25 || Math.abs(s.lat - 13.35) > 0.25) expect.fail(JSON.stringify(s))
  })
})

describe('versión en texto', () => {
  const malo = '<img src=x onerror=alert(1)>"\''
  const datos: Record<string, unknown> = {
    datos_mapa: { indicadores: ['poblacion', 'pobreza'], valores: { 'SV-MO': [100, 31.4], 'SV-MO-NORTE': [60, null] } },
    indicadores: [{ codigo: 'poblacion', tema: 'Población', nombre: malo, unidad: 'personas', descripcion: '', nivel: 3, niveles: [1, 2, 3], decimales: 0, periodo: 2024, fuente: 'Censo', institucion: 'BCR', enlace: 'javascript:alert(1)', nota: '' },
      { codigo: 'pobreza', tema: 'Ingresos', nombre: 'Pobreza', unidad: '% de hogares', descripcion: '', nivel: 1, niveles: [1], decimales: 1, periodo: 2025, fuente: 'Encuesta', institucion: 'BCR', enlace: 'https://a.prueba/', nota: '' }],
    casos_prensa: [{ codigo: 'PRE-1', categoria: 'agua', territorio: 'SV-MO-NORTE', nivel: 2, lugar: malo, publicado: '2026-01-02', hogares: 'no_se', resumen: malo, gestion: 'sin_gestion', medio: malo, titulo: malo, enlace: 'javascript:alert(1)', consultado: '2026-01-02' }],
    ambiente: [{ codigo: 'rio', nombre: malo, tipo: 'agua', estado: 'abierto', desde: 2020, territorio: 'SV-MO-NORTE-PERQUIN', lugar: malo, lon: null, lat: null, precision: 'distrito', resumen: malo, situacion: malo, nota: malo, fuentes: [{ nombre: malo, titulo: malo, enlace: 'javascript:alert(1)', publicado: null }] }],
    estudios: [{ codigo: 'estudio', autores: malo, anio: 2020, titulo: malo, publicado_en: malo, tipo: 'tesis', enlace: 'javascript:alert(1)', abierto: true, resumen: malo, casos: ['rio'] }, { codigo: 'pais', autores: malo, anio: 2020, titulo: malo, publicado_en: malo, tipo: 'articulo', enlace: 'https://c.prueba/', abierto: false, resumen: malo, casos: [] }],
    series: JSON.parse(readFileSync('public/geo/series.json', 'utf8')),
    mapa_publico: [], categorias: [{ codigo: 'agua', nombre: 'Agua', ayuda: '', sensible: false }],
    historia: { fuentes: [{ codigo: 'f', nombre: malo, enlace: 'https://b.prueba/"onclick="x', respaldo: 1 }], hechos: [{ codigo: 'h', nombre: malo, desde: '1981-01-02', hasta: '1981-01-02', territorio: 'SV-MO-NORTE-PERQUIN', lugar: malo, lon: null, lat: null, precision: 'distrito', resumen: malo, atribucion: '', nota: '', fuentes: [{ fuente: 'f', minimo: 2, maximo: 2, detalle: malo }] }] },
  }
  const leer: Lector = async <T>(f: string) => datos[f] as T
  const pide = async (camino: string) => { const r = await atenderTexto('https://sitio.prueba', camino, leer); return r && { estado: r.status, cuerpo: await r.text(), cabeceras: r.headers } }
  it('ningún texto de la base se convierte en código', async () => {
    for (const c of ['/texto', '/texto/datos', '/texto/casos', '/texto/historia', '/texto/ambiente', '/texto/internet', '/texto/transporte', '/texto/series', '/texto/SV-MO', '/texto/SV-MO-NORTE', '/texto/SV-MO-NORTE-PERQUIN']) {
      const r = (await pide(c))!
      expect(r.estado, c).toBe(200)
      expect(r.cuerpo, c).not.toMatch(/<img|<script|javascript:|"onclick/i)
      expect(r.cabeceras.get('content-security-policy'), c).toContain("default-src 'none'")
    }
  })
  it('un lugar trae sus datos, sus casos y su historia, y dice cuándo falta un dato', async () => {
    const dep = (await pide('/texto/SV-MO'))!.cuerpo, mun = (await pide('/texto/SV-MO-NORTE'))!.cuerpo, dis = (await pide('/texto/SV-MO-NORTE-PERQUIN'))!.cuerpo
    expect(dep).toContain('31.4% de hogares')
    expect(mun).not.toContain('Pobreza')
    expect(mun).toMatch(/Casos: 1[\s\S]*conflicto armado: 1/)
    expect(dis).toMatch(/Sin dato[\s\S]*Casos: 0[\s\S]*ambientales: 1[\s\S]*conflicto armado: 1/)
  })
  it('cada lugar trae sus series, y si el archivo falla la página sale igual', async () => {
    const dis = (await pide('/texto/SV-MO-NORTE-PERQUIN'))!.cuerpo, sin = await atenderTexto('https://sitio.prueba', '/texto/SV-MO', <T>(f: string) => (f === 'series' ? Promise.reject(new Error('no está')) : leer<T>(f)))
    expect(dis).toMatch(/Cómo ha cambiado[\s\S]*En 2007, Perquín era un municipio[\s\S]*Censos de 2007 y 2024[\s\S]*Año por año[\s\S]*Nacimientos/)
    expect(sin!.status).toBe(200)
    expect(await sin!.text()).not.toContain('Cómo ha cambiado')
  })
  it('una dirección rara no llega a la base', async () => {
    for (const c of ['/texto/SV', '/texto/no-existe', '/texto/..%2f', "/texto/SV-MO'--", '/texto/', '/textos']) expect((await pide(c))?.estado ?? 404, c).toBe(404)
    expect((await atenderTexto('https://sitio.prueba', '/texto', () => Promise.reject(new Error('clave secreta'))))!.status).toBe(503)
  })
  it('la guía para IA y el mapa del sitio llevan a páginas que existen', async () => {
    const guia = (await pide('/llms.txt'))!.cuerpo, mapa = (await pide('/sitemap.xml'))!.cuerpo
    for (const [, camino] of guia.matchAll(/https:\/\/sitio\.prueba(\/texto[^)`\s]*)/g)) if (!camino!.endsWith('CODIGO')) expect((await pide(camino!))!.estado, camino).toBe(200)
    expect(mapa.match(/<loc>/g)).toHaveLength(16 + 14 + 44 + 262)
    expect(mapa).not.toMatch(/recolectar|organizaciones|unirse|api/)
    expect(['/', '/historia', '/ambiente', '/transporte', '/publicacion/PRE-1', '/analisis', '/privacidad', '/recolectar'].map(equivalente)).toEqual(['/texto', '/texto/historia', '/texto/ambiente', '/texto/transporte', '/texto/casos', '/texto/datos', null, null])
  })
})
