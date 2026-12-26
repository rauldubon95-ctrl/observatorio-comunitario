import { Link } from 'react-router'
import { conUnidad, mediana, numero, type Capa, type DatosMapa } from '../lib/capas.ts'
import { ruta, territorio } from '../lib/territorio.ts'
import type { Indicador } from '../lib/tipos.ts'
import { Tabla } from './ui.tsx'

export type FilaDistrito = { i: Indicador; valor: number; mediana: number }
export type Caso = { codigo: string; categoria: string; resumen: string }
const corto = (n: number, i: Indicador) => numero(n, i.decimales) + (i.unidad.startsWith('%') ? '%' : '')
const cuantosCasos = (n: number) => `${n} ${n === 1 ? 'caso publicado' : 'casos publicados'}`

/** Todos los datos de un distrito, por tema, junto al distrito que queda a la mitad del país. */
export function TablaDistrito({ filas, activo }: { filas: FilaDistrito[]; activo?: string }) {
  const temas = [...new Set(filas.map((f) => f.i.tema))]
  return (
    <>
      <Tabla nombre="Datos del distrito">
        <thead><tr className="border-b border-suave text-sm"><th className="py-2 pr-3 font-semibold">Dato</th><th className="py-2 pr-3 font-semibold">Este distrito</th><th className="py-2 font-semibold">Distrito a la mitad</th></tr></thead>
        {temas.map((t) => (
          <tbody key={t}>
            <tr><th scope="rowgroup" colSpan={3} className="pt-5 pb-1 font-bold text-anil-4">{t}</th></tr>
            {filas.filter((f) => f.i.tema === t).map(({ i, valor, mediana: mitad }) => (
              <tr key={i.codigo} className={`border-b border-linea align-top ${i.codigo === activo ? 'bg-anil-0' : ''}`}>
                <th scope="row" className="py-2 pr-3 font-normal">{i.nombre}<span className="block text-sm text-suave">{i.unidad}, {i.periodo}</span></th>
                <td className="py-2 pr-3 font-semibold">{corto(valor, i)}</td><td className="py-2">{corto(mitad, i)}</td>
              </tr>))}
          </tbody>
        ))}
      </Tabla>
      <p className="mt-2 text-sm text-suave">«Distrito a la mitad»: la mitad de los distritos del país tiene un valor menor y la otra mitad, uno mayor. Fuentes: {[...new Map(filas.map(({ i }) => [i.fuente, i])).values()].map((i, n) => <span key={i.fuente}>{n > 0 && '; '}<a href={i.enlace} rel="noreferrer">{i.fuente}</a></span>)}.</p>
    </>
  )
}

const EDADES = [['0 a 14 años', '#fdb95c', 'text-tinta'], ['15 a 29 años', '#f57f3b', 'text-tinta'], ['30 a 59 años', '#d6322a', 'text-white'], ['60 años o más', '#7f0d26', 'text-white']] as const

