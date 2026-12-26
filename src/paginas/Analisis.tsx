import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import { Link } from 'react-router'
import { Aviso, fechaCorta, Tabla, useAccion, useCarga } from '../componentes/ui.tsx'
import { mediana, numero } from '../lib/capas.ts'
import { aCsv, descargar } from '../lib/csv.ts'
import { consultar } from '../lib/publico.ts'
import { nombreZona, ruta, territorio } from '../lib/territorio.ts'
import type { CasoPrensa, Categoria, Indicador, Publicacion } from '../lib/tipos.ts'

type Presion = { nombre: string; tipo: string; km2: number; distritos: string[]; personas: number | null; densidad: number | null; sin_sanitario: number | null; recoleccion_basura: number | null }
const valores = async (p_indicador: string) => new Map((await consultar<{ territorio: string; valor: number }[]>('valores_indicador', { p_indicador })).map((v) => [v.territorio, v.valor]))
/** Lo que falta se dice; nunca se muestra como cero. */
const dato = (n: number | null, decimales = 0, unidad = '') => (n === null ? 'Sin dato' : numero(n, decimales) + unidad)
const AGRO = ['maiz_qq', 'maiz_mz', 'rendimiento_maiz', 'frijol_qq', 'frijol_mz', 'cafe_mz']
const cuantos = (n: number, uno: string, varios: string) => `${numero(n)} ${n === 1 ? uno : varios}`

