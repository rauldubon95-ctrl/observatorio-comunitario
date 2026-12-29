import { useState } from 'react'
import { Link } from 'react-router'
import { cargarAmbientales } from '../lib/ambiente.ts'
import { conUnidad, NIVELES, numero, type Capa, type DatosMapa } from '../lib/capas.ts'
import { enOsm, escuelasDe, type Escuela } from '../lib/escuelas.ts'
import { corto, fichaTerritorio, filasDe, type FilaDato } from '../lib/fichas.ts'
import { ESTADOS, TIPOS } from '../lib/fondos.ts'
import type { Vistazo } from '../lib/mapaficha.ts'
import { cargarHistoria, fechaHecho, ocurrioEn, victimas } from '../lib/historia.ts'
import { enlaceLugar, nombreZona, ruta, territorio } from '../lib/territorio.ts'
import type { Ambiental, Hecho, Nivel } from '../lib/tipos.ts'
import { Compartir } from './Compartir.tsx'
import { Descarga, Tabla, useCarga } from './ui.tsx'
import { SITIO } from '../sitio.ts'

export type Caso = { codigo: string; categoria: string; resumen: string }
const cuantosCasos = (n: number) => `${n} ${n === 1 ? 'caso publicado' : 'casos publicados'}`
const mayuscula = (s: string) => s[0]!.toUpperCase() + s.slice(1)

/** Todos los datos de un territorio, por tema, junto a su departamento y al territorio que queda a la mitad del país. */
export function TablaTerritorio({ filas, codigo, activo }: { filas: FilaDato[]; codigo: string; activo?: string }) {
  const temas = [...new Set(filas.map((f) => f.i.tema))], nivel = territorio(codigo)!.nivel as Nivel, { uno, varios } = NIVELES[nivel]
  const conArriba = nivel > 1 && filas.some((f) => f.arriba !== undefined), columnas = conArriba ? 4 : 3
  return (
    <>
      <Tabla nombre={`Datos del ${uno}`}>
        <thead><tr className="border-b border-suave text-sm align-bottom"><th className="py-2 pr-3 font-semibold">Dato</th><th className="py-2 pr-3 font-semibold">Este {uno}</th>
          {conArriba && <th className="py-2 pr-3 font-semibold">Todo {ruta(codigo)[1]!.nombre}</th>}<th className="py-2 font-semibold">{mayuscula(uno)} a la mitad</th></tr></thead>
        {temas.map((t) => (
          <tbody key={t}>
            <tr><th scope="rowgroup" colSpan={columnas} className="pt-5 pb-1 font-bold text-anil-4">{t}</th></tr>
            {filas.filter((f) => f.i.tema === t).map(({ i, valor, mediana, arriba }) => (
              <tr key={i.codigo} className={`border-b border-linea align-top ${i.codigo === activo ? 'bg-anil-0' : ''}`}>
                <th scope="row" className="py-2 pr-3 font-normal">{i.nombre}<span className="block text-sm text-suave">{i.unidad}, {i.periodo}</span></th>
                <td className="py-2 pr-3 font-semibold">{corto(valor, i)}</td>{conArriba && <td className="py-2 pr-3">{corto(arriba, i)}</td>}<td className="py-2">{corto(mediana, i)}</td>
              </tr>))}
          </tbody>
        ))}
      </Tabla>
      <p className="mt-2 text-sm text-suave">«{mayuscula(uno)} a la mitad»: la mitad de los {varios} del país tiene un valor menor y la otra mitad, uno mayor. Fuentes: {[...new Map(filas.map(({ i }) => [i.fuente, i])).values()].map((i, n) => <span key={i.fuente}>{n > 0 && '; '}<a href={i.enlace} rel="noreferrer">{i.fuente}</a></span>)}.</p>
    </>
  )
}

const EDADES = [['0 a 14 años', '#fdb95c'], ['15 a 29 años', '#f57f3b'], ['30 a 59 años', '#d6322a'], ['60 años o más', '#7f0d26']] as const

