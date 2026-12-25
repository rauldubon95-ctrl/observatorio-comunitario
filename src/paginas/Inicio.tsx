import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Mapa } from '../componentes/Mapa.tsx'
import { Aviso, Campo, mes, useCarga } from '../componentes/ui.tsx'
import { aCsv, descargar } from '../lib/csv.ts'
import { consultar } from '../lib/publico.ts'
import { hijos, nombreZona, ruta } from '../lib/territorio.ts'
import { GESTION, HOGARES, type Categoria, type Publicacion } from '../lib/tipos.ts'

export function Inicio() {
  const { datos, error } = useCarga(() => Promise.all([consultar<Publicacion[]>('mapa_publico'), consultar<Categoria[]>('categorias')]), [])
  const [categoria, setCategoria] = useState('')
  const [departamento, setDepartamento] = useState('')
  const [publicaciones = [], categorias = []] = datos ?? []
  const nombres = useMemo(() => new Map(categorias.map((c) => [c.codigo, c.nombre])), [categorias])

  const filtradas = useMemo(() => publicaciones.filter((p) => !categoria || p.categoria === categoria), [publicaciones, categoria])
  const conteo = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of filtradas) for (const t of ruta(p.territorio)) m.set(t.codigo, (m.get(t.codigo) ?? 0) + 1)
    return m
  }, [filtradas])
  const lista = filtradas.filter((p) => !departamento || ruta(p.territorio)[1]?.codigo === departamento)
  const soloDepartamento = departamento ? lista.filter((p) => p.nivel === 1).length : 0

  const bajar = () =>
    descargar('observatorio-publicaciones.csv', aCsv(lista.map((p) => ({
      codigo: p.codigo, categoria: nombres.get(p.categoria), departamento: ruta(p.territorio)[1]?.nombre, municipio: ruta(p.territorio)[2]?.nombre ?? '',
      distrito: ruta(p.territorio)[3]?.nombre ?? '', periodo: p.periodo.slice(0, 7), hogares: HOGARES[p.hogares], gestion: GESTION[p.gestion], resumen: p.resumen,
    }))))

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-10">
      <section aria-labelledby="titulo" className="lg:sticky lg:top-4 lg:self-start">
        <h1 id="titulo">Qué está pasando en cada territorio</h1>
        <p className="texto mt-2 text-suave">Problemas registrados por comunidades y revisados por organizaciones. No se muestra quién reportó ni el lugar exacto.</p>
        <div className="mt-4 mb-5 grid gap-3 sm:grid-cols-2">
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
        </div>
        <Mapa conteo={conteo} departamento={departamento} elegir={setDepartamento} />
        {soloDepartamento > 0 && <p className="mt-2 text-sm text-suave">{soloDepartamento} de {lista.length} se muestran solo por departamento, porque en su zona hay menos de tres publicaciones.</p>}
      </section>

      <section aria-labelledby="lista" className="mt-10 lg:mt-0">
        <div className="flex items-baseline justify-between gap-4 border-b-2 border-tinta pb-2">
          <h2 id="lista">{lista.length === 1 ? '1 publicación' : `${lista.length} publicaciones`}</h2>
          {lista.length > 0 && <button type="button" onClick={bajar} className="min-h-11 font-semibold text-anil-4 underline underline-offset-3">Descargar datos (CSV)</button>}
        </div>
        {error && <div className="mt-4"><Aviso tipo="error">{error}</Aviso></div>}
        {datos && lista.length === 0 && (
          <p className="py-8 text-suave">{publicaciones.length ? 'No hay publicaciones con ese filtro. Pruebe con otro tema o departamento.' : 'Todavía no hay publicaciones. Aparecerán aquí cuando una organización apruebe los primeros reportes.'}</p>
        )}
        <ul>
          {lista.slice(0, 200).map((p) => (
            <li key={p.codigo} className="border-b border-linea py-4">
              <p className="text-sm text-suave">{nombreZona(p.territorio)}, {mes(p.periodo)}</p>
              <h3 className="mt-0.5"><Link to={`/publicacion/${p.codigo}`} className="text-tinta decoration-anil-2 hover:decoration-anil-5">{nombres.get(p.categoria)}</Link></h3>
              <p className="mt-1">{p.resumen}</p>
              <p className="mt-1.5 text-sm text-suave">{HOGARES[p.hogares]}. {GESTION[p.gestion]}.</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