/** Todo se calcula al abrir la página con lo que hay en la base: si cambia un dato o se agrega una noticia, cambia el análisis. */
export default function Analisis() {
  const { datos, error } = useCarga(async () => {
    const [casos, categorias, indicadores, chorro, diaria, escasa, presion, ...agro] = await Promise.all([consultar<CasoPrensa[]>('casos_prensa'), consultar<Categoria[]>('categorias'),
      consultar<Indicador[]>('indicadores'), valores('agua_chorro'), valores('agua_diaria'), valores('agua_escasa'), consultar<Presion[]>('presion_agua'), ...AGRO.map(valores)])
    return { casos, categorias, indicadores, chorro, diaria, escasa, presion, agro }
  }, [])
  const qgis = useAccion()
  if (error) return <div className="mx-auto max-w-5xl px-4 py-8"><Aviso tipo="error">{error}</Aviso></div>
  if (!datos) return <p className="p-8 text-center text-suave">Cargando…</p>
  const { casos, categorias, indicadores, chorro, diaria, escasa, presion, agro } = datos
  const temas = categorias.map((k) => { const x = casos.filter((p) => p.categoria === k.codigo); return { nombre: k.nombre, n: x.length, zonas: new Set(x.map((p) => p.territorio)).size, departamentos: new Set(x.map((p) => ruta(p.territorio)[1]!.codigo)).size } })
    .filter((x) => x.n).sort((a, b) => b.n - a.n)
  const fechas = casos.map((p) => p.publicado).sort()
  const agua = [...new Set(casos.filter((p) => p.categoria === 'agua' && chorro.has(p.territorio)).map((p) => p.territorio))].map((t) => ({ t, valor: chorro.get(t)! })).sort((a, b) => (escasa.get(b.t) ?? 0) - (escasa.get(a.t) ?? 0) || b.valor - a.valor)
  const mitad = Math.round(mediana(chorro.values()) * 10) / 10, arriba = agua.filter((x) => x.valor >= mitad).length
  const seco = agua.filter((x) => (escasa.get(x.t) ?? 0) >= 50).length
  const conChorroSinAgua = [...chorro].filter(([t, v]) => v >= mitad && (diaria.get(t) ?? 100) < 50).length
  const siembra = [...agro[0]!].sort((a, b) => b[1] - a[1]), total = siembra.reduce((n, x) => n + x[1], 0)
  const censo = indicadores.find((i) => i.codigo === 'agua_chorro')

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 [&_h2]:mt-12 [&_h2]:border-b-2 [&_h2]:border-tinta [&_h2]:pb-2 [&_td]:py-2 [&_td]:pr-3 [&_th]:py-2 [&_th]:pr-3 [&_tr]:border-b [&_tr]:border-linea [&_tr]:align-top">
      <h1>Análisis</h1>
      <p className="texto mt-2 text-suave">Se calcula al abrir esta página con los datos vigentes. Si se agrega una noticia o se corrige un dato, cambia solo.</p>

      <h2>De qué tratan los casos</h2>
      {casos.length > 0 ? (
        <>
          <p className="texto mt-3">{cuantos(casos.length, 'caso tomado', 'casos tomados')} de la prensa, publicados entre el {fechaCorta(fechas[0]!)} y el {fechaCorta(fechas.at(-1)!)}.</p>
          <Tabla nombre="Casos por tema">
            <thead><tr><th>Tema</th><th>Casos</th><th>Lugares</th><th>Departamentos</th></tr></thead>
            <tbody>{temas.map((x) => <tr key={x.nombre}><th scope="row" className="font-normal">{x.nombre}</th><td className="font-semibold">{x.n}</td><td>{x.zonas}</td><td>{x.departamentos}</td></tr>)}</tbody>
          </Tabla>
          <p className="mt-3 text-sm text-suave">No es una muestra del país. Un tema con más casos es un tema que la prensa cubrió más, no necesariamente el más frecuente.</p>
        </>
      ) : <p className="mt-3 text-suave">Todavía no hay casos publicados.</p>}

      {agua.length > 0 && censo && (
        <>
          <h2>Tener chorro no es lo mismo que recibir agua</h2>
          <p className="texto mt-3">De los {cuantos(agua.length, 'distrito con casos', 'distritos con casos')} de agua, <strong>{arriba}</strong> {arriba === 1 ? 'tiene' : 'tienen'} una cobertura de chorro igual o mayor que la del distrito que queda a la mitad del país ({numero(mitad, 1)}%).{escasa.size > 0 && <> En <strong>{seco}</strong>, la mitad o más de las viviendas con suministro recibe agua cada tres días o menos.</>}</p>
          {diaria.size > 0 && <p className="texto mt-3">No pasa solo donde hay noticias: en <strong>{conChorroSinAgua}</strong> de los {chorro.size} distritos del país la cobertura de chorro también es igual o mayor que esa, y aun así menos de la mitad de las viviendas con suministro recibe agua todos los días.</p>}
          <Tabla nombre="Cobertura de chorro en los distritos con casos de agua">
            <thead><tr><th>Distrito</th><th>Tienen chorro</th><th>Reciben agua todos los días</th><th>Cada tres días o menos</th></tr></thead>
            <tbody>{agua.map((x) => <tr key={x.t}><th scope="row" className="font-normal">{nombreZona(x.t)}</th><td>{numero(x.valor, 1)}%</td><td>{dato(diaria.get(x.t) ?? null, 1, '%')}</td><td className="font-semibold">{dato(escasa.get(x.t) ?? null, 1, '%')}</td></tr>)}</tbody>
          </Tabla>
          <p className="mt-3 text-sm text-suave">Fuente: <a href={censo.enlace} rel="noreferrer">{censo.fuente}</a>. Los días de servicio se preguntaron a las viviendas que se abastecen por cañería, chorro público, vecino o pipa. Es el dato de todo el distrito en {censo.periodo}, no de la comunidad del caso ni de la fecha de la noticia. Con tan pocos casos esto describe, no demuestra una relación.</p>
        </>
      )}

      {presion.length > 0 && censo && (
        <>
          <h2>Población alrededor de lagos y embalses</h2>
          <p className="texto mt-3">Cuenta a quienes viven en los distritos que llegan a menos de 500 metros de la orilla. Más gente, menos servicio sanitario y menos recolección de basura significan más presión posible sobre el agua.</p>
          <Tabla nombre="Población alrededor de lagos y embalses">
            <thead><tr><th>Lago o embalse</th><th>Superficie</th><th>Distritos</th><th>Personas</th><th>Habitantes por km²</th><th>Viviendas sin servicio sanitario</th><th>Viviendas con recolección de basura</th></tr></thead>
            <tbody>{presion.map((x) => (
              <tr key={x.nombre}><th scope="row" className="font-normal">{x.nombre}</th><td>{numero(x.km2, 1)} km²</td><td title={x.distritos.map((d) => territorio(d)?.nombre).join(', ')}>{x.distritos.length}</td>
                <td className="font-semibold">{dato(x.personas)}</td><td>{dato(x.densidad)}</td><td>{dato(x.sin_sanitario, 1, '%')}</td><td>{dato(x.recoleccion_basura, 1, '%')}</td></tr>))}</tbody>
          </Tabla>
          <p className="mt-3 text-sm text-suave">Es una medida gruesa: suma distritos completos, también a quienes viven lejos del agua, y por eso exagera donde hay una ciudad grande, como en Coatepeque con Santa Ana. Los porcentajes de vivienda se promedian según la población de cada distrito. En Güija no se cuenta la orilla de Guatemala. No mide contaminación. Fuentes: censo de {censo.periodo} y <a href="https://www.openstreetmap.org/copyright" rel="noreferrer">© colaboradores de OpenStreetMap</a>.</p>
        </>
      )}

      {siembra.length > 0 && (
        <>
          <h2>Qué produce cada departamento</h2>
          <p className="texto mt-3">{territorio(siembra[0]![0])?.nombre} y {territorio(siembra[1]?.[0] ?? '')?.nombre} cosecharon el {numero(100 * (siembra[0]![1] + (siembra[1]?.[1] ?? 0)) / total, 1)}% del maíz del país. El rendimiento muestra otra cosa: cuánto se obtiene por cada manzana.</p>
          <Tabla nombre="Producción agrícola por departamento">
            <thead><tr><th>Departamento</th><th>Maíz, quintales</th><th>Parte del país</th><th>Maíz, manzanas</th><th>Quintales por manzana</th><th>Frijol, quintales</th><th>Frijol, manzanas</th><th>Café, manzanas</th></tr></thead>
            <tbody>{siembra.map(([t, qq]) => { const v = (n: number) => agro[n]!.get(t) ?? null; return (
              <tr key={t}><th scope="row" className="font-normal">{territorio(t)?.nombre}</th><td className="font-semibold">{numero(qq)}</td><td>{numero(100 * qq / total, 1)}%</td><td>{dato(v(1))}</td><td>{dato(v(2), 1)}</td><td>{dato(v(3))}</td><td>{dato(v(4))}</td><td>{dato(v(5))}</td></tr>) })}</tbody>
          </Tabla>
          <p className="mt-3 text-sm text-suave">Fuente: V Censo Agropecuario y I de Pesca 2025, Banco Central de Reserva. Maíz y frijol: lo cosechado de mayo de 2024 a abril de 2025, entre grano y semilla. Café: área cultivada de octubre de 2023 a septiembre de 2024.</p>
        </>
      )}

      <h2>Llevar los datos a QGIS o a Excel</h2>
      <p className="texto mt-3">El archivo para QGIS trae los 262 distritos con todas las capas y la cantidad de casos de cada uno. Arrástrelo a la ventana de QGIS y elija «Simbología» para colorear por cualquier columna.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className="boton-principal" disabled={qgis.ocupado} onClick={() => void qgis.hacer(() => paraQgis(indicadores))}>Descargar para QGIS (GeoJSON)</button>
        <button type="button" className="boton-normal" disabled={qgis.ocupado} onClick={() => void qgis.hacer(() => paraExcel(indicadores))}>Descargar tabla (CSV)</button>
      </div>
      {qgis.error && <div className="mt-4"><Aviso tipo="error">{qgis.error}</Aviso></div>}
      <p className="mt-4 text-sm text-suave">Los casos, con su enlace, se descargan desde el <Link to="/">mapa</Link>. Los límites son una referencia visual, no límites legales.</p>

      <h2>Fuentes de las capas</h2>
      <ul className="mt-3 space-y-3">{[...new Map(indicadores.map((i) => [i.fuente, i])).values()].map((i) => <li key={i.fuente}><a href={i.enlace} rel="noreferrer">{i.fuente}</a>, {i.institucion}. <span className="text-suave">{i.nota}</span></li>)}</ul>
    </div>
  )
}