function Escuelas({ lista, codigo }: { lista: Escuela[]; codigo: string }) {
  const [todas, setTodas] = useState(false)
  const suma = (k: 'matricula' | 'docentes') => lista.reduce((n, e) => n + e[k], 0), rurales = lista.filter((e) => e.rural).length, distrito = territorio(codigo)?.nivel === 3
  if (!lista.length) return null
  return (
    <div className="mt-6">
      <h3 className="text-base">Centros escolares públicos</h3>
      <p className="mt-1"><strong>{numero(lista.length)}</strong> {lista.length === 1 ? 'centro' : 'centros'}, {numero(rurales)} en zona rural, con <strong>{numero(suma('matricula'))}</strong> estudiantes y {numero(suma('docentes'))} docentes.</p>
      <Tabla nombre="Centros escolares públicos">
        <thead><tr className="border-b border-suave text-sm"><th className="py-2 pr-3 font-semibold">Centro</th><th className="py-2 pr-3 font-semibold">Estudiantes</th><th className="py-2 pr-3 font-semibold">Docentes</th><th className="py-2 font-semibold">Aulas</th></tr></thead>
        <tbody>{lista.slice(0, todas ? undefined : 5).map((e) => (
          <tr key={e.codigo} className="border-b border-linea align-top">
            <th scope="row" className="py-2 pr-3 font-normal"><a href={enOsm(e)} rel="noreferrer">{e.nombre}</a><span className="block text-sm text-suave">{e.rural ? 'Rural' : 'Urbana'}{!distrito && `, ${territorio(e.distrito)?.nombre}`}</span></th>
            <td className="py-2 pr-3 font-semibold">{numero(e.matricula)}</td><td className="py-2 pr-3">{numero(e.docentes)}</td><td className="py-2">{numero(e.aulas)}</td>
          </tr>))}</tbody>
      </Tabla>
      {lista.length > 5 && <button type="button" className="mt-2 min-h-11 font-semibold text-anil-4 underline underline-offset-3" onClick={() => setTodas(!todas)}>{todas ? 'Ver solo los cinco más grandes' : `Ver los ${numero(lista.length)} centros`}</button>}
      <p className="mt-1 text-sm text-suave">Datos de abril de 2024. El nombre abre su ubicación en OpenStreetMap.</p>
    </div>
  )
}

/** Ficha que se abre al elegir un distrito, un municipio o un departamento. */
export function Ficha({ codigo, datos, capa, casos, cerrar, acercar, viendo }: { codigo: string; datos: DatosMapa; capa?: Capa; casos: Caso[]; cerrar: () => void; acercar?: () => void; /** Qué muestra el mapa en este momento: la ficha abre con lo mismo. */ viendo: () => Vistazo }) {
  const camino = ruta(codigo), t = camino.at(-1)!, departamento = camino[1]!, nivel = t.nivel as Nivel, { uno } = NIVELES[nivel]
  const { datos: escuelas = [] } = useCarga(() => escuelasDe(codigo), [codigo])
  const { datos: hechos = [] } = useCarga<Hecho[]>(async () => (await cargarHistoria()).hechos.filter((h) => ocurrioEn(h, codigo)), [codigo])
  const { datos: ambientales = [] } = useCarga<Ambiental[]>(async () => (await cargarAmbientales()).filter((c) => c.territorio === codigo || c.territorio.startsWith(`${codigo}-`)), [codigo])
  const v = (i: string) => datos.en(i, codigo), filas = filasDe(datos, codigo)
  const cifras = [['poblacion', 'habitantes'], ['hogares', 'hogares'], ['viviendas', 'viviendas'], ['area_km2', 'km²']] as const
  const [ninez, juventud, mayores] = [v('ninez'), v('juventud'), v('mayores')]
  const edades = ninez !== undefined && juventud !== undefined && mayores !== undefined ? [ninez, juventud, Math.round((100 - ninez - juventud - mayores) * 10) / 10, mayores] : null
  return (
    <section aria-labelledby="ficha" className="mb-10 border-t-4 border-maiz pt-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="ficha">{t.nombre}</h2>
          <p className="text-suave">{nivel === 1 ? 'Departamento' : nivel === 2 ? `Municipio de ${departamento.nombre}` : `Distrito de ${camino[2]!.nombre}, ${departamento.nombre}`}</p>
        </div>
        <button type="button" className="boton-normal shrink-0" onClick={cerrar}>Cerrar ficha</button>
      </div>
      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
        {cifras.map(([i, nombre]) => { const n = v(i); return n === undefined ? null : (
          <div key={i} className="flex flex-col-reverse"><dt className="text-sm text-suave">{nombre}</dt><dd className="text-2xl leading-tight font-bold">{numero(n, i === 'area_km2' ? 1 : 0)}</dd></div>) })}
      </dl>
      <div className="mt-5"><Descarga tipo="ficha" que={`la ficha de ${t.nombre}`} ayuda="Abre con el mapa del lugar, con el dato o el fondo que usted tenga puesto. El PDF trae además otros cuatro mapas, todos los datos y las escuelas."
        crear={(f) => fichaTerritorio(f, { codigo, datos, casos, escuelas, hechos, ambientales, viendo: viendo() })} /></div>
      <p className="mt-4"><Link className="inline-flex min-h-11 items-center font-semibold" to={`${enlaceLugar('/analisis', codigo, '')}#series`}>Ver cómo ha cambiado desde 2007</Link></p>
      <div className="mt-4"><Compartir que={`la información de ${t.nombre}`} texto={`${nombreZona(codigo)}: población, agua, escuelas y casos registrados, en el ${SITIO.nombre}.`} camino={enlaceLugar('/', codigo, '')} /></div>
      {edades && (
        <div className="mt-6">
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
        <div className="mt-6">
          <h3 className="text-base">{cuantosCasos(casos.length)} en este {uno}</h3>
          <ul className="mt-1 list-disc pl-5">{casos.map((c) => <li key={c.codigo}><Link to={`/publicacion/${c.codigo}`}>{c.categoria}</Link>. {c.resumen}</li>)}</ul>
        </div>
      )}
      {ambientales.length > 0 && (
        <div className="mt-6">
          <h3 className="text-base">Ambiente: {ambientales.length} {ambientales.length === 1 ? 'caso registrado' : 'casos registrados'}</h3>
          <ul className="mt-1 list-disc pl-5">{ambientales.slice(0, 6).map((c) => <li key={c.codigo}><Link to={`/ambiente?caso=${c.codigo}`}>{c.nombre}</Link>. {TIPOS[c.tipo].nombre}, {ESTADOS[c.estado].toLowerCase()}.</li>)}</ul>
          {ambientales.length > 6 && <p className="mt-1"><Link to={`/ambiente?departamento=${departamento.codigo}`}>Ver todos en {departamento.nombre}</Link></p>}
        </div>
      )}
      <Escuelas key={codigo} lista={escuelas} codigo={codigo} />
      {hechos.length > 0 && (
        <div className="mt-6">
          <h3 className="text-base">Historia: {hechos.length} {hechos.length === 1 ? 'hecho registrado' : 'hechos registrados'}</h3>
          <ul className="mt-1 list-disc pl-5">{hechos.slice(0, 5).map((h) => <li key={h.codigo}><Link to={`/historia?hecho=${h.codigo}`}>{h.nombre}</Link>, {fechaHecho(h)}. {victimas(h)}.</li>)}</ul>
          {hechos.length > 5 && <p className="mt-1"><Link to={`/historia?departamento=${departamento.codigo}`}>Ver todos en {departamento.nombre}</Link></p>}
        </div>
      )}
      {acercar && <button type="button" className="boton-normal mt-5" onClick={acercar}>Acercar el mapa a {departamento.nombre}</button>}
      {filas.length ? <TablaTerritorio filas={filas} codigo={codigo} activo={capa?.indicador.codigo} /> : <p className="mt-4 text-suave">Todavía no hay datos cargados de este {uno}.</p>}
    </section>
  )
}

