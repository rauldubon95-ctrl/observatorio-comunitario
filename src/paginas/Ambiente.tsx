import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { claveDe, coloresDe, Mapa } from '../componentes/Mapa.tsx'
import { Compartir } from '../componentes/Compartir.tsx'
import { Aviso, Campo, Descarga, fechaCorta, useCarga } from '../componentes/ui.tsx'
import { AcercarA, Barras, ElegirNivel, Hallazgos, Marcar } from '../componentes/Zona.tsx'
import { cargarAmbientales, cargarEstudios, dondeEsta, EXACTITUD, puntosDe, referencia } from '../lib/ambiente.ts'
import { capaDe, cargarDatos, NIVELES, numero, rangos, rotulo } from '../lib/capas.ts'
import { contarDescarga } from '../lib/contar.ts'
import { aCsv, descargar } from '../lib/csv.ts'
import { informe, laminaMapa, type Formato } from '../lib/fichas.ts'
import { ESTADOS, FAMILIAS, fondoDe, leyendaDe, LEYENDAS, TIPOS, type Encima } from '../lib/fondos.ts'
import { useContornos } from '../lib/dibujo.ts'
import { contar, desglose, leerAmbiente, ramsarDe, zonaEn } from '../lib/resumen.ts'
import { enlaceLugar, lugarDelEnlace, nombreZona, ruta, territorio } from '../lib/territorio.ts'
import type { Ambiental, Estudio, Nivel } from '../lib/tipos.ts'
import { PAIS, SITIO } from '../sitio.ts'

const DATOS = ['perdida_pct', 'arboles_pct', 'construido_pct', 'ramsar_pct', 'protegida_pct', 'incendios_tasa', 'riesgo', 'inundacion', 'deslizamiento', 'sequia', 'agua_chorro', 'sin_sanitario', 'recoleccion_basura', 'cana_area', 'densidad']
const VINETA = [['arboles_pct', 'Territorio con árboles'], ['perdida_pct', 'Árboles perdidos desde 2001'], ['construido_pct', 'Territorio construido'], ['ramsar_pct', 'En sitio Ramsar'], ['protegida_pct', 'En área protegida'], ['cana_area', 'Sembrado de caña'], ['riesgo', 'Riesgo de desastres, 0 a 10']] as const
/** Cuántos se ven antes de pedir la lista completa: en un teléfono, todos juntos son treinta pantallas. */
const CORTA = 10
const PERDIDA: Encima[] = ['bosque'], NADA: Encima[] = [], SATELITE = { fondo: 'imagen' } as const