/** Una fila por distrito, con todas las capas y los casos públicos. */
async function filas(indicadores: Indicador[]) {
  const [casos, publicaciones, ...columnas] = await Promise.all([consultar<CasoPrensa[]>('casos_prensa'), consultar<Publicacion[]>('mapa_publico'), ...indicadores.map((i) => valores(i.codigo))])
  const contar = (lista: { territorio: string }[], c: string) => lista.filter((x) => x.territorio === c).length
  return (codigo: string) => {
    const [, departamento, municipio, distrito] = ruta(codigo)
    return {
      codigo, distrito: distrito!.nombre, municipio: municipio!.nombre, departamento: departamento!.nombre,
      casos_prensa: contar(casos, codigo), casos_comunidad: contar(publicaciones, codigo),
      ...Object.fromEntries(indicadores.map((i, n) => [i.codigo, columnas[n]!.get(i.nivel === 1 ? departamento!.codigo : codigo) ?? null])),
    }
  }
}
type Topo = Topology<{ distritos: GeometryCollection<{ c: string }> }>
async function distritos() {
  const topo = await (await fetch('/geo/sv.json')).json() as Topo
  return feature(topo, topo.objects.distritos).features
}
async function paraQgis(indicadores: Indicador[]) {
  const [fila, formas] = await Promise.all([filas(indicadores), distritos()])
  descargar('observatorio-distritos.geojson', JSON.stringify({
    type: 'FeatureCollection', name: 'observatorio-distritos',
    descripcion: indicadores.map((i) => `${i.codigo}: ${i.nombre}, ${i.unidad}, ${i.periodo}. ${i.fuente}, ${i.institucion}.`),
    features: formas.map((f) => ({ type: 'Feature', geometry: f.geometry, properties: fila(f.properties.c) })),
  }), 'application/geo+json')
}
async function paraExcel(indicadores: Indicador[]) {
  const [fila, formas] = await Promise.all([filas(indicadores), distritos()])
  descargar('observatorio-distritos.csv', aCsv(formas.map((f) => fila(f.properties.c)).sort((a, b) => a.codigo.localeCompare(b.codigo))))
}