/** Ficha que se abre al elegir un distrito en el mapa o en la lista. */
export function Ficha({ codigo, datos, capa, casos, cerrar, acercar }: { codigo: string; datos: DatosMapa; capa?: Capa; casos: Caso[]; cerrar: () => void; acercar?: () => void }) {
  const [, departamento, municipio, distrito] = ruta(codigo)
  const v = (i: string) => datos.de(i).get(codigo)
  const filas = datos.indicadores.filter((i) => i.nivel === 3 && !['area_km2', 'poblacion', 'viviendas', 'hogares'].includes(i.codigo))
    .flatMap((i) => { const valor = v(i.codigo); return valor === undefined ? [] : [{ i, valor, mediana: mediana(datos.de(i.codigo).values()) }] })
  const cifras = [['poblacion', 'habitantes'], ['hogares', 'hogares'], ['viviendas', 'viviendas'], ['area_km2', 'km²']] as const
  const [ninez, juventud, mayores] = [v('ninez'), v('juventud'), v('mayores')]
  const edades = ninez !== undefined && juventud !== undefined && mayores !== undefined ? [ninez, juventud, Math.round((100 - ninez - juventud - mayores) * 10) / 10, mayores] : null
  return (
    <section aria-labelledby="ficha" className="mb-10 border-t-4 border-maiz pt-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="ficha">{distrito!.nombre}</h2>
          <p className="text-suave">Distrito de {municipio!.nombre}, {departamento!.nombre}</p>
        </div>
        <button type="button" className="boton-normal shrink-0" onClick={cerrar}>Cerrar ficha</button>
      </div>
      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
        {cifras.map(([i, nombre]) => { const n = v(i); return n === undefined ? null : (
          <div key={i} className="flex flex-col-reverse"><dt className="text-sm text-suave">{nombre}</dt><dd className="text-2xl leading-tight font-bold">{numero(n, i === 'area_km2' ? 1 : 0)}</dd></div>) })}
      </dl>
      {edades && (
        <div className="mt-5">
          <h3 className="text-base">Edades de la población</h3>
          <svg viewBox="0 0 400 34" className="mt-2 w-full" role="img" aria-label={EDADES.map(([n], k) => `${n}: ${numero(edades[k]!, 1)}%`).join('; ')}>
            {edades.map((e, k) => { const antes = edades.slice(0, k).reduce((a, b) => a + b, 0) * 4; return (
              <g key={k}><rect x={antes} width={Math.max(0, e * 4 - 2)} height="34" fill={EDADES[k]![1]} />
                <text x={antes + e * 2} y="22" textAnchor="middle" className={`text-[13px] font-bold ${k > 1 ? 'fill-white' : 'fill-tinta'}`}>{numero(e, 1)}%</text></g>) })}
          </svg>
          <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-suave" aria-hidden>{EDADES.map(([n, c]) => <span key={n} className="flex items-center"><svg width="12" height="12" className="mr-1"><rect width="12" height="12" fill={c} /></svg>{n}</span>)}</p>
        </div>
      )}
      {casos.length > 0 && (
        <div className="mt-5">
          <h3 className="text-base">{cuantosCasos(casos.length)} en este distrito</h3>
          <ul className="mt-1 list-disc pl-5">{casos.map((c) => <li key={c.codigo}><Link to={`/publicacion/${c.codigo}`}>{c.categoria}</Link>. {c.resumen}</li>)}</ul>
        </div>
      )}
      {acercar && <button type="button" className="boton-normal mt-5" onClick={acercar}>Acercar el mapa a {departamento!.nombre}</button>}
      {filas.length ? <TablaDistrito filas={filas} activo={capa?.indicador.codigo} /> : <p className="mt-4 text-suave">Todavía no hay datos cargados de este distrito.</p>}
    </section>
  )
}

const RESUMEN = [['densidad', 'Habitantes por km²'], ['agua_chorro', 'Viviendas con chorro'], ['agua_diaria', 'Reciben agua a diario'], ['internet', 'Hogares con internet'], ['analfabetismo', 'No saben leer ni escribir'], ['remesas', 'Hogares con remesas']] as const

/** Lo que muestra la viñeta del mapa. Todo está también en la ficha, que se puede abrir con el teclado. */
export function ResumenDistrito({ codigo, datos, capa, casos }: { codigo: string; datos?: DatosMapa; capa?: Capa; casos: number }) {
  const [, departamento, municipio, distrito] = ruta(codigo)
  const zona = capa && capa.indicador.nivel === 1 ? departamento!.codigo : codigo
  const valor = capa?.valores.get(zona), gente = datos?.de('poblacion').get(codigo)
  const puesto = valor === undefined ? 0 : [...capa!.valores.values()].filter((x) => x > valor).length + 1
  return (
    <>
      <p className="text-base leading-tight font-bold">{distrito!.nombre}</p>
      <p className="text-suave">{municipio!.nombre}, {departamento!.nombre}</p>
      {gente !== undefined && <p className="mt-1.5 text-lg leading-tight font-bold">{numero(gente)} <span className="text-sm font-normal">habitantes</span></p>}
      {capa && (
        <div className="mt-2 border-l-4 border-maiz pl-2 leading-snug">
          <p>{capa.indicador.nombre}{zona !== codigo && ` en ${territorio(zona)?.nombre}`}</p>
          <p className="font-bold">{valor === undefined ? 'Sin dato' : conUnidad(valor, capa.indicador)}</p>
          {puesto > 0 && <p className="text-suave">Puesto {puesto} de {capa.valores.size}, de mayor a menor</p>}
        </div>
      )}
      <dl className="mt-2 space-y-0.5">
        {RESUMEN.filter(([i]) => i !== capa?.indicador.codigo).map(([c, nombre]) => {
          const n = datos?.de(c).get(codigo), i = datos?.indicadores.find((x) => x.codigo === c)
          return n === undefined || !i ? null : <div key={c} className="flex justify-between gap-3"><dt>{nombre}</dt><dd className="font-bold">{corto(n, i)}</dd></div>
        })}
      </dl>
      {casos > 0 && <p className="mt-2 flex items-center font-bold"><svg width="14" height="14" className="mr-1.5" aria-hidden><circle cx="7" cy="7" r="5" className="fill-tinta" /></svg>{cuantosCasos(casos)}</p>}
    </>
  )
}
