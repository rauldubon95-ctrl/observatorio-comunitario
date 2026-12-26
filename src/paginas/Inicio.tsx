import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Ficha, type Caso } from '../componentes/Territorio.tsx'
import { claveDe, Mapa, RANGOS } from '../componentes/Mapa.tsx'
import { Marcar } from '../componentes/Zona.tsx'
import { cargarAmbientales, puntosDe } from '../lib/ambiente.ts'
import { Aviso, Campo, Descarga, fechaCorta, mes, Opciones, useCarga } from '../componentes/ui.tsx'
import { capaDe, CASOS, cargarDatos, NIVELES, numero, PALETAS, rangos, SIN_DATO, rotulo } from '../lib/capas.ts'
import { contarDescarga } from '../lib/contar.ts'
import { aCsv, descargar } from '../lib/csv.ts'
import { escuelasDe } from '../lib/escuelas.ts'
import { laminaMapa } from '../lib/fichas.ts'
import { CREDITOS, FAMILIAS, FONDOS, LEYENDAS, type Fondo } from '../lib/fondos.ts'
import { consultar } from '../lib/publico.ts'
import { hijos, nombreZona, ruta, TERRITORIOS } from '../lib/territorio.ts'
import { GESTION, HOGARES, type CasoPrensa, type Categoria, type Nivel, type Publicacion } from '../lib/tipos.ts'

/** Un reporte de comunidad o un caso de prensa, con lo que ambos tienen en común. */
type Entrada = Omit<Publicacion, 'periodo'> & { fecha: string; prensa?: CasoPrensa }
const reunir = (publicaciones: Publicacion[], casos: CasoPrensa[]): Entrada[] =>
  [...publicaciones.map((p) => ({ ...p, fecha: p.periodo })), ...casos.map((c) => ({ ...c, fecha: c.publicado, prensa: c }))].sort((a, b) => b.fecha.localeCompare(a.fecha))