export default function Ambiente() {
  const { datos: casos, error } = useCarga(cargarAmbientales, []), { datos: capas } = useCarga(cargarDatos, []), { datos: estudios = [] } = useCarga(cargarEstudios, []), contornos = useContornos(true)
  const [parametros, setParametros] = useSearchParams(), llegada = lugarDelEnlace(parametros), { departamento } = llegada, abierto = parametros.get('caso') ?? ''
  const [dato, setDato] = useState(''), [tipo, setTipo] = useState(''), [estado, setEstado] = useState('')
  const [ramsar, setRamsar] = useState(true), [protegidas, setProtegidas] = useState(false), [bosque, setBosque] = useState(false), [ver, setVer] = useState(true)
  const [punto, setPunto] = useState(''), [elegido, setElegido] = useState(llegada.elegido), [escala, setEscala] = useState<Nivel>(llegada.escala), { uno } = NIVELES[escala]
  const [todos, setTodos] = useState(!!abierto), [toda, setToda] = useState(false)
  const svg = useRef<SVGSVGElement | null>(null), lado = useRef<HTMLElement>(null)
  const filtrados = useMemo(() => (casos ?? []).filter((c) => (!tipo || c.tipo === tipo) && (!estado || c.estado === estado) && (!departamento || zonaEn(c.territorio, 1) === departamento)), [casos, tipo, estado, departamento])
  const puntos = useMemo(() => puntosDe(filtrados), [filtrados]), capa = useMemo(() => capaDe(capas, dato, escala, departamento), [capas, dato, escala, departamento])
  const eligio = !!(punto || elegido), visibles = eligio ? filtrados.filter((c) => (punto ? claveDe(c) === punto : ruta(c.territorio).some((t) => t.codigo === elegido))) : []
  // Con un filtro puesto, solo los estudios de los casos que quedan. Sin filtro, también los que tratan de todo el país.
  const porCaso = useMemo(() => { const m = new Map<string, Estudio[]>(); for (const e of estudios) for (const c of e.casos) m.set(c, [...(m.get(c) ?? []), e]); return m }, [estudios])
  const lecturas = useMemo(() => { const hay = new Set(filtrados.map((c) => c.codigo)); return estudios.filter((e) => (e.casos.length ? e.casos.some((c) => hay.has(c)) : !tipo && !estado && !departamento)) }, [estudios, filtrados, tipo, estado, departamento])
  const humedales = ramsarDe(contornos).filter((r) => !departamento || r.d?.some((d) => d.startsWith(`${departamento}-`)))
  const frases = useMemo(() => leerAmbiente(filtrados, capas, contornos, departamento), [filtrados, capas, contornos, departamento])
  useEffect(() => { if (abierto && casos) document.getElementById(abierto)?.scrollIntoView({ block: 'start' }) }, [abierto, casos])
  const elegir = (c: string) => { setPunto(''); setElegido(c) }
  const quitar = () => { setPunto(''); setElegido('') }
  const cambiar = (d: string) => { quitar(); setParametros(d ? { departamento: d } : {}, { replace: true }) }
  const bajar = (si: boolean) => { if (si && !matchMedia('(min-width: 1024px)').matches) lado.current?.scrollIntoView() }
  const zona = departamento ? nombreZona(departamento) : PAIS.nombre, encima = bosque ? PERDIDA : NADA

  const csv = () => { contarDescarga('ambiente_csv'); descargar('observatorio-ambiente.csv', aCsv(filtrados.map((c) => ({
    codigo: c.codigo, nombre: c.nombre, tipo: TIPOS[c.tipo].nombre, estado: ESTADOS[c.estado], desde: c.desde ?? '', departamento: ruta(c.territorio)[1]?.nombre, municipio: ruta(c.territorio)[2]?.nombre ?? '', distrito: ruta(c.territorio)[3]?.nombre ?? '',
    lugar: c.lugar, longitud: c.lon ?? '', latitud: c.lat ?? '', ubicacion: EXACTITUD[c.precision], resumen: c.resumen, situacion: c.situacion, nota: c.nota, fuentes: c.fuentes.map((f) => `${f.nombre}: ${f.titulo}. ${f.enlace}`).join(' | '),
  })))) }
  const nombreDe = (c: string) => casos?.find((x) => x.codigo === c)?.nombre ?? c
  const csvEstudios = () => { contarDescarga('estudios_csv'); descargar('observatorio-estudios-ambientales.csv', aCsv(lecturas.map((e) => ({ autores: e.autores, anio: e.anio, titulo: e.titulo, publicado_en: e.publicado_en, tipo: referencia(e).split('.')[0], enlace: e.enlace, acceso_abierto: e.abierto ? 'Sí' : 'No', resumen: e.resumen, casos: e.casos.map(nombreDe).join(' | ') })))) }
  /** Lo que se está viendo en el mapa, para explicarlo al descargarlo. */
  const enMapa = () => {
    const mapa = svg.current!.dataset, i = mapa.fuerza === 'nada' ? undefined : capa?.indicador, textos = i && capa ? rangos(capa.cortes, capa.maximo, i.decimales) : [], colores = coloresDe(capa, encima)
    return { i, leyenda: [...(ver ? FAMILIAS : []), ...(ramsar ? [{ color: '#17c3d6', texto: 'Sitio Ramsar' }] : []), ...(protegidas ? [{ color: '#2e8b4a', texto: 'Área protegida' }] : []), ...(bosque ? LEYENDAS.bosque : []), ...leyendaDe(fondoDe(mapa.fondo ?? '')), ...textos.map((texto, n) => ({ texto, color: colores[n + colores.length - textos.length]! }))] }
  }
  const sobre = tipo ? `, sobre ${TIPOS[tipo as Ambiental['tipo']].nombre.toLowerCase()}` : '', LIMITES = 'Los límites son una referencia visual, no límites legales.'
  const lamina = (f: Formato) => {
    const { i, leyenda } = enMapa(), n = elegido ? visibles.length : filtrados.length
    return laminaMapa(f, {
      titulo: ver || !i ? 'Casos ambientales y humedales' : i.nombre, sub: zona, svg: svg.current!, leyenda,
      dato: [i && rotulo(i), ver && `${elegido ? nombreZona(elegido) : zona}: ${n === 1 ? '1 caso registrado' : `${n} casos registrados`}${sobre}`].filter(Boolean).join('. ') || 'Límites del territorio',
      notas: [...(ver ? ['Un rombo indica que solo se sabe el distrito. El registro no está completo: reúne lo que organizaciones, prensa e instituciones han publicado.'] : []), ...(i ? [`${i.descripcion} ${i.nota} Fuente: ${i.fuente}, ${i.institucion}.`] : []), `${ramsar ? 'Sitios Ramsar: Autoridad Salvadoreña del Agua y Ministerio de Medio Ambiente. ' : ''}${LIMITES}`],
    })
  }
  const documento = (f: Formato) => {
    const { i, leyenda } = enMapa()
    return informe(f, {
      titulo: `Casos ambientales. ${zona}`, nombre: `ambiente-${departamento ? departamento.toLowerCase() : 'el-salvador'}`, sub: `${filtrados.length} casos registrados por organizaciones, prensa e instituciones${sobre}.`, svg: svg.current!, leyenda,
      mapa: [ver && 'Un rombo indica que solo se sabe el distrito.', i && `Colores: ${rotulo(i)}. Fuente: ${i.fuente}, ${i.institucion}.`].filter(Boolean).join(' '),
      hallazgos: frases,
      cuadros: [
        { titulo: 'Casos por territorio', columnas: [{ titulo: 'Municipio', ancho: 0.3 }, { titulo: 'Distrito', ancho: 0.27 }, { titulo: 'Casos', ancho: 0.08, derecha: true }, { titulo: 'Temas', ancho: 0.35 }],
          grupos: desglose(filtrados).map((d) => ({ titulo: `${d.departamento}: ${d.n}`, filas: d.filas.map((x) => ({ celdas: [x.municipio, x.distrito, String(x.n), contar(x.codigos.map((n) => filtrados[n]!), (c) => TIPOS[c.tipo].nombre).map(([t, n]) => (n > 1 ? `${t} (${n})` : t)).join('. ')], fuerte: 2 })) })) },
        ...(humedales.length ? [{ titulo: 'Sitios Ramsar', columnas: [{ titulo: 'Humedal', ancho: 0.24 }, { titulo: 'Desde', ancho: 0.1 }, { titulo: 'Hectáreas', ancho: 0.12, derecha: true }, { titulo: 'Qué protege y qué lo amenaza', ancho: 0.54 }], grupos: [{ filas: humedales.map((r) => ({ celdas: [r.n, (r.fecha ?? '').slice(0, 4), numero(r.ha ?? 0), `${r.que} ${r.amenaza}`], fuerte: 0 })) }] }] : []),
        { titulo: 'Los casos, uno por uno', soloPdf: true, columnas: [{ titulo: 'Caso', ancho: 0.24 }, { titulo: 'Lugar', ancho: 0.22 }, { titulo: 'Qué ocurre', ancho: 0.54 }], grupos: [{ filas: filtrados.map((c) => ({ celdas: [c.nombre, dondeEsta(c), `${c.resumen} ${c.situacion} Fuentes: ${c.fuentes.map((x) => x.nombre).filter((x, n, t) => t.indexOf(x) === n).join(', ')}.`], fuerte: 0 })) }] },
      ],
      notas: ['El registro no está completo: reúne lo que organizaciones, prensa e instituciones han publicado. Los resúmenes son propios y dicen lo que afirma cada fuente. Los enlaces están en el sitio.', 'Sitios Ramsar: Autoridad Salvadoreña del Agua, Ministerio de Medio Ambiente y lista de la Convención de Ramsar. ' + LIMITES],
    })
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-10">
        <section aria-labelledby="titulo" className="mapa-primero">
          <h1 id="titulo">Casos ambientales y humedales</h1>
          <p className="texto mt-3">Problemas ambientales que registran organizaciones, prensa e instituciones, sobre imágenes de satélite y datos por distrito.</p>
          {error && <div className="mt-4"><Aviso tipo="error">{error}</Aviso></div>}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Tema">{(p) => <select {...p} value={tipo} onChange={(e) => { quitar(); setTipo(e.target.value) }}><option value="">Todos los temas</option>{Object.entries(TIPOS).map(([c, t]) => <option key={c} value={c}>{t.nombre}</option>)}</select>}</Campo>
            <Campo etiqueta={`Color por ${uno}`}>{(p) => <select {...p} value={dato} onChange={(e) => setDato(e.target.value)}><option value="">Ninguno, para ver el territorio</option>{DATOS.flatMap((c) => (capas?.indicadores ?? []).filter((i) => i.codigo === c)).map((i) => <option key={i.codigo} value={i.codigo}>{i.nombre}</option>)}</select>}</Campo>
            <div className="sm:col-span-2"><ElegirNivel nombre="escala-ambiente" valor={escala} cambiar={(n) => { quitar(); setEscala(n) }} /></div>
            <AcercarA departamento={departamento} acercar={cambiar} escala={escala} elegido={elegido} elegir={elegir} />
          </div>
          <fieldset className="mt-1 mb-2 flex flex-wrap gap-x-5"><legend className="sr-only">Mostrar en el mapa</legend>
            <Marcar texto="Casos" valor={ver} cambiar={setVer} /><Marcar texto="Sitios Ramsar" valor={ramsar} cambiar={setRamsar} /><Marcar texto="Áreas protegidas" valor={protegidas} cambiar={setProtegidas} /><Marcar texto="Árboles perdidos desde 2001" valor={bosque} cambiar={setBosque} />
          </fieldset>
          <Mapa departamento={departamento} elegido={elegido} elegir={(c) => { elegir(c === elegido ? '' : c); bajar(c !== elegido) }} escala={escala} capa={capa} sinColor={!dato} inicial={SATELITE} datos={capas} vineta={VINETA} encima={encima} ramsar={ramsar} protegidas={protegidas} puntos={ver ? puntos : undefined} punto={punto} elegirPunto={(p) => { setElegido(''); setPunto(p); bajar(!!p) }} familias={ver ? FAMILIAS : undefined} dibujado={(x) => { svg.current = x }} />
          <div className="mt-4"><Descarga tipo="mapa" que="el mapa que está viendo" crear={lamina} /></div>
          <div className="mt-4"><Compartir que={elegido || departamento ? `la información de ${territorio(elegido || departamento)!.nombre}` : 'esta página'} texto={`${elegido ? nombreZona(elegido) : zona}: casos ambientales y humedales, en el ${SITIO.nombre}.`} camino={enlaceLugar('/ambiente', elegido, departamento)} /></div>
          {filtrados.length > 0 && <div className="mt-4"><Descarga tipo="informe" que="mapa, análisis y detalle por territorio" crear={documento} /></div>}
        </section>

        <section ref={lado} aria-label={eligio ? 'Lo que eligió' : 'Análisis'} className="mt-10 scroll-mt-4 lg:mt-0">
          {eligio ? <>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b-2 border-tinta pb-2">
              <h2>{visibles.length === 1 ? '1 caso' : `${visibles.length} casos`} en {elegido ? territorio(elegido)!.nombre : 'ese punto'}</h2>
              <button type="button" className="min-h-11 font-semibold text-anil-4 underline underline-offset-3" onClick={quitar}>Volver al análisis</button>
            </div>
            {!visibles.length && <p className="py-6 text-suave">No significa que no haya problemas: puede que nadie los haya publicado.</p>}
            <ul>{visibles.map((c) => <Uno key={c.codigo} c={c} estudios={porCaso.get(c.codigo)} abierto={visibles.length === 1} />)}</ul>
          </> : <>
            <Hallazgos frases={frases} />
            {filtrados.length > 2 && <div className="mt-8 space-y-8">
              <Barras titulo="Casos por tema" datos={contar(filtrados, (c) => c.tipo).map(([c, n]) => ({ clave: c, nombre: TIPOS[c as Ambiental['tipo']].nombre, n, color: TIPOS[c as Ambiental['tipo']].color }))} elegir={(c) => { quitar(); setTipo(c === tipo ? '' : c) }} />
              {!departamento && <Barras titulo="Casos por departamento" datos={contar(filtrados, (c) => zonaEn(c.territorio, 1)).map(([c, n]) => ({ clave: c, nombre: territorio(c)!.nombre, n }))} elegir={cambiar} />}
            </div>}
          </>}
        </section>
      </div>

      <section aria-labelledby="lista" className="mt-12">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b-2 border-tinta pb-2">
          <h2 id="lista">{!casos ? 'Casos' : filtrados.length === 1 ? '1 caso' : `${filtrados.length} casos`}{departamento && ` en ${territorio(departamento)!.nombre}`}</h2>
          {filtrados.length > 0 && <button type="button" className="min-h-11 font-semibold text-anil-4 underline underline-offset-3" onClick={csv}>Descargar datos (CSV)</button>}
        </div>
        <div className="mt-3 max-w-xs"><Campo etiqueta="Situación">{(p) => <select {...p} value={estado} onChange={(e) => { quitar(); setEstado(e.target.value) }}><option value="">Todas</option>{Object.entries(ESTADOS).map(([c, t]) => <option key={c} value={c}>{t}</option>)}</select>}</Campo></div>
        {casos && !filtrados.length && <p className="py-8 text-suave">No hay casos con ese filtro. Pruebe con otro tema o departamento.</p>}
        <ul className="gap-x-10 lg:grid lg:grid-cols-2">{filtrados.slice(0, todos ? undefined : CORTA).map((c) => <Uno key={c.codigo} c={c} estudios={porCaso.get(c.codigo)} ancla abierto={c.codigo === abierto} />)}</ul>
        {filtrados.length > CORTA && <button type="button" className="boton-normal mt-4" onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `Ver los ${filtrados.length} casos`}</button>}
      </section>

      {lecturas.length > 0 && <section aria-labelledby="estudios" className="mt-12">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b-2 border-tinta pb-2">
          <h2 id="estudios">{lecturas.length === 1 ? '1 estudio' : `${lecturas.length} estudios`} sobre estos casos</h2>
          <button type="button" className="min-h-11 font-semibold text-anil-4 underline underline-offset-3" onClick={csvEstudios}>Descargar bibliografía (CSV)</button>
        </div>
        <p className="texto mt-3">Artículos, tesis y libros, con lo que encontró cada uno. No siempre coinciden entre sí ni con las denuncias, y eso también importa.</p>
        <ul className="gap-x-10 lg:grid lg:grid-cols-2">{lecturas.slice(0, toda ? undefined : CORTA).map((e) => (
          <li key={e.codigo} className="border-b border-linea py-4">
            <h3 className="text-base"><a href={e.enlace} rel="noreferrer">{e.titulo}</a></h3>
            <p className="text-sm text-suave">{e.autores}. {referencia(e)}</p>
            <p className="mt-1">{e.resumen}</p>
            <p className="mt-1 text-sm text-suave">{e.casos.length ? `Sobre: ${e.casos.map(nombreDe).join('; ')}.` : 'Sobre todo el país.'}</p>
          </li>))}</ul>
        {lecturas.length > CORTA && <button type="button" className="boton-normal mt-4" onClick={() => setToda(!toda)}>{toda ? 'Ver menos' : `Ver los ${lecturas.length} estudios`}</button>}
      </section>}

      {humedales.length > 0 && <section aria-labelledby="ramsar" className="mt-12">
        <h2 id="ramsar" className="border-b-2 border-tinta pb-2">{humedales.length === 1 ? 'Sitio Ramsar' : `Los ${humedales.length} sitios Ramsar`}</h2>
        <p className="texto mt-3">Humedales de importancia internacional. El país se comprometió a conservarlos al sumarlos a la Convención de Ramsar.</p>
        <ul className="gap-x-10 lg:grid lg:grid-cols-2">{humedales.map((r) => <li key={r.id} className="border-b border-linea py-4"><h3>{r.n}</h3><p className="text-sm text-suave">Desde {r.fecha?.slice(0, 4)}. {numero(r.ha ?? 0)} hectáreas. {enDistritos(r.d ?? [])}</p><p className="mt-1">{r.que}</p><p className="mt-1">{r.amenaza}</p><p className="mt-1 text-sm"><a href={`https://rsis.ramsar.org/es/ris/${r.id}`} rel="noreferrer">Ficha oficial en Ramsar</a></p></li>)}</ul>
      </section>}
      {casos && <section aria-labelledby="leer" className="texto mt-12">
        <h2 id="leer" className="border-b-2 border-tinta pb-2">Cómo leer este registro</h2>
        <p className="mt-3">No están todos los problemas ambientales del país. La base es el registro de conflictos que la UNES publicó en 2023, el Atlas de Justicia Ambiental, notas de prensa de 2024 a 2026 y documentos del Ministerio de Medio Ambiente. Los estudios se buscaron en OpenAlex, un índice abierto de publicaciones académicas, y se resumieron a partir de lo que publican sus autores. Cada caso dice de cuándo es su última noticia.</p>
        <p className="mt-3">Los resúmenes dicen lo que afirma cada fuente. No se escriben nombres de personas ni de empresas privadas. Cuando la coordenada de la fuente caía en otro distrito, se corrigió con el nombre del lugar o se dejó solo el distrito.</p>
        <p className="mt-3">¿Falta un caso o hay un error? <Link to="/solicitud">Escríbanos con la fuente</Link>.</p>
      </section>}
    </div>
  )
}

