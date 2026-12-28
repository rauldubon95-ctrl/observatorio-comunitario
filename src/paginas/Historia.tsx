import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { COLOR_RESPALDO, MapaHechos, puntoDe } from '../componentes/MapaHechos.tsx'
import { Compartir } from '../componentes/Compartir.tsx'
import { Aviso, Campo, Descarga, useCarga } from '../componentes/ui.tsx'
import { contarDescarga } from '../lib/contar.ts'
import { aCsv, descargar } from '../lib/csv.ts'
import { fichaHecho, informe, laminaMapa, type Formato } from '../lib/fichas.ts'
import { AcercarA, Barras, ElegirNivel, Hallazgos } from '../componentes/Zona.tsx'
import { contar, desglose, leerHechos, zonaEn } from '../lib/resumen.ts'
import { cargarHistoria, donde, fechaHecho, loQueDice, PRECISION, RESPALDO, respaldoDe, victimas } from '../lib/historia.ts'
import { enlaceLugar, lugarDelEnlace, nombreZona, ruta, territorio } from '../lib/territorio.ts'
import type { FuenteHistorica, Hecho, Nivel } from '../lib/tipos.ts'
import { PAIS, SITIO } from '../sitio.ts'

/** Cuántos se ven antes de pedir la lista completa. */
const CORTA = 10

