import { Link, useParams } from 'react-router'
import { Aviso, fechaCorta, mes, Tabla, useCarga } from '../componentes/ui.tsx'
import { consultar } from '../lib/publico.ts'
import { conUnidad } from '../lib/capas.ts'
import { nombreZona, territorio } from '../lib/territorio.ts'
import { GESTION, HOGARES, type CasoPrensa, type Categoria, type Indicador, type Publicacion as Tipo } from '../lib/tipos.ts'

type Gestion = { institucion: string; fecha: string; resultado: string; nota: string }

export function Publicacion() {
  const { codigo = '' } = useParams()
  return codigo.startsWith('PRE-') ? <DePrensa codigo={codigo} /> : <DeComunidad codigo={codigo} />
}

/** Datos oficiales del distrito, para leer el caso con su contexto. */
function Contexto({ codigo }: { codigo: string }) {
  const { datos } = useCarga(async () => {
    const [indicadores, valores] = await Promise.all([consultar<Indicador[]>('indicadores'), consultar<{ indicador: string; valor: number; mediana: number }[]>('contexto', { p_territorio: codigo })])
    return valores.flatMap((v) => { const i = indicadores.find((x) => x.codigo === v.indicador); return i && i.codigo !== 'area_km2' ? [{ ...v, i }] : [] })
  }, [codigo])
  if (!datos?.length) return null
  return (
    <section>
      <h2 className="mt-10 border-b-2 border-tinta pb-2">El distrito de {territorio(codigo)?.nombre} en datos</h2>
      <p className="mt-2 text-sm text-suave">Se compara con el distrito que queda justo a la mitad entre los 262 del país.</p>
      <Tabla nombre="Datos del distrito">
          <thead><tr className="border-b border-suave text-sm"><th className="py-2 pr-3 font-semibold">Dato</th><th className="py-2 pr-3 font-semibold">Este distrito</th><th className="py-2 font-semibold">Distrito a la mitad</th></tr></thead>
          <tbody>{datos.map(({ i, valor, mediana }) => (
            <tr key={i.codigo} className="border-b border-linea align-top"><th scope="row" className="py-2 pr-3 font-normal">{i.nombre}<span className="block text-sm text-suave">{i.unidad}, {i.periodo}</span></th>
              <td className="py-2 pr-3 font-semibold">{conUnidad(valor, { ...i, unidad: i.unidad.startsWith('%') ? '%' : '' })}</td><td className="py-2">{conUnidad(mediana, { ...i, unidad: i.unidad.startsWith('%') ? '%' : '' })}</td></tr>))}</tbody>
      </Tabla>
      <p className="mt-2 text-sm text-suave">Fuentes: {[...new Map(datos.map(({ i }) => [i.fuente, i])).values()].map((i, n) => <span key={i.fuente}>{n > 0 && '; '}<a href={i.enlace} rel="noreferrer">{i.fuente}</a></span>)}. Son datos de todo el distrito, no del lugar del caso.</p>
    </section>
  )
}

const Pie = ({ codigo }: { codigo: string }) => (
  <p className="mt-8 text-sm text-suave">Código {codigo}. ¿Hay un error o algo que identifica a una persona? <Link to={`/solicitud?codigo=${codigo}`}>Pida que se corrija o se retire</Link>.</p>
)

function DePrensa({ codigo }: { codigo: string }) {
  const { datos, error } = useCarga(async () => {
    const [casos, categorias] = await Promise.all([consultar<CasoPrensa[]>('casos_prensa'), consultar<Categoria[]>('categorias')])
    const c = casos.find((x) => x.codigo === codigo)
    return { c, categoria: categorias.find((x) => x.codigo === c?.categoria)?.nombre }
  }, [codigo])
  const c = datos?.c
  return (
    <article className="mx-auto max-w-3xl px-4 py-8">
      <Link to="/">Volver al mapa</Link>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {datos && !c && <p className="mt-6">Este caso no existe o fue retirado.</p>}
      {c && (
        <>
          <h1 className="mt-4">{datos.categoria}</h1>
          <p className="mt-2 text-suave">{c.lugar && `${c.lugar}. `}{nombreZona(c.territorio)}.{c.hogares !== 'no_se' && ` ${HOGARES[c.hogares]}.`}{c.gestion !== 'sin_gestion' && ` ${GESTION[c.gestion]}.`}</p>
          <p className="texto mt-5 text-lg">{c.resumen}</p>
          <h2 className="mt-10 border-b-2 border-tinta pb-2">De dónde sale</h2>
          <p className="mt-3"><a href={c.enlace} rel="noreferrer" className="font-semibold">{c.titulo}</a></p>
          <p className="text-sm text-suave">{c.medio}, {fechaCorta(c.publicado)}. Consultado el {fechaCorta(c.consultado)}.</p>
          <div className="mt-6"><Aviso>Este caso viene de una noticia. Ninguna organización lo ha comprobado en el lugar, y la situación pudo cambiar desde esa fecha.</Aviso></div>
          {c.nivel === 3 && <Contexto codigo={c.territorio} />}
          <Pie codigo={c.codigo} />
        </>
      )}
    </article>
  )
}

function DeComunidad({ codigo }: { codigo: string }) {
  const { datos, error } = useCarga(async () => {
    const [todas, categorias, gestiones] = await Promise.all([
      consultar<Tipo[]>('mapa_publico'), consultar<Categoria[]>('categorias'), consultar<Gestion[]>('gestiones_publicas', { p_codigo: codigo })])
    const p = todas.find((x) => x.codigo === codigo)
    return { p, categoria: categorias.find((c) => c.codigo === p?.categoria)?.nombre, gestiones }
  }, [codigo])

  return (
    <article className="mx-auto max-w-3xl px-4 py-8">
      <Link to="/">Volver al mapa</Link>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {datos && !datos.p && <p className="mt-6">Esta publicación no existe o fue retirada.</p>}
      {datos?.p && (
        <>
          <h1 className="mt-4">{datos.categoria}</h1>
          <p className="mt-2 text-suave">{nombreZona(datos.p.territorio)}, {mes(datos.p.periodo)}. {HOGARES[datos.p.hogares]}.</p>
          <p className="texto mt-5 text-lg">{datos.p.resumen}</p>
          <h2 className="mt-10 border-b-2 border-tinta pb-2">Qué se ha gestionado</h2>
          {datos.gestiones.length === 0 && <p className="py-4 text-suave">La organización todavía no registra gestiones ante instituciones.</p>}
          <ol>
            {datos.gestiones.map((g, i) => (
              <li key={i} className="border-b border-linea py-3">
                <p className="font-semibold">{GESTION[g.resultado]}, {g.institucion}</p>
                <p className="text-sm text-suave">{fechaCorta(g.fecha)}</p>
                {g.nota && <p className="mt-1">{g.nota}</p>}
              </li>
            ))}
          </ol>
          {datos.p.nivel === 3 && <Contexto codigo={datos.p.territorio} />}
          <Pie codigo={datos.p.codigo} />
        </>
      )}
    </article>
  )
}
