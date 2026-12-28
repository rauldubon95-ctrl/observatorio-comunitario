import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Ficha, type Caso } from '../componentes/Territorio.tsx'
import { Collage, conMarca, type Entrada } from '../componentes/Collage.tsx'
import { Compartir } from '../componentes/Compartir.tsx'
import { claveDe, Mapa, RANGOS } from '../componentes/Mapa.tsx'
import { AcercarA, ElegirNivel, Marcar } from '../componentes/Zona.tsx'
import { cargarAmbientales, puntosDe } from '../lib/ambiente.ts'
import { Aviso, Campo, Descarga, fechaCorta, useCarga } from '../componentes/ui.tsx'
import { capaDe, CASOS, cargarDatos, NIVELES, numero, PALETAS, rangos, SIN_DATO, rotulo } from '../lib/capas.ts'
import { contarDescarga } from '../lib/contar.ts'
import { aCsv, descargar } from '../lib/csv.ts'
import { escuelasDe } from '../lib/escuelas.ts'
import { laminaMapa } from '../lib/fichas.ts'
import { colorDeTema, FAMILIAS, FONDOS, fondoDe, leyendaDe, TEMAS_NOTICIA, type Encima, type Punto } from '../lib/fondos.ts'
import { consultar } from '../lib/publico.ts'
import { enlaceLugar, lugarDelEnlace, nombreZona, ruta, TERRITORIOS } from '../lib/territorio.ts'
import { GESTION, HOGARES, type CasoPrensa, type Categoria, type Nivel, type Publicacion } from '../lib/tipos.ts'
import { PAIS, RAIZ, SITIO } from '../sitio.ts'