export default function Historia() {
  const { datos, error } = useCarga(cargarHistoria, [])
  const [parametros, setParametros] = useSearchParams(), llegada = lugarDelEnlace(parametros), { departamento } = llegada
  const [todos, setTodos] = useState(!!parametros.get('hecho')), [punto, setPunto] = useState(''), [periodo, setPeriodo] = useState(''), [respaldo, setRespaldo] = useState(''), [lugar, setLugar] = useState(llegada.elegido), [escala, setEscala] = useState<Nivel>(llegada.escala)
  const abierto = parametros.get('hecho') ?? ''
  const lado = useRef<HTMLElement>(null), svg = useRef<SVGSVGElement | null>(null)
  const { fuentes = [], hechos = [] } = datos ?? {}
  const anios = useMemo(() => [...new Set(hechos.map((h) => h.desde.slice(0, 4)))].sort(), [hechos])
  const filtrados = useMemo(() => hechos.filter((h) => (!periodo || (periodo === 'antes' ? h.desde < '1980' : h.desde.startsWith(periodo))) && (!respaldo || respaldoDe(h, fuentes) >= Number(respaldo))
    && (!departamento || (h.territorio && ruta(h.territorio)[1]?.codigo === departamento))), [hechos, fuentes, periodo, respaldo, departamento])
  const eligio = !!(punto || lugar), visibles = eligio ? filtrados.filter((h) => (punto ? puntoDe(h) === punto : h.territorio && ruta(h.territorio).some((t) => t.codigo === lugar))) : []
  useEffect(() => { if (abierto && datos) document.getElementById(abierto)?.scrollIntoView({ block: 'start' }) }, [abierto, datos])
  const quitar = () => { setPunto(''); setLugar('') }
  const elegirLugar = (c: string) => { setPunto(''); setLugar(c) }
  const cambiar = (d: string) => { quitar(); setParametros(d ? { departamento: d } : {}, { replace: true }) }
  const elegir = (p: string) => { setPunto(p); if (p && !matchMedia('(min-width: 1024px)').matches) lado.current?.scrollIntoView() }
  const nombreFuente = (c: string) => fuentes.find((f) => f.codigo === c)!
  const zona = departamento ? nombreZona(departamento) : PAIS.nombre, masa = Math.max(1, ...anios.map((a) => filtrados.filter((h) => h.desde.startsWith(a)).length))

  const csv = () => descargar('observatorio-historia.csv', aCsv(filtrados.flatMap((h) => h.fuentes.map((c) => ({
    codigo: h.codigo, nombre: h.nombre, desde: h.desde, hasta: h.hasta, departamento: h.territorio ? ruta(h.territorio)[1]?.nombre : '', municipio: h.territorio ? (ruta(h.territorio)[2]?.nombre ?? '') : '', distrito: h.territorio ? (ruta(h.territorio)[3]?.nombre ?? '') : '',
    lugar: h.lugar, longitud: h.lon ?? '', latitud: h.lat ?? '', ubicacion: PRECISION[h.precision], fuente: nombreFuente(c.fuente).nombre, enlace: nombreFuente(c.fuente).enlace, victimas_minimo: c.minimo ?? '', victimas_maximo: c.maximo ?? '', lo_que_dice: c.detalle,
    resumen: h.resumen, atribucion: h.atribucion, nota: h.nota,
  })))))

  const frases = useMemo(() => leerHechos(filtrados, fuentes, departamento), [filtrados, fuentes, departamento])
  const leyenda = ([3, 2, 1] as const).map((n) => ({ color: COLOR_RESPALDO[n], texto: RESPALDO[n] })), FORMAS = 'Círculo: ubicado por cantón o caserío. Rombo: se sabe solo el distrito. El número indica cuántos hechos hay en ese punto.'
  const AVISO = 'El registro no está completo. Las cifras son las que da cada fuente: no se suman ni se promedian. Lagos y ríos: © colaboradores de OpenStreetMap. Los límites son una referencia visual, no límites legales.'
  const lamina = (f: Formato) => {
    const suyos = lugar ? filtrados.filter((h) => h.territorio && ruta(h.territorio).some((t) => t.codigo === lugar)) : filtrados, cuando = periodo === 'antes' ? ', antes de 1980' : periodo && `, en ${periodo}`
    return laminaMapa(f, {
      titulo: 'Masacres del conflicto armado', sub: zona, svg: svg.current!, leyenda,
      dato: `${lugar ? nombreZona(lugar) : zona}: ${suyos.length === 1 ? '1 hecho registrado' : `${suyos.length} hechos registrados`}${cuando}${respaldo === '3' ? ', con investigación internacional' : respaldo ? ', con informe oficial, académico o internacional' : ''}`,
      notas: [FORMAS, `${AVISO} Las fuentes de cada hecho están en el sitio.`],
    })
  }
  const documento = (f: Formato) => {
    const enMapa = filtrados.filter(puntoDe).length, tramo = (codigos: number[]) => { const a = codigos.map((n) => filtrados[n]!.desde.slice(0, 4)).sort(); return a[0] === a.at(-1) ? a[0]! : `${a[0]} a ${a.at(-1)}` }
    return informe(f, {
      titulo: `Masacres del conflicto armado. ${zona}`, nombre: `historia-${departamento ? departamento.toLowerCase() : 'el-salvador'}`, svg: svg.current!,
      sub: `${filtrados.length} ${filtrados.length === 1 ? 'hecho registrado' : 'hechos registrados'} por las fuentes consultadas, de ${filtrados[0]!.desde.slice(0, 4)} a ${filtrados.at(-1)!.desde.slice(0, 4)}.`,
      leyenda,
      mapa: `En el mapa hay ${enMapa} hechos. ${FORMAS}${enMapa < filtrados.length ? ` ${filtrados.length - enMapa} no aparecen, porque las fuentes no permiten ubicarlos.` : ''}`,
      hallazgos: frases,
      columnas: filtrados.length > 3 && !periodo ? { titulo: 'Hechos registrados por año', datos: anios.map((a) => [a, filtrados.filter((h) => h.desde.startsWith(a)).length]), nota: 'Cuenta hechos, no víctimas. Un año con menos registros puede ser un año menos documentado.' } : undefined,
      cuadros: [
        { titulo: 'Hechos por territorio', columnas: [{ titulo: 'Municipio', ancho: 0.25 }, { titulo: 'Distrito', ancho: 0.22 }, { titulo: 'Hechos', ancho: 0.09, derecha: true }, { titulo: 'Años', ancho: 0.14 }, { titulo: 'Cuáles', ancho: 0.3 }],
          grupos: desglose(filtrados).map((d) => ({ titulo: `${d.departamento}: ${d.n}`, filas: d.filas.map((x) => ({ celdas: [x.municipio, x.distrito, String(x.n), tramo(x.codigos), x.codigos.map((n) => filtrados[n]!.nombre).join(', ')], fuerte: 2 })) })) },
        { titulo: 'Los hechos, uno por uno', soloPdf: true, columnas: [{ titulo: 'Fecha', ancho: 0.2 }, { titulo: 'Hecho', ancho: 0.24 }, { titulo: 'Lugar', ancho: 0.32 }, { titulo: 'Víctimas', ancho: 0.24 }], grupos: [{ filas: filtrados.map((h) => ({ celdas: [fechaHecho(h), h.nombre, donde(h), victimas(h)], fuerte: 1 })) }] },
      ],
      notas: [`Fuentes: ${[...new Set(filtrados.flatMap((h) => h.fuentes.map((c) => nombreFuente(c.fuente).nombre)))].join('; ')}.`, AVISO],
    })
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-10">
        <section aria-labelledby="titulo" className="mapa-primero">
          <h1 id="titulo">Masacres del conflicto armado</h1>
          <p className="texto mt-3">Hechos de 1974 a 1991 que las fuentes registran como masacres o ejecuciones de varias personas. Si las fuentes no coinciden en la cifra o en la fecha, aquí se muestra lo que dice cada una.</p>
          {error && <div className="mt-4"><Aviso tipo="error">{error}</Aviso></div>}
          <div className="mt-4 mb-4 grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Año">{(p) => <select {...p} value={periodo} onChange={(e) => { setPunto(''); setPeriodo(e.target.value) }}><option value="">Todos</option><option value="antes">Antes de 1980</option>{anios.filter((a) => a >= '1980').map((a) => <option key={a} value={a}>{a}</option>)}</select>}</Campo>
            <Campo etiqueta="Respaldo">{(p) => <select {...p} value={respaldo} onChange={(e) => { setPunto(''); setRespaldo(e.target.value) }}><option value="">Todas las fuentes</option><option value="2">Con informe oficial, académico o internacional</option><option value="3">Con investigación internacional</option></select>}</Campo>
            <div className="sm:col-span-2"><ElegirNivel nombre="escala-historia" valor={escala} cambiar={(n) => { quitar(); setEscala(n) }} /></div>
            <AcercarA departamento={departamento} acercar={cambiar} escala={escala} elegido={lugar} elegir={elegirLugar} />
          </div>
          <MapaHechos hechos={filtrados} fuentes={fuentes} departamento={departamento} elegido={punto} elegir={elegir} escala={escala} lugar={lugar} elegirLugar={elegirLugar} dibujado={(x) => { svg.current = x }} />
          <div className="mt-4"><Descarga tipo="mapa" que="el mapa que está viendo" crear={lamina} /></div>
          <div className="mt-4"><Compartir que={lugar || departamento ? `la información de ${territorio(lugar || departamento)!.nombre}` : 'esta página'} texto={`${lugar ? nombreZona(lugar) : zona}: masacres del conflicto armado, según cada fuente, en el ${SITIO.nombre}.`} camino={enlaceLugar('/historia', lugar, departamento)} /></div>
          {filtrados.length > 0 && <div className="mt-4"><Descarga tipo="informe" que="mapa, análisis y detalle por territorio" crear={documento} /></div>}
        </section>

        <section ref={lado} aria-label={eligio ? 'Lo que eligió' : 'Análisis'} className="mt-10 scroll-mt-4 lg:mt-0">
          {eligio ? <>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b-2 border-tinta pb-2">
              <h2>{visibles.length === 1 ? '1 hecho' : `${visibles.length} hechos`} en {punto ? 'ese punto' : territorio(lugar)!.nombre}</h2>
              <button type="button" className="min-h-11 font-semibold text-anil-4 underline underline-offset-3" onClick={quitar}>Volver al análisis</button>
            </div>
            {!visibles.length && <p className="py-6 text-suave">No significa que no haya ocurrido nada: puede que ninguna fuente publicada lo recoja, o que no se sepa el lugar.</p>}
            <ul>{visibles.map((h) => <Uno key={h.codigo} h={h} fuentes={fuentes} abierto={visibles.length === 1} />)}</ul>
          </> : <>
            <Hallazgos frases={frases} />
            {filtrados.length > 0 && <div className="mt-8">
              <h3 className="text-base">Hechos registrados por año</h3>
              <svg viewBox="0 0 400 92" className="mt-1 w-full max-w-xl" role="img" aria-label={anios.map((a) => `${a}: ${filtrados.filter((h) => h.desde.startsWith(a)).length}`).join('; ')}>
                {anios.map((a, i) => { const n = filtrados.filter((h) => h.desde.startsWith(a)).length, paso = 400 / anios.length, alto = (n / masa) * 58; return (
                  <g key={a} textAnchor="middle" className="fill-tinta text-[9px]"><rect x={i * paso + 2} y={72 - alto} width={paso - 4} height={alto} className="fill-anil-4" /><text x={(i + 0.5) * paso} y={68 - alto} className="font-bold">{n || ''}</text><text x={(i + 0.5) * paso} y={85}>{a.slice(2)}</text></g>) })}
              </svg>
              <p className="text-sm text-suave">Cuenta hechos, no víctimas. Un año con menos registros puede ser un año menos documentado.</p>
            </div>}
            {!departamento && filtrados.length > 2 && <div className="mt-8"><Barras titulo="Hechos por departamento" datos={contar(filtrados, (h) => zonaEn(h.territorio, 1)).map(([c, n]) => ({ clave: c, nombre: territorio(c)!.nombre, n }))} elegir={cambiar} /></div>}
          </>}
        </section>
      </div>

      <section aria-labelledby="lista" className="mt-12">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b-2 border-tinta pb-2">
          <h2 id="lista">{!datos ? 'Hechos' : filtrados.length === 1 ? '1 hecho' : `${filtrados.length} hechos`}{departamento && ` en ${territorio(departamento)!.nombre}`}</h2>
          {filtrados.length > 0 && <button type="button" className="min-h-11 font-semibold text-anil-4 underline underline-offset-3" onClick={() => { csv(); contarDescarga('historia_csv') }}>Descargar datos (CSV)</button>}
        </div>
        {datos && !filtrados.length && <p className="py-8 text-suave">No hay hechos con ese filtro. Pruebe con otro año o departamento.</p>}
        <ul className="gap-x-10 lg:grid lg:grid-cols-2">{filtrados.slice(0, todos ? undefined : CORTA).map((h) => <Uno key={h.codigo} h={h} fuentes={fuentes} ancla abierto={h.codigo === abierto} />)}</ul>
        {filtrados.length > CORTA && <button type="button" className="boton-normal mt-4" onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `Ver los ${filtrados.length} hechos`}</button>}
      </section>
      {datos && <Fuentes fuentes={fuentes} sinMapa={hechos.filter((h) => !puntoDe(h)).length} />}
    </div>
  )
}

