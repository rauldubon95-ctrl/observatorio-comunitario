import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Compartir } from '../componentes/Compartir.tsx'
import { Link } from 'react-router'
import { feature, merge } from 'topojson-client'
import type { MultiPolygon, Polygon } from 'topojson-specification'
import { Brecha } from '../componentes/Brecha.tsx'
import { Series } from '../componentes/Series.tsx'
import { Aviso, Campo, Descarga, fechaCorta, Opciones, Tabla, useAccion, useCarga } from '../componentes/ui.tsx'
import { cargarDatos, mediana, NIVELES, numero, PALETAS, relacion, rotulo, type DatosMapa } from '../lib/capas.ts'
import { contarDescarga } from '../lib/contar.ts'
import { aCsv, descargar } from '../lib/csv.ts'
import { cargarTopo } from '../lib/dibujo.ts'
import { corto, fichaCuadro } from '../lib/fichas.ts'
import { consultar } from '../lib/publico.ts'
import { archivoSeries } from '../lib/informeSeries.ts'
import { armarSeries } from '../lib/series.ts'
import { hijos, nombreZona, ruta, territorio } from '../lib/territorio.ts'
import type { CasoPrensa, Categoria, Indicador, Nivel, Publicacion } from '../lib/tipos.ts'
import { PAIS, SITIO } from '../sitio.ts'

type Presion = { nombre: string; tipo: string; km2: number; distritos: string[]; personas: number | null; densidad: number | null; sin_sanitario: number | null; recoleccion_basura: number | null }
/** Lo que falta se dice; nunca se muestra como cero. */
const dato = (n: number | null | undefined, decimales = 0, unidad = '') => (n === null || n === undefined ? 'Sin dato' : numero(n, decimales) + unidad)
const cuantos = (n: number, uno: string, varios: string) => `${numero(n)} ${n === 1 ? uno : varios}`