const enDistritos = (d: string[]) => (d.length ? `Toca ${d.length} ${d.length === 1 ? NIVELES[3].uno : NIVELES[3].varios}: ${d.map((c) => territorio(c)?.nombre).filter(Boolean).join(', ')}.` : '')

/** «ancla»: el de la lista completa, adonde llevan los enlaces. */
const Uno = ({ c, estudios, abierto, ancla }: { c: Ambiental; estudios?: Estudio[]; abierto: boolean; ancla?: boolean }) => (
  <li id={ancla ? c.codigo : undefined} className="scroll-mt-4 border-b border-linea py-4">
    <p className="text-sm text-suave"><span className="mr-1.5 inline-block size-2.5 rounded-full" style={{ backgroundColor: TIPOS[c.tipo].color }} aria-hidden />{TIPOS[c.tipo].nombre}. {ESTADOS[c.estado]}{c.desde ? `. Desde ${c.desde}` : ''}</p>
    <h3 className="mt-0.5">{c.nombre}</h3>
    <p className="text-sm text-suave">{dondeEsta(c)}</p>
    <p className="mt-1">{c.resumen}</p>
    {c.situacion && <p className="mt-1">{c.situacion}</p>}
    <details open={abierto} className="mt-1.5">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-anil-4 underline underline-offset-3">{c.fuentes.length === 1 ? '1 fuente' : `${c.fuentes.length} fuentes`}{estudios && (estudios.length === 1 ? ' y 1 estudio' : ` y ${estudios.length} estudios`)}</summary>
      <ul className="mt-1 space-y-2">{c.fuentes.map((f) => <li key={f.enlace} className="border-l-4 border-linea pl-3"><a href={f.enlace} rel="noreferrer">{f.titulo}</a><span className="block text-sm text-suave">{f.nombre}{f.publicado ? `, ${fechaCorta(f.publicado)}` : ''}</span></li>)}</ul>
      {estudios && <><h4 className="mt-3 text-sm font-bold">Estudios</h4><ul className="mt-1 space-y-2">{estudios.map((e) => <li key={e.codigo} className="border-l-4 border-anil-2 pl-3"><a href={e.enlace} rel="noreferrer">{e.titulo}</a><span className="block text-sm text-suave">{e.autores}. {referencia(e)}</span><span className="block text-sm">{e.resumen}</span></li>)}</ul></>}
      {c.nota && <p className="mt-3 text-sm">{c.nota}</p>}
      <p className="mt-2 text-sm text-suave">{EXACTITUD[c.precision]}</p>
      <div className="mt-3 mb-2"><Compartir que="este caso" texto={`${c.nombre}. ${nombreZona(c.territorio)}. Caso ambiental, con sus fuentes, en el ${SITIO.nombre}.`} camino={`/ambiente?caso=${c.codigo}`} /></div>
    </details>
  </li>
)