/** «ancla»: el de la lista completa, adonde llevan los enlaces. */
function Uno({ h, fuentes, abierto, ancla }: { h: Hecho; fuentes: FuenteHistorica[]; abierto: boolean; ancla?: boolean }) {
  const citas = h.fuentes.map((c) => ({ ...c, ...fuentes.find((f) => f.codigo === c.fuente)! }))
  return (
    <li id={ancla ? h.codigo : undefined} className="scroll-mt-4 border-b border-linea py-4">
      <p className="text-sm text-suave">{fechaHecho(h)}. {donde(h)}</p>
      <h3 className="mt-0.5">{h.nombre}</h3>
      <p className="mt-0.5 font-semibold">{victimas(h)}{respaldoDe(h, fuentes) === 1 && citas.length === 1 && citas[0]!.minimo !== null && citas[0]!.minimo === citas[0]!.maximo && ', según una recopilación'}</p>
      {h.resumen && <p className="mt-1">{h.resumen}</p>}
      {h.atribucion && <p className="mt-1">{h.atribucion}</p>}
      <details open={abierto} className="mt-1.5">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-anil-4 underline underline-offset-3">{citas.length === 1 ? '1 fuente' : `${citas.length} fuentes`} y ficha para descargar</summary>
        <ul className="mt-1 space-y-2">{citas.map((c) => <li key={c.fuente} className="border-l-4 border-linea pl-3"><span className="block">{loQueDice(c)}</span><a href={c.enlace} rel="noreferrer" className="text-sm">{c.nombre}</a><span className="block text-sm text-suave">{RESPALDO[c.respaldo]}</span></li>)}</ul>
        {h.nota && <p className="mt-3">{h.nota}</p>}
        <p className="mt-2 text-sm text-suave">{PRECISION[h.precision]}</p>
        <div className="mt-3 mb-2"><Descarga tipo="hecho" que="esta ficha" crear={(f) => fichaHecho(f, h, citas.map((c) => ({ nombre: c.nombre, enlace: c.enlace, detalle: loQueDice(c) })), PRECISION[h.precision])} /></div>
        <div className="mt-3 mb-2"><Compartir que="este hecho" texto={`${h.nombre}, ${fechaHecho(h)}. Lo que dice cada fuente, en el ${SITIO.nombre}.`} camino={`/historia?hecho=${h.codigo}`} /></div>
      </details>
    </li>
  )
}