export function Inicio() {
  const { datos, error } = useCarga(async () => {
    const [publicaciones, casos, categorias] = await Promise.all([consultar<Publicacion[]>('mapa_publico'), consultar<CasoPrensa[]>('casos_prensa'), consultar<Categoria[]>('categorias')])
    return [reunir(publicaciones, casos), categorias] as const
  }, [])
  const { datos: capas, error: errorCapas } = useCarga(cargarDatos, [])
  const [fuente, setFuente] = useState('')
  const [elegida, setElegida] = useState('densidad')
  const [rios, setRios] = useState(false)
  const [departamento, setDepartamento] = useState('')
  const [escala, setEscala] = useState<Nivel>(3)
  const [elegido, setElegido] = useState('')
  const [verEscuelas, setVerEscuelas] = useState(false), [ambiente, setAmbiente] = useState(false), [ramsar, setRamsar] = useState(false), [fondo, setFondo] = useState<Fondo>('datos')
  const ir = useNavigate()
  const svg = useRef<SVGSVGElement | null>(null)
  const columna = useRef<HTMLElement>(null)
  const enMapa = useMemo(() => (capas?.indicadores ?? []).filter((i) => i.en_mapa), [capas])
  const temas = useMemo(() => [...new Set(enMapa.map((i) => i.tema))], [enMapa])
  const capa = useMemo(() => capaDe(capas, elegida, escala, departamento), [capas, elegida, departamento, escala])
  const { datos: ambientales } = useCarga(async () => (ambiente ? puntosDe(await cargarAmbientales()) : undefined), [ambiente])
  // En pantallas anchas la ficha abre al lado del mapa: si la lista estaba más abajo, se sube para que se vea.
  useEffect(() => { if (elegido && matchMedia('(min-width: 1024px)').matches && (columna.current?.getBoundingClientRect().top ?? 0) < 0) columna.current?.scrollIntoView() }, [elegido])
  const [categoria, setCategoria] = useState('')
  const [publicaciones = [], categorias = []] = datos ?? []
  const nombres = useMemo(() => new Map(categorias.map((c) => [c.codigo, c.nombre])), [categorias])

  const filtradas = useMemo(() => publicaciones.filter((p) => (!categoria || p.categoria === categoria) && (!fuente || (fuente === 'prensa') === !!p.prensa)), [publicaciones, categoria, fuente])
  const conteo = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of filtradas) for (const t of ruta(p.territorio)) m.set(t.codigo, (m.get(t.codigo) ?? 0) + 1)
    return m
  }, [filtradas])
  const lista = filtradas.filter((p) => !departamento || ruta(p.territorio)[1]?.codigo === departamento)
  const casosElegido = useMemo<Caso[]>(() => (elegido ? filtradas.filter((p) => ruta(p.territorio).some((t) => t.codigo === elegido)).map((p) => ({ codigo: p.codigo, categoria: nombres.get(p.categoria) ?? '', resumen: p.resumen })) : []), [filtradas, elegido, nombres])
  const territorios = useMemo(() => TERRITORIOS.filter((t) => t.nivel === escala).map((t) => ({ ...t, departamento: ruta(t.codigo)[1]! })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), [escala])
  const resumen = useMemo(() => {
    const suma = (i: string) => [...(capas?.de(i) ?? [])].filter(([t]) => !departamento || t.startsWith(`${departamento}-`)).reduce((n, [, v]) => n + v, 0)
    const [personas, km2] = [suma('poblacion'), suma('area_km2')]
    return personas && km2 ? { personas, densidad: personas / km2, municipios: TERRITORIOS.filter((t) => t.nivel === 2 && t.codigo.startsWith(departamento || 'SV-')).length, distritos: TERRITORIOS.filter((t) => t.nivel === 3 && t.codigo.startsWith(departamento || 'SV-')).length } : null
  }, [departamento, capas])
  const { datos: escuelas } = useCarga(async () => (verEscuelas && departamento ? escuelasDe(departamento) : undefined), [verEscuelas, departamento])
  const acercar = (c: string) => { setDepartamento(c); if (c && elegido && ruta(elegido)[1]?.codigo !== c) setElegido('') }
  const cambiarEscala = (n: Nivel) => { setEscala(n); setElegido(ruta(elegido)[n]?.codigo ?? '') }
  const soloDepartamento = departamento ? lista.filter((p) => p.nivel === 1 && !p.prensa).length : 0

  const zona = departamento ? nombreZona(departamento) : 'El Salvador'
  const casos = [categoria && nombres.get(categoria), fuente === 'prensa' ? 'casos de prensa' : fuente ? 'reportes de comunidades' : 'casos registrados'].filter(Boolean).join(', ')
  const titulo = `${capa ? `${capa.indicador.nombre} y casos` : 'Casos'} por territorio. ${zona} (${casos})`

  const uno = NIVELES[escala].uno, lamina = (f: 'pdf' | 'png' | 'jpg') => {
    const i = capa?.indicador, colores = i ? (PALETAS[i.tema] ?? CASOS) : CASOS, textos = capa ? rangos(capa.cortes, capa.maximo, i!.decimales) : RANGOS
    const encima = [...(ambiente ? FAMILIAS.map((m) => ({ ...m, texto: `Caso ambiental: ${m.texto.toLowerCase()}` })) : []), ...(ramsar ? [{ color: '#17c3d6', texto: 'Sitio Ramsar' }] : [])]
    if (fondo !== 'datos') return laminaMapa(f, { titulo: FONDOS[fondo], sub: zona, svg: svg.current!, leyenda: [...(fondo === 'suelo' ? LEYENDAS.suelo : []), ...encima], dato: fondo === 'claro' ? 'Límites y casos publicados' : FONDOS[fondo], notas: [...(fondo === 'claro' ? [] : [CREDITOS[fondo].texto]), 'Los puntos oscuros son distritos con casos publicados. Los límites son una referencia visual, no límites legales.'] })
    return laminaMapa(f, {
      titulo: i ? i.nombre : 'Casos por territorio', sub: `${zona}, por ${NIVELES[capa?.nivel ?? (departamento ? 2 : 1)].uno}`, svg: svg.current!,
      leyenda: [...textos.map((texto, n) => ({ color: colores[n + colores.length - textos.length]!, texto })), ...(capa && [...TERRITORIOS].some((t) => t.nivel === capa.nivel && (!departamento || t.codigo.startsWith(departamento)) && !capa.valores.has(t.codigo)) ? [{ color: SIN_DATO, texto: 'Sin dato' }] : []), ...encima],
      dato: i ? rotulo(i) : 'Cantidad de casos publicados',
      notas: [...(i ? [`${i.descripcion} ${i.nota}`, `Fuente: ${i.fuente}, ${i.institucion}.`] : []), 'Los puntos oscuros son distritos con casos publicados: más grande, más casos. No indican dónde hay más problemas. Lagos: © colaboradores de OpenStreetMap. Los límites son una referencia visual, no límites legales.'],
    })
  }

  const bajar = () => {
    contarDescarga('casos_csv')
    descargar('observatorio-publicaciones.csv', aCsv(lista.map((p) => ({
      codigo: p.codigo, fuente: p.prensa ? 'Prensa' : 'Comunidad', categoria: nombres.get(p.categoria), departamento: ruta(p.territorio)[1]?.nombre, municipio: ruta(p.territorio)[2]?.nombre ?? '',
      distrito: ruta(p.territorio)[3]?.nombre ?? '', lugar: p.prensa?.lugar ?? '', periodo: p.fecha.slice(0, 7), hogares: HOGARES[p.hogares],
      gestion: GESTION[p.gestion], resumen: p.resumen, medio: p.prensa?.medio ?? '', titulo_nota: p.prensa?.titulo ?? '', enlace: p.prensa?.enlace ?? '', fecha_nota: p.prensa?.publicado ?? '',
    }))))
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-10 print:block print:p-0">
      <section aria-labelledby="titulo" className="lg:sticky lg:top-4 lg:self-start">
        <h1 id="titulo" className="print:hidden">Qué está pasando en cada territorio</h1>
        <div className="mt-4 grid grid-cols-2 gap-3 print:hidden">
          <div className="col-span-2">
            <Campo etiqueta="Dato en el mapa">{(p) => (
              <select {...p} value={fondo === 'datos' ? elegida : fondo} onChange={(e) => { const v = e.target.value; if (v === 'imagen' || v === 'suelo') setFondo(v); else { setFondo('datos'); setElegida(v) } }}>
                {temas.map((t) => <optgroup key={t} label={t}>{enMapa.filter((i) => i.tema === t).map((i) => <option key={i.codigo} value={i.codigo}>{i.nombre}</option>)}</optgroup>)}
                <optgroup label="Satélite"><option value="imagen">Imagen de satélite</option><option value="suelo">Tipo de suelo</option></optgroup>
                <option value="">Cantidad de casos</option>
              </select>)}</Campo>
          </div>
          <div className="col-span-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
            <Opciones nombre="escala" leyenda="Ver el país por" valores={{ 3: 'Distrito', 2: 'Municipio', 1: 'Departamento' }} valor={String(escala)} cambiar={(v) => cambiarEscala(Number(v) as Nivel)} />
            <fieldset className="grid grid-cols-2 gap-x-5"><legend className="sr-only">Mostrar en el mapa</legend>
              <Marcar texto="Mostrar ríos" valor={rios} cambiar={setRios} /><Marcar texto="Mostrar escuelas" valor={verEscuelas} cambiar={setVerEscuelas} />
              <Marcar texto="Casos ambientales" valor={ambiente} cambiar={setAmbiente} /><Marcar texto="Sitios Ramsar" valor={ramsar} cambiar={setRamsar} />
            </fieldset>
          </div>
          <Campo etiqueta="Acercar el mapa a">{(p) => (
            <select {...p} value={departamento} onChange={(e) => acercar(e.target.value)}>
              <option value="">Todo El Salvador</option>
              {hijos('SV').map((t) => <option key={t.codigo} value={t.codigo}>{t.nombre}</option>)}
            </select>)}</Campo>
          <Campo etiqueta={`Buscar un ${uno}`}>{(p) => (
            <select {...p} value={elegido} onChange={(e) => setElegido(e.target.value)}>
              <option value="">Elija uno</option>
              {territorios.filter((t) => !departamento || t.departamento.codigo === departamento).map((t) => <option key={t.codigo} value={t.codigo}>{t.nombre}{!departamento && escala === 3 && ` (${t.departamento.nombre})`}</option>)}
            </select>)}</Campo>
        </div>
        <div className="mt-3 mb-3 print:hidden">
          <p className="text-sm">{resumen && <><strong>{departamento ? nombreZona(departamento).replace('Departamento de ', '') : 'El Salvador'}</strong>: {numero(resumen.personas)} habitantes en {resumen.municipios} municipios y {resumen.distritos} distritos, {numero(resumen.densidad)} por km²</>}<span className="block text-suave">Pase el cursor por un {uno}, o tóquelo, para ver sus datos. Al elegirlo se abre su ficha.</span>{verEscuelas && !departamento && <span className="block font-semibold">Para ver las escuelas, elija a qué departamento acercar el mapa.</span>}</p>
        </div>
        <h2 className="mb-3 hidden print:block">{titulo}</h2>
        {errorCapas && <Aviso tipo="error">No se pudieron cargar los datos por distrito. Recargue la página.</Aviso>}
        <Mapa conteo={conteo} departamento={departamento} elegido={elegido} elegir={setElegido} escala={escala} capa={capa} datos={capas} rios={rios} escuelas={escuelas} fondo={fondo} ramsar={ramsar} puntos={ambientales} familias={ambientales && FAMILIAS} elegirPunto={(p) => { const c = ambientales?.find((x) => claveDe(x) === p); if (c) void ir(`/ambiente?caso=${c.codigo}`) }} dibujado={(x) => { svg.current = x }} />
        <p className="mt-2 text-sm text-suave print:text-xs">Los casos son los registrados aquí. No indican dónde hay más problemas: la prensa no cubre todos los lugares por igual.</p>
        <p className="mt-2 hidden text-xs print:block">Observatorio Comunitario, {location.host}. Lámina del {fechaCorta(new Date().toLocaleDateString('sv-SE'))}, con los datos de ese día.</p>
        <div className="mt-4"><Descarga tipo="mapa" que="el mapa que está viendo" crear={lamina} /></div>
        {soloDepartamento > 0 && <p className="mt-2 text-sm text-suave">{soloDepartamento} de {lista.length} se muestran solo por departamento, porque en su zona hay menos de tres publicaciones.</p>}
      </section>

      <section ref={columna} aria-label="Datos y casos" className="mt-10 scroll-mt-4 lg:mt-0 print:hidden">
        {elegido && capas && <Ficha codigo={elegido} datos={capas} capa={capa} casos={casosElegido} cerrar={() => setElegido('')} acercar={departamento ? undefined : () => acercar(ruta(elegido)[1]!.codigo)} />}
        <div className="flex items-baseline justify-between gap-4 border-b-2 border-tinta pb-2">
          <h2 id="lista">{!datos ? 'Publicaciones' : lista.length === 1 ? '1 publicación' : `${lista.length} publicaciones`}</h2>
          {lista.length > 0 && <button type="button" onClick={bajar} className="min-h-11 font-semibold text-anil-4 underline underline-offset-3">Descargar datos (CSV)</button>}
        </div>
        <p className="mt-3 text-suave">Reportes de comunidades, revisados por organizaciones, y casos publicados por la prensa. De quien reporta no se muestra ni la identidad ni el lugar exacto.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Tema">{(p) => (
            <select {...p} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
              <option value="">Todos los temas</option>
              {categorias.map((c) => <option key={c.codigo} value={c.codigo}>{c.nombre}</option>)}
            </select>)}</Campo>
          <Campo etiqueta="Fuente">{(p) => (
            <select {...p} value={fuente} onChange={(e) => setFuente(e.target.value)}>
              <option value="">Todas las fuentes</option><option value="comunidad">Comunidades</option><option value="prensa">Prensa</option>
            </select>)}</Campo>
        </div>
        {error && <div className="mt-4"><Aviso tipo="error">{error}</Aviso></div>}
        {datos && lista.length === 0 && (
          <p className="py-8 text-suave">{publicaciones.length ? 'No hay publicaciones con ese filtro. Pruebe con otro tema o departamento.' : 'Todavía no hay publicaciones. Aparecerán aquí cuando una organización apruebe los primeros reportes.'}</p>
        )}
        <ul>
          {lista.slice(0, 200).map((p) => (
            <li key={p.codigo} className="border-b border-linea py-4">
              <p className="text-sm text-suave">
                {p.prensa && <span className="mr-2 rounded-sm bg-maiz/40 px-1.5 py-0.5 font-semibold text-tinta">Prensa</span>}
                {p.prensa?.lugar && `${p.prensa.lugar}. `}{nombreZona(p.territorio)}, {p.prensa ? fechaCorta(p.fecha) : mes(p.fecha)}
              </p>
              <h3 className="mt-0.5"><Link to={`/publicacion/${p.codigo}`} className="text-tinta decoration-anil-2 hover:decoration-anil-5">{nombres.get(p.categoria)}</Link></h3>
              <p className="mt-1">{p.resumen}</p>
              {p.prensa ? (
                <p className="mt-1.5 text-sm text-suave">
                  {p.hogares !== 'no_se' && `${HOGARES[p.hogares]}. `}{p.gestion !== 'sin_gestion' && `${GESTION[p.gestion]}. `}
                  Fuente: <a href={p.prensa.enlace} rel="noreferrer">{p.prensa.medio}</a>
                </p>
              ) : <p className="mt-1.5 text-sm text-suave">{HOGARES[p.hogares]}. {GESTION[p.gestion]}.</p>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
