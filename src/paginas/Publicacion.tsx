import { Link, useParams } from 'react-router'
import { Aviso, fechaCorta, mes, useCarga } from '../componentes/ui.tsx'
import { consultar } from '../lib/publico.ts'
import { nombreZona } from '../lib/territorio.ts'
import { GESTION, HOGARES, type Categoria, type Publicacion as Tipo } from '../lib/tipos.ts'

type Gestion = { institucion: string; fecha: string; resultado: string; nota: string }

export function Publicacion() {
  const { codigo = '' } = useParams()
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
          <p className="mt-8 text-sm text-suave">Código {datos.p.codigo}. ¿Hay un error o algo que identifica a una persona? <Link to={`/solicitud?codigo=${datos.p.codigo}`}>Pida que se corrija o se retire</Link>.</p>
        </>
      )}
    </article>
  )
}