const Fuentes = ({ fuentes, sinMapa }: { fuentes: FuenteHistorica[]; sinMapa: number }) => (
  <div className="texto mt-12">
    <h2 className="border-b-2 border-tinta pb-2">Cómo leer este registro</h2>
    <p className="mt-3">No está completo: hubo hechos que nadie denunció o que ninguna fuente publicada recoge. El Monumento a la Memoria y la Verdad, en San Salvador, menciona 194 masacres.</p>
    <p className="mt-3">La mayor parte viene de una base abierta que reúne el registro de Equipo Maíz y periódicos de la época. Esos casos no han sido comprobados uno por uno. Los colores del mapa separan lo que investigó un organismo internacional de lo que solo está en recopilaciones.</p>
    <p className="mt-3">Cuando un informe señala a un responsable, se dice qué informe lo hace. No se escriben nombres de personas.{sinMapa > 0 && ` ${sinMapa} hechos no aparecen en el mapa, porque las fuentes no permiten ubicarlos.`}</p>
    <h3 className="mt-6">Fuentes</h3>
    <ul className="mt-2 space-y-2">{fuentes.map((f) => <li key={f.codigo}><a href={f.enlace} rel="noreferrer">{f.nombre}</a>. <span className="text-suave">{RESPALDO[f.respaldo]}.</span></li>)}</ul>
    <p className="mt-4">¿Falta un hecho o hay un error? <Link to="/solicitud">Escríbanos con la fuente</Link>.</p>
  </div>
)