const RUTAS: Encima[] = ['rutas'], NADA: Encima[] = []
const NOTICIAS = TEMAS_NOTICIA.map((m) => ({ ...m, texto: `Noticia: ${m.texto.toLowerCase()}` })), AMBIENTALES = FAMILIAS.map((m) => ({ ...m, texto: `Caso ambiental: ${m.texto.toLowerCase()}` }))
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
  const [rios, setRios] = useState(false), [rutas, setRutas] = useState(false)
  const [llegada] = useState(() => lugarDelEnlace(new URLSearchParams(location.search)))
  const [departamento, setDepartamento] = useState(llegada.departamento)
  const [escala, setEscala] = useState<Nivel>(llegada.escala)
  const [elegido, setElegido] = useState(llegada.elegido)
  const [verNoticias, setVerNoticias] = useState(true), [punto, setPunto] = useState('')
  const [verEscuelas, setVerEscuelas] = useState(false), [ambiente, setAmbiente] = useState(false), [ramsar, setRamsar] = useState(false)
  const ir = useNavigate()
  const svg = useRef<SVGSVGElement | null>(null)
  const lado = useRef<HTMLElement>(null), pideVer = useRef(false), [llevar, setLlevar] = useState<{ clave: string }>()
  const enMapa = useMemo(() => (capas?.indicadores ?? []).filter((i) => i.en_mapa), [capas])
  const temas = useMemo(() => [...new Set(enMapa.map((i) => i.tema))], [enMapa])
  const capa = useMemo(() => capaDe(capas, elegida, escala, departamento), [capas, elegida, departamento, escala])
  const { datos: ambientales } = useCarga(async () => (ambiente ? puntosDe(await cargarAmbientales()) : undefined), [ambiente])
  const [categoria, setCategoria] = useState('')
  const [publicaciones = [], categorias = []] = datos ?? []
  const nombres = useMemo(() => new Map(categorias.map((c) => [c.codigo, c.nombre])), [categorias])

  const filtradas = useMemo(() => publicaciones.filter((p) => (!categoria || p.categoria === categoria) && (!fuente || (fuente === 'prensa') === !!p.prensa)), [publicaciones, categoria, fuente])
  // «circulos» son solo los reportes de comunidades: cada noticia ya tiene su propia marca.
  const { conteo, circulos } = useMemo(() => {
    const conteo = new Map<string, number>(), circulos = new Map<string, number>()
    for (const p of filtradas) for (const t of ruta(p.territorio)) for (const m of p.prensa ? [conteo] : [conteo, circulos]) m.set(t.codigo, (m.get(t.codigo) ?? 0) + 1)
    return { conteo, circulos }
  }, [filtradas])
  const puntos = useMemo<Punto[]>(() => [...(verNoticias ? filtradas.filter(conMarca).map((p) => ({ codigo: p.codigo, nombre: `${nombres.get(p.categoria)}, ${p.prensa!.lugar || nombreZona(p.territorio)}`, lon: p.prensa!.lon, lat: p.prensa!.lat, territorio: p.territorio, color: colorDeTema(p.categoria), forma: 'cuadro' as const, zona: true })) : []), ...(ambientales ?? [])], [verNoticias, filtradas, ambientales, nombres])
  const enPunto = punto ? puntos.filter((p) => claveDe(p) === punto) : [], noticiasEnPunto = filtradas.filter((p) => enPunto.some((x) => x.codigo === p.codigo)), distritoDelPunto = enPunto.length ? ruta(enPunto[0]!.territorio)[3] : undefined
  const elegirPunto = (p: string) => {
    const aqui = puntos.filter((x) => claveDe(x) === p)
    if (aqui.length && aqui.every((x) => !x.forma)) return void ir(`/ambiente?caso=${aqui[0]!.codigo}`)
    setPunto(p)
  }
  /** Desde el collage: el mapa va hasta la marca y la página sube hasta el mapa. */
  const verEnMapa = (p: Entrada) => { const clave = claveDe({ lon: p.prensa!.lon, lat: p.prensa!.lat, territorio: p.territorio }); if (!clave) return; pideVer.current = true; setVerNoticias(true); setElegido(''); setPunto(clave); setLlevar({ clave }) }
  // Lo elegido abre al lado del mapa. En el teléfono queda debajo, así que se baja hasta ahí; salvo que se haya pedido ver el mapa.
  useEffect(() => {
    lado.current?.scrollTo(0, 0)
    const alMapa = pideVer.current; pideVer.current = false
    if (alMapa) svg.current?.closest('figure')?.scrollIntoView({ block: 'start' })
    else if (punto && !matchMedia('(min-width: 1024px)').matches) lado.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [punto, elegido, llevar])
  const lista = filtradas.filter((p) => !departamento || ruta(p.territorio)[1]?.codigo === departamento)
  const casosElegido = useMemo<Caso[]>(() => (elegido ? filtradas.filter((p) => ruta(p.territorio).some((t) => t.codigo === elegido)).map((p) => ({ codigo: p.codigo, categoria: nombres.get(p.categoria) ?? '', resumen: p.resumen })) : []), [filtradas, elegido, nombres])
  const resumen = useMemo(() => {
    const suma = (i: string) => [...(capas?.de(i) ?? [])].filter(([t]) => !departamento || t.startsWith(`${departamento}-`)).reduce((n, [, v]) => n + v, 0)
    const [personas, km2] = [suma('poblacion'), suma('area_km2')]
    return personas && km2 ? { personas, densidad: personas / km2, municipios: TERRITORIOS.filter((t) => t.nivel === 2 && t.codigo.startsWith(departamento || RAIZ)).length, distritos: TERRITORIOS.filter((t) => t.nivel === 3 && t.codigo.startsWith(departamento || RAIZ)).length } : null
  }, [departamento, capas])
  const { datos: escuelas } = useCarga(async () => (verEscuelas && departamento ? escuelasDe(departamento) : undefined), [verEscuelas, departamento])
  const acercar = (c: string) => { setDepartamento(c); if (c && elegido && ruta(elegido)[1]?.codigo !== c) setElegido('') }
  const cambiarEscala = (n: Nivel) => { setEscala(n); setElegido(ruta(elegido)[n]?.codigo ?? '') }
  const sinMarca = lista.filter((p) => p.prensa && !conMarca(p)).length
  const soloDepartamento = departamento ? lista.filter((p) => p.nivel === 1 && !p.prensa).length : 0

  const zona = departamento ? nombreZona(departamento) : PAIS.nombre
  const casos = [categoria && nombres.get(categoria), fuente === 'prensa' ? 'casos de prensa' : fuente ? 'reportes de comunidades' : 'casos registrados'].filter(Boolean).join(', ')
  const titulo = `${capa ? `${capa.indicador.nombre} y casos` : 'Casos'} por territorio. ${zona} (${casos})`

  const lamina = (f: 'pdf' | 'png' | 'jpg') => {
    const i = capa?.indicador, colores = i ? (PALETAS[i.tema] ?? CASOS) : CASOS, textos = capa ? rangos(capa.cortes, capa.maximo, i!.decimales) : RANGOS
    const hayMarcas = !!svg.current!.querySelector('[data-marca]') && puntos.some((p) => p.forma && (!departamento || p.territorio.startsWith(departamento))), encima = [...(hayMarcas ? NOTICIAS : []), ...(ambiente ? AMBIENTALES : []), ...(ramsar ? [{ color: '#17c3d6', texto: 'Sitio Ramsar' }] : [])]
    // Las capas que se están viendo quedan anotadas en el mapa.
    const fondo = fondoDe(svg.current!.dataset.fondo ?? ''), suelo = leyendaDe(fondo)
    const marcas = [...(hayMarcas ? ['Cada cuadro es una noticia, en el centro del cantón, caserío o colonia que nombra la nota. Un rombo, si solo se sabe el distrito.'] : []), ...(circulos.size ? ['Los círculos oscuros son distritos con reportes de comunidades: más grande, más reportes.'] : [])]
    if (svg.current!.dataset.fuerza === 'nada') return laminaMapa(f, { titulo: FONDOS[fondo], sub: zona, svg: svg.current!, leyenda: [...suelo, ...encima], dato: 'Límites y casos publicados', notas: [...marcas, 'Los límites son una referencia visual, no límites legales.'] })
    return laminaMapa(f, {
      titulo: i ? i.nombre : 'Casos por territorio', sub: `${zona}, por ${NIVELES[capa?.nivel ?? (departamento ? 2 : 1)].uno}`, svg: svg.current!,
      leyenda: [...textos.map((texto, n) => ({ color: colores[n + colores.length - textos.length]!, texto })), ...(capa && [...TERRITORIOS].some((t) => t.nivel === capa.nivel && (!departamento || t.codigo.startsWith(departamento)) && !capa.valores.has(t.codigo)) ? [{ color: SIN_DATO, texto: 'Sin dato' }] : []), ...suelo, ...encima],
      dato: i ? rotulo(i) : 'Cantidad de casos publicados',
      notas: [...(i ? [`${i.descripcion} ${i.nota}`, `Fuente: ${i.fuente}, ${i.institucion}.`] : []), ...marcas, 'Las marcas no indican dónde hay más problemas. Lagos: © colaboradores de OpenStreetMap. Los límites son una referencia visual, no límites legales.'],
    })
  }

  const bajar = () => {
    contarDescarga('casos_csv')
    descargar('observatorio-publicaciones.csv', aCsv(lista.map((p) => ({
      codigo: p.codigo, fuente: p.prensa ? 'Prensa' : 'Comunidad', categoria: nombres.get(p.categoria), departamento: ruta(p.territorio)[1]?.nombre, municipio: ruta(p.territorio)[2]?.nombre ?? '',
      distrito: ruta(p.territorio)[3]?.nombre ?? '', lugar: p.prensa?.lugar ?? '', longitud: p.prensa?.lon ?? '', latitud: p.prensa?.lat ?? '', periodo: p.fecha.slice(0, 7), hogares: HOGARES[p.hogares],
      gestion: GESTION[p.gestion], resumen: p.resumen, medio: p.prensa?.medio ?? '', titulo_nota: p.prensa?.titulo ?? '', enlace: p.prensa?.enlace ?? '', fecha_nota: p.prensa?.publicado ?? '',
    }))))
  }

  const abierto = enPunto.length > 0 || !!(elegido && capas)
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 print:p-0">
      <section aria-labelledby="titulo" className="mapa-primero lg:grid lg:grid-cols-12 lg:gap-x-4 print:block">
        <h1 id="titulo" className="lg:col-span-7 print:hidden">Qué está pasando en cada territorio</h1>
        <p className="order-2 mt-3 text-sm lg:order-none lg:col-span-5 lg:mt-0 lg:self-end lg:text-right print:hidden">{resumen && <><strong>{departamento ? nombreZona(departamento).replace('Departamento de ', '') : PAIS.nombre}</strong>: {numero(resumen.personas)} habitantes en {resumen.municipios} municipios y {resumen.distritos} distritos, {numero(resumen.densidad)} por km²</>}{verEscuelas && !departamento && <span className="block font-semibold">Para ver las escuelas, elija a qué departamento acercar el mapa.</span>}</p>
        <div className="antes mt-4 mb-3 lg:col-span-3 print:hidden">
            <Campo etiqueta="Dato en el mapa">{(p) => (
              <select {...p} value={elegida} onChange={(e) => setElegida(e.target.value)}>
                {temas.map((t) => <optgroup key={t} label={t}>{enMapa.filter((i) => i.tema === t).map((i) => <option key={i.codigo} value={i.codigo}>{i.nombre}</option>)}</optgroup>)}
                <option value="">Cantidad de casos</option>
              </select>)}</Campo>
        </div>
        <div className="mt-3 lg:col-span-5 lg:mt-4 xl:col-span-4 print:hidden"><ElegirNivel nombre="escala" valor={escala} cambiar={cambiarEscala} /></div>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:col-span-4 lg:mt-4 lg:self-start xl:col-span-5 print:hidden"><AcercarA departamento={departamento} acercar={acercar} escala={escala} elegido={elegido} elegir={(c) => { setPunto(''); setElegido(c) }} /></div>
        <h2 className="mb-3 hidden print:block">{titulo}</h2>
        {errorCapas && <div className="lg:col-span-12"><Aviso tipo="error">No se pudieron cargar los datos por distrito. Recargue la página.</Aviso></div>}
        <div className={`mapa ${abierto ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
          <Mapa amplio llevar={llevar} conteo={conteo} circulos={circulos} departamento={departamento} elegido={elegido} elegir={(c) => { setPunto(''); setElegido(c) }} escala={escala} capa={capa} datos={capas} rios={rios} escuelas={escuelas} encima={rutas ? RUTAS : NADA} ramsar={ramsar} puntos={puntos} familias={[...(verNoticias ? NOTICIAS : []), ...(ambientales ? AMBIENTALES : [])]} punto={punto} elegirPunto={elegirPunto} dibujado={(x) => { svg.current = x }}
          capas={<>
            <Marcar texto="Noticias" valor={verNoticias} cambiar={(v) => { setVerNoticias(v); setPunto('') }} />
            <Marcar texto="Mostrar ríos" valor={rios} cambiar={setRios} /><Marcar texto="Mostrar escuelas" valor={verEscuelas} cambiar={setVerEscuelas} /><Marcar texto="Rutas de bus" valor={rutas} cambiar={setRutas} />
            <Marcar texto="Casos ambientales" valor={ambiente} cambiar={setAmbiente} /><Marcar texto="Sitios Ramsar" valor={ramsar} cambiar={setRamsar} />
          </>} />
        </div>
        {abierto && (
          <div className="mt-8 lg:col-span-4 lg:mt-0 print:hidden">
          <section ref={lado} tabIndex={0} aria-label="Lo que eligió en el mapa" className="scroll-mt-4 lg:sticky lg:top-4 lg:max-h-[calc(100svh-2rem)] lg:overflow-y-auto lg:pr-3 lg:pl-2">
        {enPunto.length > 0 && (
          <section aria-labelledby="en-el-punto" className="border-t-4 border-maiz pt-4 pb-6">
            <div className="flex items-start justify-between gap-3">
              <div><h2 id="en-el-punto">{noticiasEnPunto.length === 1 ? '1 noticia aquí' : `${noticiasEnPunto.length} noticias aquí`}</h2><p className="text-sm text-suave">{nombreZona(enPunto[0]!.territorio)}{enPunto[0]!.lon === null && '. De ' + (noticiasEnPunto.length === 1 ? 'esta' : 'estas') + ' solo se sabe el distrito'}</p></div>
              <button type="button" className="boton-normal" onClick={() => { setPunto(''); if (!matchMedia('(min-width: 1024px)').matches) svg.current?.scrollIntoView({ block: 'center' }) }}>Cerrar</button>
            </div>
            <ul className="mt-3">
              {noticiasEnPunto.map((p) => (
                <li key={p.codigo} className="border-t border-linea py-3">
                  <p className="text-sm text-suave">{p.prensa!.lugar && `${p.prensa!.lugar}. `}{fechaCorta(p.fecha)}</p>
                  <p className="font-semibold"><Link to={`/publicacion/${p.codigo}`}>{nombres.get(p.categoria)}</Link></p>
                  <p>{p.resumen}</p>
                  <p className="mt-1 text-sm text-suave">Fuente: <a href={p.prensa!.enlace} rel="noreferrer">{p.prensa!.medio}</a></p>
                </li>
              ))}
              {enPunto.filter((p) => !p.forma).map((p) => <li key={p.codigo} className="border-t border-linea py-3">Caso ambiental: <Link to={`/ambiente?caso=${p.codigo}`}>{p.nombre}</Link></li>)}
            </ul>
            {distritoDelPunto && distritoDelPunto.codigo !== elegido && <button type="button" className="boton-normal" onClick={() => { setPunto(''); setEscala(3); setElegido(distritoDelPunto.codigo) }}>Ver los datos de {distritoDelPunto.nombre}</button>}
          </section>
        )}
        {elegido && capas && <Ficha codigo={elegido} datos={capas} capa={capa} casos={casosElegido} cerrar={() => setElegido('')} viendo={() => ({ dato: svg.current?.dataset.fuerza === 'nada' ? undefined : capa?.indicador.codigo, fondo: fondoDe(svg.current?.dataset.fondo ?? '') })} acercar={departamento ? undefined : () => acercar(ruta(elegido)[1]!.codigo)} />}
          </section>
          </div>
        )}
        <div className="mt-4 gap-10 lg:col-span-12 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_auto] print:block">
          <div>
        <p className="mt-2 text-sm text-suave print:text-xs">Los casos son los registrados aquí. No indican dónde hay más problemas: la prensa no cubre todos los lugares por igual.{verNoticias && ' Toque una marca para leer la noticia. El cuadro está en el centro del cantón, caserío o colonia que nombra la nota, o en su escuela; no es el lugar exacto. El número dice cuántas hay ahí.'}{verNoticias && sinMarca > 0 && ` ${sinMarca === 1 ? '1 noticia no lleva marca' : `${sinMarca} noticias no llevan marca`} porque solo se sabe el municipio o el departamento, o porque el tema es delicado: ${sinMarca === 1 ? 'está' : 'están'} más abajo, entre las publicaciones.`}</p>
        {soloDepartamento > 0 && <p className="mt-2 text-sm text-suave">{soloDepartamento} de {lista.length} se muestran solo por departamento, porque en su zona hay menos de tres publicaciones.</p>}
            <p className="mt-2 hidden text-xs print:block">{SITIO.nombre}, {location.host}. Lámina del {fechaCorta(new Date().toLocaleDateString('sv-SE'))}, con los datos de ese día.</p>
          </div>
          <div className="mt-4 lg:mt-0"><Descarga tipo="mapa" que="el mapa que está viendo" crear={lamina} /></div>
          {!elegido && <div className="mt-4 lg:mt-0"><Compartir que={departamento ? `la información de ${ruta(departamento)[1]!.nombre}` : 'este mapa'} texto={`${zona}: población, agua, escuelas y casos registrados, en el ${SITIO.nombre}.`} camino={enlaceLugar('/', '', departamento)} /></div>}
        </div>
      </section>

      <section aria-labelledby="lista" className="mt-10 border-t-2 border-tinta pt-5 print:hidden">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div className="max-w-[60ch]">
            <h2 id="lista">{!datos ? 'Publicaciones' : lista.length === 1 ? '1 publicación' : `${lista.length} publicaciones`}{departamento && ` en ${ruta(departamento)[1]!.nombre}`}</h2>
            <p className="mt-1 text-suave">Reportes de comunidades, revisados por organizaciones, y casos publicados por la prensa. De quien reporta no se muestra ni la identidad ni el lugar exacto.</p>
          </div>
          <div className="grid w-full gap-3 sm:w-auto sm:grid-cols-[15rem_12rem]">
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
        </div>
        {error && <div className="mt-4"><Aviso tipo="error">{error}</Aviso></div>}
        {datos && lista.length === 0 && (
          <p className="py-8 text-suave">{publicaciones.length ? 'No hay publicaciones con ese filtro. Pruebe con otro tema o departamento.' : 'Todavía no hay publicaciones. Aparecerán aquí cuando una organización apruebe los primeros reportes.'}</p>
        )}
        {lista.length > 0 && <Collage key={`${categoria}${fuente}${departamento}`} lista={lista} temas={nombres} ver={verEnMapa} />}
        <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 text-sm">
          <p>¿Falta algo de su territorio? Vea <Link to="/colaborar">cómo colaborar</Link>.</p>
          {lista.length > 0 && <button type="button" onClick={bajar} className="min-h-11 text-base font-semibold text-anil-4 underline underline-offset-3">Descargar datos (CSV)</button>}
          <p className="w-full text-suave">Los recortes de mapa son de nuestro plano: © colaboradores de <a href="https://www.openstreetmap.org/copyright" rel="noreferrer">OpenStreetMap</a> y ESA WorldCover 2021. La silueta es el distrito, municipio o departamento cuando la nota no permite saber más.</p>
        </div>
      </section>
    </div>
  )
}