/** Un cuadro del análisis. La página y el archivo que se descarga salen de las mismas filas. */
function Cuadro({ titulo, columnas, filas, fuerte = 1, notas, children }: { titulo: string; columnas: string[]; filas: { clave: string; celdas: string[] }[]; fuerte?: number; notas: string[]; children?: ReactNode }) {
  const primera = columnas.length > 5 ? 0.24 : 0.4
  return (
    <>
      <Tabla nombre={titulo}>
        <thead><tr>{columnas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{filas.map((f) => <tr key={f.clave}>{f.celdas.map((x, i) => (i ? <td key={i} className={i === fuerte ? 'font-semibold' : ''}>{x}</td> : <th key={i} scope="row" className="font-normal">{x}</th>))}</tr>)}</tbody>
      </Tabla>
      {children}
      <div className="mt-4"><Descarga tipo="cuadro" que="este cuadro" crear={(f) => fichaCuadro(f, titulo, '', columnas.map((c, i) => ({ titulo: c, ancho: i ? (1 - primera) / (columnas.length - 1) : primera, derecha: i > 0 })), filas.map((x) => ({ celdas: x.celdas, fuerte })), notas)} /></div>
    </>
  )
}

/** Todo se calcula al abrir la página con lo que hay en la base: si cambia un dato o se agrega una noticia, cambia el análisis. */
export default function Analisis() {
  const { datos, error } = useCarga(async () => {
    // Las series viven en un archivo aparte: si no carga, el resto de la página se ve igual.
    const [casos, categorias, capas, presion, archivo] = await Promise.all([consultar<CasoPrensa[]>('casos_prensa'), consultar<Categoria[]>('categorias'), cargarDatos(), consultar<Presion[]>('presion_agua'), archivoSeries().catch(() => undefined)])
    return { casos, categorias, capas, presion, series: archivo && armarSeries(archivo, capas) }
  }, [])
  // Un enlace puede llevar directo a una parte: /analisis#internet.
  useEffect(() => { if (datos && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView() }, [datos])
  if (error) return <div className="mx-auto max-w-5xl px-4 py-8"><Aviso tipo="error">{error}</Aviso></div>
  if (!datos) return <p className="p-8 text-center text-suave">Cargando…</p>
  const { casos, categorias, capas, presion, series } = datos, { indicadores } = capas
  const [chorro, diaria, escasa] = ['agua_chorro', 'agua_diaria', 'agua_escasa'].map((i) => capas.de(i)) as [Map<string, number>, Map<string, number>, Map<string, number>]
  const temas = categorias.map((k) => { const x = casos.filter((p) => p.categoria === k.codigo); return { nombre: k.nombre, n: x.length, zonas: new Set(x.map((p) => p.territorio)).size, departamentos: new Set(x.map((p) => ruta(p.territorio)[1]!.codigo)).size } })
    .filter((x) => x.n).sort((a, b) => b.n - a.n)
  const fechas = casos.map((p) => p.publicado).sort()
  const agua = [...new Set(casos.filter((p) => p.categoria === 'agua' && chorro.has(p.territorio)).map((p) => p.territorio))].map((t) => ({ t, valor: chorro.get(t)! })).sort((a, b) => (escasa.get(b.t) ?? 0) - (escasa.get(a.t) ?? 0) || b.valor - a.valor)
  const mitad = Math.round(mediana(chorro.values()) * 10) / 10, arriba = agua.filter((x) => x.valor >= mitad).length
  const seco = agua.filter((x) => (escasa.get(x.t) ?? 0) >= 50).length
  const conChorroSinAgua = [...chorro].filter(([t, v]) => v >= mitad && (diaria.get(t) ?? 100) < 50).length
  const buscar = (c: string) => indicadores.find((i) => i.codigo === c), censo = buscar('agua_chorro')
  const enDepartamento = (c: string, t: string, decimales = 0, unidad = '') => dato(capas.en(c, t), decimales, unidad)
  const siembra = [...capas.de('maiz_qq', 1)].sort((a, b) => b[1] - a[1]), total = siembra.reduce((n, x) => n + x[1], 0)
  const escuelas = [...capas.de('matricula', 1)].sort((a, b) => b[1] - a[1]), estudiantes = escuelas.reduce((n, x) => n + x[1], 0)
  const pobreza = [...capas.de('pobreza', 1)].sort((a, b) => b[1] - a[1])
  const internet = [...capas.de('internet', 1)].sort((a, b) => b[1] - a[1])
  const citar = (c: string) => { const i = buscar(c); return i ? `Fuente: ${i.fuente}, ${i.institucion}, ${i.periodo}. ${i.nota}` : '' }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 [&_h2]:mt-12 [&_h2]:border-b-2 [&_h2]:border-tinta [&_h2]:pb-2 [&_td]:py-2 [&_td]:pr-3 [&_th]:py-2 [&_th]:pr-3 [&_tr]:border-b [&_tr]:border-linea [&_tr]:align-top">
      <h1>Análisis</h1>
      <p className="texto mt-2 text-suave">Se calcula al abrir esta página con los datos vigentes. Si se agrega una noticia o se corrige un dato, cambia solo. Cada cuadro se puede descargar.</p>
      <nav aria-label="Partes de esta página" className="mt-4 flex flex-wrap gap-x-5 gap-y-1 [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center">{series && <a href="#series">Series de tiempo</a>}{indicadores.length > 0 && <><a href="#comparar">Comparar territorios</a><a href="#cruzar">Cruzar dos datos</a><a href="#archivos">Llevar los datos</a></>}</nav>
      <div className="mt-4"><Compartir que="esta página" texto={`Internet, agua, escuelas, pobreza y producción, por territorio, en el ${SITIO.nombre}.`} camino="/analisis" /></div>

      {series && <Series series={series} capas={capas} />}
      {indicadores.length > 0 && <><Comparar capas={capas} /><Cruzar capas={capas} /></>}

      {internet.length > 0 && capas.de('uso_internet').size > 0 && (
        <>
          <h2 id="internet" className="scroll-mt-4">Internet: el promedio del país esconde la distancia</h2>
          <Brecha capas={capas} />
          <Cuadro titulo="Internet por departamento" columnas={['Departamento', 'Hogares con internet en la casa', 'Personas que usan internet', 'Hogares con computadora', 'Hogares sin internet ni computadora']}
            filas={internet.map(([t, n]) => ({ clave: t, celdas: [territorio(t)!.nombre, `${numero(n, 1)}%`, enDepartamento('uso_internet', t, 1, '%'), enDepartamento('computadora', t, 1, '%'), enDepartamento('sin_conexion', t, 1, '%')] }))} notas={[citar('internet')]}>
            <p className="mt-3 text-sm text-suave">{citar('internet')} El censo no preguntó qué tan rápido es el internet, cuánto cuesta ni si alcanza el saldo. Un promedio de departamento también esconde diferencias entre sus distritos: para verlas, elija «Hogares con internet residencial» en el <Link to="/">mapa</Link>.</p>
          </Cuadro>
        </>
      )}

      {escuelas.length > 0 && (
        <>
          <h2>Escuelas y estudiantes por departamento</h2>
          <p className="texto mt-3">Los centros públicos tienen {numero(estudiantes)} estudiantes. {territorio(escuelas[0]![0])?.nombre} y {territorio(escuelas[1]?.[0] ?? '')?.nombre} reúnen el {numero(100 * (escuelas[0]![1] + (escuelas[1]?.[1] ?? 0)) / estudiantes, 1)}%. La lista de escuelas de cada lugar está en su ficha, en el <Link to="/">mapa</Link>.</p>
          <Cuadro titulo="Escuelas y estudiantes por departamento" columnas={['Departamento', 'Centros', 'Estudiantes', 'Docentes', 'Estudiantes por docente', 'Fuera de la escuela, 6 a 17 años', 'Años de estudio']} fuerte={2}
            filas={escuelas.map(([t, n]) => ({ clave: t, celdas: [territorio(t)!.nombre, enDepartamento('escuelas', t), numero(n), enDepartamento('docentes', t), enDepartamento('alumnos_docente', t, 1), enDepartamento('fuera_escuela', t, 1, '%'), enDepartamento('escolaridad', t, 1)] }))}
            notas={[citar('matricula'), citar('fuera_escuela')]}><p className="mt-3 text-sm text-suave">{citar('matricula')} Fuera de la escuela y años de estudio: censo de 2024.</p></Cuadro>
        </>
      )}

      {pobreza.length > 0 && (
        <>
          <h2>Pobreza, ingresos y remesas</h2>
          <p className="texto mt-3">{territorio(pobreza[0]![0])?.nombre} tiene la mayor parte de hogares en pobreza ({numero(pobreza[0]![1], 1)}%) y {territorio(pobreza.at(-1)![0])?.nombre} la menor ({numero(pobreza.at(-1)![1], 1)}%). La última columna muestra cuánto llega en remesas por cada habitante, incluidos quienes no reciben.</p>
          <Cuadro titulo="Pobreza, ingresos y remesas por departamento" columnas={['Departamento', 'Hogares en pobreza', 'En pobreza extrema', 'Ingreso por hogar al mes', 'Desempleo', 'Hogares con remesas', 'Remesas por habitante al año']}
            filas={pobreza.map(([t, n]) => ({ clave: t, celdas: [territorio(t)!.nombre, `${numero(n, 1)}%`, enDepartamento('pobreza_extrema', t, 1, '%'), `$${enDepartamento('ingreso_hogar', t)}`, enDepartamento('desempleo', t, 1, '%'), enDepartamento('remesas', t, 1, '%'), `$${enDepartamento('remesas_persona', t)}`] }))}
            notas={[citar('pobreza'), citar('remesas_persona')]}><p className="mt-3 text-sm text-suave">{citar('pobreza')} {citar('remesas_persona')} Los hogares con remesas vienen del censo de 2024.</p></Cuadro>
        </>
      )}

      <h2>De qué tratan los casos</h2>
      {casos.length > 0 ? (
        <>
          <p className="texto mt-3">{cuantos(casos.length, 'caso tomado', 'casos tomados')} de la prensa, publicados entre el {fechaCorta(fechas[0]!)} y el {fechaCorta(fechas.at(-1)!)}.</p>
          <Cuadro titulo="Casos por tema" columnas={['Tema', 'Casos', 'Lugares', 'Departamentos']} filas={temas.map((x) => ({ clave: x.nombre, celdas: [x.nombre, String(x.n), String(x.zonas), String(x.departamentos)] }))}
            notas={['No es una muestra del país. Un tema con más casos es un tema que la prensa cubrió más, no necesariamente el más frecuente.']}><p className="mt-3 text-sm text-suave">No es una muestra del país. Un tema con más casos es un tema que la prensa cubrió más, no necesariamente el más frecuente.</p></Cuadro>
        </>
      ) : <p className="mt-3 text-suave">Todavía no hay casos publicados.</p>}

      {agua.length > 0 && censo && (
        <>
          <h2>Tener chorro no es lo mismo que recibir agua</h2>
          <p className="texto mt-3">De los {cuantos(agua.length, 'distrito con casos', 'distritos con casos')} de agua, <strong>{arriba}</strong> {arriba === 1 ? 'tiene' : 'tienen'} una cobertura de chorro igual o mayor que la del distrito que queda a la mitad del país ({numero(mitad, 1)}%).{escasa.size > 0 && <> En <strong>{seco}</strong>, la mitad o más de las viviendas con suministro recibe agua cada tres días o menos.</>}</p>
          {diaria.size > 0 && <p className="texto mt-3">No pasa solo donde hay noticias: en <strong>{conChorroSinAgua}</strong> de los {chorro.size} distritos del país la cobertura de chorro también es igual o mayor que esa, y aun así menos de la mitad de las viviendas con suministro recibe agua todos los días.</p>}
          <Cuadro titulo="Agua en los distritos con casos" columnas={['Distrito', 'Tienen chorro', 'Reciben agua todos los días', 'Cada tres días o menos']} fuerte={3}
            filas={agua.map((x) => ({ clave: x.t, celdas: [nombreZona(x.t), `${numero(x.valor, 1)}%`, dato(diaria.get(x.t), 1, '%'), dato(escasa.get(x.t), 1, '%')] }))} notas={[citar('agua_chorro')]}>
            <p className="mt-3 text-sm text-suave">Fuente: <a href={censo.enlace} rel="noreferrer">{censo.fuente}</a>. Los días de servicio se preguntaron a las viviendas que se abastecen por cañería, chorro público, vecino o pipa. Es el dato de todo el distrito en {censo.periodo}, no de la comunidad del caso ni de la fecha de la noticia. Con tan pocos casos esto describe, no demuestra una relación.</p>
          </Cuadro>
        </>
      )}

      {presion.length > 0 && censo && (
        <>
          <h2>Población alrededor de lagos y embalses</h2>
          <p className="texto mt-3">Cuenta a quienes viven en los distritos que llegan a menos de 500 metros de la orilla. Más gente, menos servicio sanitario y menos recolección de basura significan más presión posible sobre el agua.</p>
          <Cuadro titulo="Población alrededor de lagos y embalses" columnas={['Lago o embalse', 'Superficie', 'Distritos', 'Personas', 'Habitantes por km²', 'Viviendas sin servicio sanitario', 'Viviendas con recolección de basura']} fuerte={3}
            filas={presion.map((x) => ({ clave: x.nombre, celdas: [x.nombre, `${numero(x.km2, 1)} km²`, String(x.distritos.length), dato(x.personas), dato(x.densidad), dato(x.sin_sanitario, 1, '%'), dato(x.recoleccion_basura, 1, '%')] }))}
            notas={['Suma distritos completos, también a quienes viven lejos del agua, y por eso exagera donde hay una ciudad grande. No mide contaminación.', `Fuentes: censo de ${censo.periodo} y © colaboradores de OpenStreetMap.`]}>
            <p className="mt-3 text-sm text-suave">Es una medida gruesa: suma distritos completos, también a quienes viven lejos del agua, y por eso exagera donde hay una ciudad grande, como en Coatepeque con Santa Ana. Los porcentajes de vivienda se promedian según la población de cada distrito. En Güija no se cuenta la orilla de Guatemala. No mide contaminación. Fuentes: censo de {censo.periodo} y <a href="https://www.openstreetmap.org/copyright" rel="noreferrer">© colaboradores de OpenStreetMap</a>.</p>
          </Cuadro>
        </>
      )}

      {siembra.length > 0 && (
        <>
          <h2>Qué produce cada departamento</h2>
          <p className="texto mt-3">{territorio(siembra[0]![0])?.nombre} y {territorio(siembra[1]?.[0] ?? '')?.nombre} cosecharon el {numero(100 * (siembra[0]![1] + (siembra[1]?.[1] ?? 0)) / total, 1)}% del maíz del país. El rendimiento muestra otra cosa: cuánto se obtiene por cada manzana.</p>
          <Cuadro titulo="Producción agrícola por departamento" columnas={['Departamento', 'Maíz, quintales', 'Parte del país', 'Quintales por manzana', 'Frijol, quintales', 'Café, manzanas', 'Caña, manzanas']}
            filas={siembra.map(([t, qq]) => ({ clave: t, celdas: [territorio(t)!.nombre, numero(qq), `${numero(100 * qq / total, 1)}%`, enDepartamento('rendimiento_maiz', t, 1), enDepartamento('frijol_qq', t), enDepartamento('cafe_mz', t), enDepartamento('cana_mz', t)] }))} notas={[citar('maiz_qq')]}>
            <p className="mt-3 text-sm text-suave">Fuente: V Censo Agropecuario y I de Pesca 2025, Banco Central de Reserva. Maíz, frijol y caña: de mayo de 2024 a abril de 2025. Café: área cultivada de octubre de 2023 a septiembre de 2024.</p>
          </Cuadro>
        </>
      )}

      <ParaLlevar capas={capas} />

      <h2>Fuentes de las capas</h2>
      <ul className="mt-3 space-y-3">{[...new Map(indicadores.map((i) => [i.fuente, i])).values()].map((i) => <li key={i.fuente}><a href={i.enlace} rel="noreferrer">{i.fuente}</a>, {i.institucion}. <span className="text-suave">{i.nota}</span></li>)}</ul>
    </div>
  )
}

const ESCALA = { 3: 'Distrito', 2: 'Municipio', 1: 'Departamento' }
const Elegir = ({ etiqueta, valor, cambiar, lista }: { etiqueta: string; valor: string; cambiar: (c: string) => void; lista: Indicador[] }) => (
  <Campo etiqueta={etiqueta}>{(p) => <select {...p} value={valor} onChange={(e) => cambiar(e.target.value)}>{[...new Set(lista.map((i) => i.tema))].map((t) => <optgroup key={t} label={t}>{lista.filter((i) => i.tema === t).map((i) => <option key={i.codigo} value={i.codigo}>{i.nombre}</option>)}</optgroup>)}</select>}</Campo>
)
const nombreCorto = (t: string) => { const x = territorio(t)!; return x.nivel === 3 ? `${x.nombre} (${ruta(t)[1]!.nombre})` : x.nombre }

/** Ordena los territorios por cualquier dato. */
function Comparar({ capas }: { capas: DatosMapa }) {
  const [nivel, setNivel] = useState<Nivel>(2), [elegido, setElegido] = useState('carencias'), [zona, setZona] = useState(''), [menor, setMenor] = useState(false), [todos, setTodos] = useState(false)
  const lista = capas.indicadores.filter((i) => i.niveles.includes(nivel)), i = lista.find((x) => x.codigo === elegido) ?? lista[0]
  if (!i) return null
  const filas = [...capas.de(i.codigo, nivel)].filter(([t]) => !zona || t.startsWith(`${zona}-`)).sort((a, b) => (menor ? a[1] - b[1] : b[1] - a[1])), vistas = todos ? filas : filas.slice(0, 14)
  const maximo = Math.max(...filas.map((f) => f[1]), 1e-9), color = PALETAS[i.tema]?.[2] ?? '#6276cf', { varios } = NIVELES[nivel]
  const titulo = `${i.nombre}, por ${NIVELES[nivel].uno}${zona ? `. ${nombreZona(zona)}` : ''}`
  return (
    <section>
      <h2 id="comparar" className="scroll-mt-4">Comparar territorios</h2>
      <p className="texto mt-3">Elija un dato y vea qué lugares tienen más o menos.</p>
      <div className="mt-4 space-y-4">
        <Opciones nombre="nivel" leyenda="Comparar por" valores={ESCALA} valor={String(nivel)} cambiar={(v) => { setNivel(Number(v) as Nivel); if (v === '1') setZona('') }} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Elegir etiqueta="Dato a comparar" valor={i.codigo} cambiar={setElegido} lista={lista} />
          <Campo etiqueta="Dentro de">{(p) => <select {...p} value={zona} disabled={nivel === 1} onChange={(e) => setZona(e.target.value)}><option value="">Todo {PAIS.nombre}</option>{hijos(PAIS.codigo).map((t) => <option key={t.codigo} value={t.codigo}>{t.nombre}</option>)}</select>}</Campo>
          <Campo etiqueta="Orden">{(p) => <select {...p} value={menor ? 'menor' : 'mayor'} onChange={(e) => setMenor(e.target.value === 'menor')}><option value="mayor">De mayor a menor</option><option value="menor">De menor a mayor</option></select>}</Campo>
        </div>
      </div>
      <Tabla nombre={titulo}>
        <thead><tr><th>Puesto</th><th>{ESCALA[nivel]}</th><th colSpan={2}>{rotulo(i)}</th></tr></thead>
        <tbody>{vistas.map(([t, v], n) => <tr key={t}><td className="w-16">{n + 1}</td><th scope="row" className="font-normal">{nombreCorto(t)}</th><td className="w-24 font-semibold">{corto(v, i)}</td>
          <td className="hidden w-2/5 sm:table-cell" aria-hidden><svg viewBox="0 0 200 16" preserveAspectRatio="none" className="h-4 w-full"><rect width={Math.max(1, (200 * v) / maximo)} height="16" rx="1" fill={color} /></svg></td></tr>)}</tbody>
      </Tabla>
      {filas.length > 14 && <button type="button" className="mt-2 min-h-11 font-semibold text-anil-4 underline underline-offset-3" onClick={() => setTodos(!todos)}>{todos ? 'Ver solo los primeros' : `Ver los ${filas.length} ${varios}`}</button>}
      <p className="mt-2 text-sm text-suave">{i.descripcion} Fuente: <a href={i.enlace} rel="noreferrer">{i.fuente}</a>, {i.institucion}. {i.nota}{nivel < 3 && i.nivel === 3 && ' Los valores por municipio y departamento se calculan con los de sus distritos.'}</p>
      <div className="mt-4"><Descarga tipo="cuadro" que="esta comparación" crear={(f) => fichaCuadro(f, titulo, `${menor ? 'De menor a mayor' : 'De mayor a menor'}. ${vistas.length < filas.length ? `Los primeros ${vistas.length} de ${filas.length}.` : `${filas.length} ${varios}.`}`,
        [{ titulo: 'Puesto', ancho: 0.12 }, { titulo: ESCALA[nivel], ancho: 0.58 }, { titulo: `${i.unidad}, ${i.periodo}`, ancho: 0.3, derecha: true }], vistas.map(([t, v], n) => ({ celdas: [String(n + 1), nombreCorto(t), corto(v, i)], fuerte: 2 })), [i.descripcion, `Fuente: ${i.fuente}, ${i.institucion}. ${i.nota}`])} /></div>
    </section>
  )
}

const fuerza = (r: number) => { const a = Math.abs(r); return a < 0.2 ? 'casi no hay relación' : `la relación es ${a < 0.4 ? 'débil' : a < 0.6 ? 'media' : a < 0.8 ? 'fuerte' : 'muy fuerte'}` }
/** Números redondos (1, 2 o 5 por una potencia de diez) dentro de un eje. */
function marcas({ min, max }: { min: number; max: number }) {
  const crudo = (max - min) / 5, base = 10 ** Math.floor(Math.log10(crudo)), paso = base * ([1, 2, 5].find((k) => k * base >= crudo) ?? 10)
  return Array.from({ length: Math.floor(max / paso) - Math.ceil(min / paso) + 1 }, (_, n) => (Math.ceil(min / paso) + n) * paso)
}
/** Pone dos datos frente a frente, un punto por territorio. */
function Cruzar({ capas }: { capas: DatosMapa }) {
  const [nivel, setNivel] = useState<Nivel>(3), [a, setA] = useState('escolaridad'), [b, setB] = useState('carencias'), [sobre, setSobre] = useState('')
  const lista = capas.indicadores.filter((i) => i.niveles.includes(nivel)), ia = lista.find((i) => i.codigo === a) ?? lista[0], ib = lista.find((i) => i.codigo === b) ?? lista[1]
  const puntos = useMemo(() => (ia && ib ? [...capas.de(ia.codigo, nivel)].flatMap(([t, x]) => { const y = capas.en(ib.codigo, t); return y === undefined ? [] : [{ t, x, y }] }) : []), [capas, ia, ib, nivel])
  if (!ia || !ib || puntos.length < 5) return null
  const r = relacion(puntos.map((p) => [p.x, p.y])), eje = (v: number[]) => { const m = Math.max(...v), n = Math.min(...v), margen = (m - n) * 0.03 || 1; return { min: n >= 0 ? Math.max(0, n - margen) : n - margen, max: m + margen } }
  const ex = eje(puntos.map((p) => p.x)), ey = eje(puntos.map((p) => p.y)), X = (v: number) => 58 + ((v - ex.min) / (ex.max - ex.min)) * 520, Y = (v: number) => 330 - ((v - ey.min) / (ey.max - ey.min)) * 310
  const ver = puntos.find((p) => p.t === sobre)
  return (
    <section>
      <h2 id="cruzar" className="scroll-mt-4">Cruzar dos datos</h2>
      <p className="texto mt-3">Cada punto es un {NIVELES[nivel].uno}. Si los puntos suben o bajan juntos, los dos datos se mueven a la par.</p>
      <div className="mt-4 space-y-4">
        <Opciones nombre="cruce" leyenda="Un punto por" valores={ESCALA} valor={String(nivel)} cambiar={(v) => { setNivel(Number(v) as Nivel); setSobre('') }} />
        <div className="grid gap-3 sm:grid-cols-2"><Elegir etiqueta="Dato horizontal" valor={ia.codigo} cambiar={setA} lista={lista} /><Elegir etiqueta="Dato vertical" valor={ib.codigo} cambiar={setB} lista={lista} /></div>
      </div>
      <p className="texto mt-5 text-lg">Entre {puntos.length} {NIVELES[nivel].varios}, <strong>{fuerza(r)}</strong>{Math.abs(r) >= 0.2 && (r > 0 ? ': donde hay más de uno, suele haber más del otro' : ': donde hay más de uno, suele haber menos del otro')} ({numero(r, 2)} en una escala de -1 a 1).</p>
      <svg viewBox="0 0 600 385" className="mt-3 w-full max-w-3xl" role="img" aria-label={`${ia.nombre} frente a ${ib.nombre.toLowerCase()} en ${puntos.length} ${NIVELES[nivel].varios}. Relación: ${numero(r, 2)}.`} onPointerLeave={() => setSobre('')}>
        {marcas(ey).map((v) => <g key={v}><line x1="58" x2="582" y1={Y(v)} y2={Y(v)} className="stroke-linea" strokeWidth="0.8" /><text x="52" y={Y(v) + 4} textAnchor="end" className="fill-suave text-[11px]">{numero(v, 2)}</text></g>)}
        {marcas(ex).map((v) => <text key={v} x={X(v)} y="348" textAnchor="middle" className="fill-suave text-[11px]">{numero(v, 2)}</text>)}
        <text x="320" y="374" textAnchor="middle" className="fill-tinta text-[12.5px] font-semibold">{ia.nombre}</text><text transform="translate(12 175) rotate(-90)" textAnchor="middle" className="fill-tinta text-[12.5px] font-semibold">{ib.nombre}</text>
        {puntos.map((p) => <circle key={p.t} cx={X(p.x)} cy={Y(p.y)} r={nivel === 3 ? 3.6 : 5.5} className="fill-anil-4/70 stroke-white" strokeWidth="0.8" />)}
        {puntos.map((p) => <circle key={p.t} cx={X(p.x)} cy={Y(p.y)} r="9" className="fill-transparent" onPointerEnter={() => setSobre(p.t)} onClick={() => setSobre(p.t)} />)}
        {ver && <circle cx={X(ver.x)} cy={Y(ver.y)} r="7" className="pointer-events-none fill-maiz stroke-tinta" strokeWidth="1.5" />}
      </svg>
      <div className="mt-2 max-w-md"><Campo etiqueta="Buscar un lugar en la gráfica">{(p) => <select {...p} value={sobre} onChange={(e) => setSobre(e.target.value)}><option value="">Señale un punto o elija</option>{[...puntos].sort((x, y) => nombreCorto(x.t).localeCompare(nombreCorto(y.t), 'es')).map((x) => <option key={x.t} value={x.t}>{nombreCorto(x.t)}</option>)}</select>}</Campo></div>
      <p className="mt-2 min-h-6" aria-live="polite">{ver && <><strong>{nombreCorto(ver.t)}</strong>: {ia.nombre.toLowerCase()}, {corto(ver.x, ia)}; {ib.nombre.toLowerCase()}, {corto(ver.y, ib)}.</>}</p>
      <p className="mt-2 text-sm text-suave">Que dos datos vayan juntos no significa que uno cause el otro. Habla de lugares, no de personas. Se usa la correlación de Spearman, que compara el orden de los territorios. Fuentes: {[...new Set([ia, ib].map((i) => (i.fuente.includes(String(i.periodo)) ? i.fuente : `${i.fuente}, ${i.periodo}`)))].join('; ')}.</p>
      <div className="mt-4"><Descarga tipo="cuadro" que="los datos de este cruce" crear={(f) => fichaCuadro(f, `${ia.nombre} y ${ib.nombre.toLowerCase()}`, `Entre ${puntos.length} ${NIVELES[nivel].varios}, ${fuerza(r)} (Spearman: ${numero(r, 2)}).`,
        [{ titulo: ESCALA[nivel], ancho: 0.5 }, { titulo: `${ia.nombre}, ${ia.unidad}`, ancho: 0.25, derecha: true }, { titulo: `${ib.nombre}, ${ib.unidad}`, ancho: 0.25, derecha: true }], [...puntos].sort((x, y) => y.x - x.x).map((p) => ({ celdas: [nombreCorto(p.t), corto(p.x, ia), corto(p.y, ib)] })),
        ['Que dos datos vayan juntos no significa que uno cause el otro.', `Fuentes: ${[...new Set([ia, ib].map((i) => `${i.fuente}, ${i.institucion}, ${i.periodo}`))].join('; ')}.`])} /></div>
    </section>
  )
}

function ParaLlevar({ capas }: { capas: DatosMapa }) {
  const [nivel, setNivel] = useState<Nivel>(3), accion = useAccion()
  return (
    <section>
      <h2 id="archivos" className="scroll-mt-4">Llevar los datos a QGIS o a Excel</h2>
      <p className="texto mt-3">Los archivos traen todas las capas y la cantidad de casos de cada territorio. Arrastre el de QGIS a la ventana del programa y elija «Simbología» para colorear por cualquier columna.</p>
      <div className="mt-4"><Opciones nombre="archivo" leyenda="Una fila por" valores={ESCALA} valor={String(nivel)} cambiar={(v) => setNivel(Number(v) as Nivel)} /></div>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className="boton-principal" disabled={accion.ocupado} onClick={() => void accion.hacer(async () => { await paraQgis(capas, nivel); contarDescarga('datos_geojson') })}>Descargar para QGIS (GeoJSON)</button>
        <button type="button" className="boton-normal" disabled={accion.ocupado} onClick={() => void accion.hacer(async () => { await paraExcel(capas, nivel); contarDescarga('datos_csv') })}>Descargar tabla (CSV)</button>
      </div>
      {accion.error && <div className="mt-4"><Aviso tipo="error">{accion.error}</Aviso></div>}
      <p className="mt-4 text-sm text-suave">Los casos, con su enlace, se descargan desde el <Link to="/">mapa</Link>, y los hechos históricos desde <Link to="/historia">Historia</Link>. Los límites son una referencia visual, no límites legales.</p>
    </section>
  )
}

/** Una fila por territorio, con todas las capas y los casos públicos. */
async function filas({ indicadores, en }: DatosMapa, nivel: Nivel) {
  const publicados = await Promise.all([consultar<CasoPrensa[]>('casos_prensa'), consultar<Publicacion[]>('mapa_publico')])
  const [prensa, comunidad] = publicados.map((lista) => (c: string) => lista.filter((x) => ruta(x.territorio).some((t) => t.codigo === c)).length) as [(c: string) => number, (c: string) => number]
  return (codigo: string) => {
    const [, departamento, municipio, distrito] = ruta(codigo)
    return {
      codigo, ...(distrito && { distrito: distrito.nombre }), ...(municipio && { municipio: municipio.nombre }), departamento: departamento!.nombre, casos_prensa: prensa(codigo), casos_comunidad: comunidad(codigo),
      // Lo que solo existe por departamento se repite en cada uno de sus territorios.
      ...Object.fromEntries(indicadores.map((i) => [i.codigo, en(i.codigo, i.niveles.includes(nivel) ? codigo : departamento!.codigo) ?? null])),
    }
  }
}
async function formas(nivel: Nivel) {
  const topo = await cargarTopo(), grupos = new Map<string, (Polygon<{ c: string }> | MultiPolygon<{ c: string }>)[]>()
  for (const g of topo.objects.distritos.geometries as (Polygon<{ c: string }> | MultiPolygon<{ c: string }>)[]) { const z = ruta(g.properties!.c)[nivel]!.codigo; grupos.set(z, [...(grupos.get(z) ?? []), g]) }
  return [...grupos].map(([codigo, g]) => ({ codigo, geometry: nivel === 3 ? (feature(topo, g[0]!) as { geometry: unknown }).geometry : merge(topo, g) })).sort((a, b) => a.codigo.localeCompare(b.codigo))
}
const nombreArchivo = (nivel: Nivel) => `observatorio-${NIVELES[nivel].varios}`
async function paraQgis(capas: DatosMapa, nivel: Nivel) {
  const [fila, zonas] = await Promise.all([filas(capas, nivel), formas(nivel)])
  descargar(`${nombreArchivo(nivel)}.geojson`, JSON.stringify({
    type: 'FeatureCollection', name: nombreArchivo(nivel),
    descripcion: capas.indicadores.map((i) => `${i.codigo}: ${i.nombre}, ${i.unidad}, ${i.periodo}. ${i.fuente}, ${i.institucion}.`),
    features: zonas.map((z) => ({ type: 'Feature', geometry: z.geometry, properties: fila(z.codigo) })),
  }), 'application/geo+json')
}
async function paraExcel(capas: DatosMapa, nivel: Nivel) {
  const [fila, zonas] = await Promise.all([filas(capas, nivel), formas(nivel)])
  descargar(`${nombreArchivo(nivel)}.csv`, aCsv(zonas.map((z) => fila(z.codigo))))
}
