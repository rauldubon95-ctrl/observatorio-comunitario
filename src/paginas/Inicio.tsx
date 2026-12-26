import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Mapa } from '../componentes/Mapa.tsx'
import { Aviso, Campo, fechaCorta, mes, useCarga } from '../componentes/ui.tsx'
import { cortes, type Capa } from '../lib/capas.ts'
import { aCsv, descargar } from '../lib/csv.ts'
import { consultar } from '../lib/publico.ts'
import { hijos, nombreZona, ruta } from '../lib/territorio.ts'
import { GESTION, HOGARES, type CasoPrensa, type Categoria, type Indicador, type Publicacion } from '../lib/tipos.ts'

/** Un reporte de comunidad o un caso de prensa, con lo que ambos tienen en común. */
type Ficha = Omit<Publicacion, 'periodo'> & { fecha: string; prensa?: CasoPrensa }
const reunir = (publicaciones: Publicacion[], casos: CasoPrensa[]): Ficha[] =>
  [...publicaciones.map((p) => ({ ...p, fecha: p.periodo })), ...casos.map((c) => ({ ...c, fecha: c.publicado, prensa: c }))].sort((a, b) => b.fecha.localeCompare(a.fecha))

export function Inicio() {
  const { datos, error } = useCarga(async () => {
    const [publicaciones, casos, categorias] = await Promise.all([consultar<Publicacion[]>('mapa_publico'), consultar<CasoPrensa[]>('casos_prensa'), consultar<Categoria[]>('categorias')])
    return [reunir(publicaciones, casos), categorias] as const
  }, [])
  const { datos: indicadores } = useCarga(() => consultar<Indicador[]>('indicadores'), [])
  const [fuente, setFuente] = useState('')
  const [elegida, setElegida] = useState('')
  const [capa, setCapa] = useState<Capa>()
  const [errorCapa, setErrorCapa] = useState(false)
  const [agua, setAgua] = useState(false)
  useEffect(() => {
    setErrorCapa(false)
    const indicador = indicadores?.find((i) => i.codigo === elegida)
    if (!indicador) return setCapa(undefined)
    let vigente = true
    consultar<{ territorio: string; valor: number }[]>('valores_indicador', { p_indicador: elegida }).then((v) => {
      if (vigente) setCapa({ indicador, valores: new Map(v.map((x) => [x.territorio, x.valor])), cortes: cortes(v.map((x) => x.valor)) })
    }, () => { if (vigente) { setCapa(undefined); setErrorCapa(true) } })
    return () => { vigente = false }
  }, [elegida, indicadores])
  const temas = useMemo(() => [...new Set((indicadores ?? []).filter((i) => i.en_mapa).map((i) => i.tema))], [indicadores])
  const [categoria, setCategoria] = useState('')
  const [departamento, setDepartamento] = useState('')
  const [publicaciones = [], categorias = []] = datos ?? []
  const nombres = useMemo(() => new Map(categorias.map((c) => [c.codigo, c.nombre])), [categorias])

  const filtradas = useMemo(() => publicaciones.filter((p) => (!categoria || p.categoria === categoria) && (!fuente || (fuente === 'prensa') === !!p.prensa)), [publicaciones, categoria, fuente])
  const conteo = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of filtradas) for (const t of ruta(p.territorio)) m.set(t.codigo, (m.get(t.codigo) ?? 0) + 1)
    return m
  }, [filtradas])
  const lista = filtradas.filter((p) => !departamento || ruta(p.territorio)[1]?.codigo === departamento)
  const soloDepartamento = departamento ? lista.filter((p) => p.nivel === 1 && !p.prensa).length : 0

  const zona = departamento ? nombreZona(departamento) : 'El Salvador'
  const casos = [categoria && nombres.get(categoria), fuente === 'prensa' ? 'casos de prensa' : fuente ? 'reportes de comunidades' : 'casos registrados'].filter(Boolean).join(', ')
  const titulo = `${capa ? `${capa.indicador.nombre} y casos` : 'Casos'} por territorio. ${zona} (${casos})`

  const bajar = () =>
    descargar('observatorio-publicaciones.csv', aCsv(lista.map((p) => ({
      codigo: p.codigo, fuente: p.prensa ? 'Prensa' : 'Comunidad', categoria: nombres.get(p.categoria), departamento: ruta(p.territorio)[1]?.nombre, municipio: ruta(p.territorio)[2]?.nombre ?? '',
      distrito: ruta(p.territorio)[3]?.nombre ?? '', lugar: p.prensa?.lugar ?? '', periodo: p.fecha.slice(0, 7), hogares: HOGARES[p.hogares],
      gestion: GESTION[p.gestion], resumen: p.resumen, medio: p.prensa?.medio ?? '', titulo_nota: p.prensa?.titulo ?? '', enlace: p.prensa?.enlace ?? '', fecha_nota: p.prensa?.publicado ?? '',
    }))))

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-10 print:block print:p-0">
      <section aria-labelledby="titulo" className="lg:sticky lg:top-4 lg:self-start">
        <h1 id="titulo" className="print:hidden">Qué está pasando en cada territorio</h1>
        <p className="texto mt-2 text-suave print:hidden">Reportes de comunidades, revisados por organizaciones, y casos publicados por la prensa. De quien reporta no se muestra ni la identidad ni el lugar exacto.</p>
        <div className="mt-4 mb-5 grid gap-3 sm:grid-cols-3 print:hidden">
          <Campo etiqueta="Tema">{(p) => (
            <select {...p} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
              <option value="">Todos los temas</option>
              {categorias.map((c) => <option key={c.codigo} value={c.codigo}>{c.nombre}</option>)}
            </select>)}</Campo>
          <Campo etiqueta="Departamento">{(p) => (
            <select {...p} value={departamento} onChange={(e) => setDepartamento(e.target.value)}>
              <option value="">Todo El Salvador</option>
              {hijos('SV').map((t) => <option key={t.codigo} value={t.codigo}>{t.nombre}</option>)}
            </select>)}</Campo>
          <Campo etiqueta="Fuente">{(p) => (
            <select {...p} value={fuente} onChange={(e) => setFuente(e.target.value)}>
              <option value="">Todas las fuentes</option><option value="comunidad">Comunidades</option><option value="prensa">Prensa</option>
            </select>)}</Campo>
        </div>
        <div className="mb-4 flex flex-wrap items-end gap-x-6 gap-y-3 print:hidden">
          <div className="min-w-64 flex-1">
            <Campo etiqueta="Color del mapa">{(p) => (
              <select {...p} value={elegida} onChange={(e) => setElegida(e.target.value)}>
                <option value="">Cantidad de casos</option>
                {temas.map((t) => <optgroup key={t} label={t}>{indicadores!.filter((i) => i.en_mapa && i.tema === t).map((i) => <option key={i.codigo} value={i.codigo}>{i.nombre}</option>)}</optgroup>)}
              </select>)}</Campo>
          </div>
          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-anil-5" checked={agua} onChange={(e) => setAgua(e.target.checked)} />Mostrar ríos y lagos</label>
        </div>
        <h2 className="mb-3 hidden print:block">{titulo}</h2>
        {errorCapa && <Aviso tipo="error">No se pudo cargar esa capa. Elija otra o intente de nuevo.</Aviso>}
        <Mapa conteo={conteo} departamento={departamento} elegir={setDepartamento} capa={capa} agua={agua} />
        <p className="mt-2 text-sm text-suave print:text-xs">Los casos son los registrados aquí. No indican dónde hay más problemas: la prensa no cubre todos los lugares por igual.</p>
        <p className="mt-2 hidden text-xs print:block">Observatorio Comunitario, {location.host}. Lámina del {fechaCorta(new Date().toLocaleDateString('sv-SE'))}, con los datos de ese día.</p>
        <button type="button" className="boton-normal mt-4 print:hidden" onClick={() => print()}>Imprimir lámina o guardarla en PDF</button>
        {soloDepartamento > 0 && <p className="mt-2 text-sm text-suave">{soloDepartamento} de {lista.length} se muestran solo por departamento, porque en su zona hay menos de tres publicaciones.</p>}
      </section>

      <section aria-labelledby="lista" className="mt-10 lg:mt-0 print:hidden">
        <div className="flex items-baseline justify-between gap-4 border-b-2 border-tinta pb-2">
          <h2 id="lista">{!datos ? 'Publicaciones' : lista.length === 1 ? '1 publicación' : `${lista.length} publicaciones`}</h2>
          {lista.length > 0 && <button type="button" onClick={bajar} className="min-h-11 font-semibold text-anil-4 underline underline-offset-3">Descargar datos (CSV)</button>}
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
