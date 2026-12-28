import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Compartir } from '../componentes/Compartir.tsx'
import { MapaEnGrande, MapaLugar, PieMapa, usePais, type Sitio, type Viendo } from '../componentes/MapaLugar.tsx'
import { TablaTerritorio } from '../componentes/Territorio.tsx'
import { Aviso, fechaCorta, mes, useCarga } from '../componentes/ui.tsx'
import { NIVELES } from '../lib/capas.ts'
import { colorDeTema } from '../lib/fondos.ts'
import { consultar } from '../lib/publico.ts'
import { nombreZona, territorio } from '../lib/territorio.ts'
import { GESTION, HOGARES, type CasoPrensa, type Categoria, type Indicador, type Nivel, type Publicacion as Tipo } from '../lib/tipos.ts'
import { SITIO } from '../sitio.ts'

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
      <h2 className="mt-10 border-b-2 border-tinta pb-2">El {NIVELES[territorio(codigo)!.nivel as Nivel].uno} de {territorio(codigo)?.nombre} en datos</h2>
      <TablaTerritorio filas={datos} codigo={codigo} />
      <p className="mt-2 text-sm text-suave">Son datos de todo el territorio, no del lugar del caso.</p>
    </section>
  )
}

const Pie = ({ codigo, texto }: { codigo: string; texto: string }) => <>
  <div className="mt-8"><Compartir que="este caso" texto={`${texto} En el ${SITIO.nombre}.`} camino={`/publicacion/${codigo}`} /></div>
  <p className="mt-8 text-sm text-suave">Código {codigo}. ¿Hay un error o algo que identifica a una persona? <Link to={`/solicitud?codigo=${codigo}`}>Pida que se corrija o se retire</Link>.</p>
</>

/** Dónde queda la noticia, para acercarse y ver la zona. */
function EnElMapa({ c }: { c: CasoPrensa }) {
  const pais = usePais(), [grande, setGrande] = useState<Viendo>()
  const sitio = useMemo<Sitio>(() => ({ codigo: c.codigo, titulo: c.lugar || nombreZona(c.territorio), territorio: c.territorio, color: colorDeTema(c.categoria), ...(c.lon !== null && c.lat !== null && { punto: { lon: c.lon, lat: c.lat } }) }), [c])
  return (
    <section aria-labelledby="donde">
      <h2 id="donde" className="mt-10 border-b-2 border-tinta pb-2">Dónde queda</h2>
      <div className="mt-3 h-[min(60svh,26rem)] bg-anil-0">{pais && <MapaLugar pais={pais} sitio={sitio} ampliar={setGrande} className="size-full" />}</div>
      <div className="mt-3"><PieMapa sitio={sitio} /></div>
      {pais && grande && <MapaEnGrande pais={pais} sitio={sitio} viendo={grande} cerrar={() => setGrande(undefined)} />}
    </section>
  )
}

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
          <EnElMapa c={c} />
          <h2 className="mt-10 border-b-2 border-tinta pb-2">De dónde sale</h2>
          <p className="mt-3"><a href={c.enlace} rel="noreferrer" className="font-semibold">{c.titulo}</a></p>
          <p className="text-sm text-suave">{c.medio}, {fechaCorta(c.publicado)}. Consultado el {fechaCorta(c.consultado)}.</p>
          <div className="mt-6"><Aviso>Este caso viene de una noticia. Ninguna organización lo ha comprobado en el lugar, y la situación pudo cambiar desde esa fecha.</Aviso></div>
          {c.nivel === 3 && <Contexto codigo={c.territorio} />}
          <Pie codigo={c.codigo} texto={`${datos.categoria}. ${nombreZona(c.territorio)}.`} />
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
          <Pie codigo={datos.p.codigo} texto={`${datos.categoria}. ${nombreZona(datos.p.territorio)}.`} />
        </>
      )}
    </article>
  )
}