const RESUMEN = [['densidad', 'Habitantes por km²'], ['agua_diaria', 'Reciben agua a diario'], ['carencias', 'Hogares con carencias'], ['escuelas', 'Centros escolares'], ['matricula', 'Estudiantes'], ['analfabetismo', 'No saben leer ni escribir'], ['remesas', 'Hogares con remesas'], ['riesgo', 'Riesgo de desastres, 0 a 10']] as const

/** Lo que muestra la viñeta del mapa. Todo está también en la ficha, que se puede abrir con el teclado. */
export function ResumenTerritorio({ codigo, datos, capa, casos, lista = RESUMEN }: { codigo: string; datos?: DatosMapa; capa?: Capa; casos: number; lista?: readonly (readonly [string, string])[] }) {
  const camino = ruta(codigo), t = camino.at(-1)!, zona = capa && capa.nivel < t.nivel ? camino[capa.nivel]!.codigo : codigo
  const valor = capa?.valores.get(zona), gente = datos?.en('poblacion', codigo)
  const puesto = valor === undefined ? 0 : [...capa!.valores.values()].filter((x) => x > valor).length + 1
  return (
    <>
      <p className="text-base leading-tight font-bold">{t.nombre}</p>
      <p className="text-suave">{t.nivel === 1 ? 'Departamento' : camino.slice(1, -1).reverse().map((x) => x.nombre).join(', ')}</p>
      {gente !== undefined && <p className="mt-1.5 text-lg leading-tight font-bold">{numero(gente)} <span className="text-sm font-normal">habitantes</span></p>}
      {capa && (
        <div className="mt-2 border-l-4 border-maiz pl-2 leading-snug">
          <p>{capa.indicador.nombre}{zona !== codigo && ` en ${territorio(zona)?.nombre}`}</p>
          <p className="font-bold">{valor === undefined ? 'Sin dato' : conUnidad(valor, capa.indicador)}</p>
          {puesto > 0 && <p className="text-suave">Puesto {puesto} de {capa.valores.size}, de mayor a menor</p>}
        </div>
      )}
      <dl className="mt-2 space-y-0.5">
        {lista.filter(([i]) => i !== capa?.indicador.codigo).map(([c, nombre]) => {
          const n = datos?.en(c, codigo), i = datos?.indicadores.find((x) => x.codigo === c)
          return n === undefined || !i ? null : <div key={c} className="flex justify-between gap-3"><dt>{nombre}</dt><dd className="font-bold">{corto(n, i)}</dd></div>
        })}
      </dl>
      {casos > 0 && <p className="mt-2 flex items-center font-bold"><svg width="14" height="14" className="mr-1.5" aria-hidden><circle cx="7" cy="7" r="5" className="fill-tinta" /></svg>{cuantosCasos(casos)}</p>}
    </>
  )
}
