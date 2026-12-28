import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { coloresDe, Mapa } from '../componentes/Mapa.tsx'
import { Compartir } from '../componentes/Compartir.tsx'
import { Aviso, Campo, Descarga, Tabla, useCarga } from '../componentes/ui.tsx'
import { AcercarA, ElegirNivel, Hallazgos, Marcar } from '../componentes/Zona.tsx'
import { capaDe, cargarDatos, NIVELES, numero, rangos, rotulo, type DatosMapa } from '../lib/capas.ts'
import { contarDescarga } from '../lib/contar.ts'
import { aCsv, descargar } from '../lib/csv.ts'
import { useArchivo } from '../lib/dibujo.ts'
import { informe, laminaMapa, type Celda, type Formato } from '../lib/fichas.ts'
import { fondoDe, leyendaDe, LEYENDAS, type Encima } from '../lib/fondos.ts'
import { leerTransporte } from '../lib/resumen.ts'
import { enlaceLugar, lugarDelEnlace, nombreZona, ruta, territorio, TERRITORIOS } from '../lib/territorio.ts'
import type { Nivel } from '../lib/tipos.ts'
import { PAIS, SITIO } from '../sitio.ts'

const PROPIOS = ['rutas_bus', 'rutas_autobus', 'rutas_microbus', 'flota_tasa', 'flota_local', 'vehiculos_tasa', 'viales_tasa', 'via_pavimentada']
const COMPARAR = ['densidad', 'rural', 'carencias', 'fuera_escuela', 'habitantes_salud', 'desempleo', 'pobreza', 'riesgo']
const VINETA = [['rutas_bus', 'Rutas que pasan'], ['rutas_autobus', 'De autobús'], ['rutas_microbus', 'De microbús'], ['flota', 'Flota, 2020'], ['flota_tasa', 'Flota por 10 mil habitantes'], ['flota_local', 'Flota registrada, 2019'], ['viales_fallecidos', 'Fallecidos en siniestros, 2021 a 2025'], ['densidad', 'Habitantes por km²']] as const
const RUTAS: Encima[] = ['rutas'], NADA: Encima[] = []
/** Qué columnas tiene el cuadro en cada nivel. La flota solo se publica por departamento y, por distrito, en el área metropolitana. */
const COLUMNAS: Record<Nivel, [codigo: string, titulo: string, decimales: number][]> = {
  1: [['flota_autobuses', 'Autobuses', 0], ['flota_microbuses', 'Microbuses', 0], ['flota', 'Flota total', 0], ['flota_tasa', 'Por cada 10 mil habitantes', 1], ['rutas_bus', 'Rutas que pasan', 0], ['viales_fallecidos', 'Fallecidos en siniestros, 2021 a 2025', 0]],
  2: [['rutas_autobus', 'Rutas de autobús', 0], ['rutas_microbus', 'Rutas de microbús', 0], ['rutas_bus', 'Rutas que pasan', 0], ['poblacion', 'Habitantes', 0], ['viales_fallecidos', 'Fallecidos en siniestros, 2021 a 2025', 0]],
  3: [['rutas_autobus', 'Rutas de autobús', 0], ['rutas_microbus', 'Rutas de microbús', 0], ['rutas_bus', 'Rutas que pasan', 0], ['flota_local', 'Flota registrada', 0], ['poblacion', 'Habitantes', 0], ['viales_fallecidos', 'Fallecidos en siniestros, 2021 a 2025', 0]],
}
const filasDe = (datos: DatosMapa, nivel: Nivel, departamento: string) => {
  const orden = nivel === 1 ? 'flota' : 'rutas_bus'
  return TERRITORIOS.filter((t) => t.nivel === nivel && (!departamento || t.codigo === departamento || t.codigo.startsWith(`${departamento}-`))).map((t) => ({ t, v: COLUMNAS[nivel].map(([c]) => datos.en(c, t.codigo)) })).sort((a, b) => (datos.en(orden, b.t.codigo) ?? -1) - (datos.en(orden, a.t.codigo) ?? -1))
}
const SIN_FLOTA = 'El Viceministerio de Transporte publica cuántos autobuses y microbuses hay por departamento (2020) y, por distrito, solo en 14 del área metropolitana de San Salvador (2019). Para el resto no se encontró el dato y aquí no se estima.'
const POR_NIVEL: Record<Nivel, string> = { 1: SIN_FLOTA, 2: `Una ruta que pasa por varios distritos del municipio cuenta una sola vez. ${SIN_FLOTA}`, 3: `«Flota registrada» son las unidades de las rutas que tienen su registro en el distrito, no las que pasan. ${SIN_FLOTA}` }

export default function Transporte() {
  const { datos, error } = useCarga(cargarDatos, []), terminales = useArchivo<[string, number, number][]>('/geo/terminales.json')
  const [parametros, setParametros] = useSearchParams(), llegada = lugarDelEnlace(parametros), { departamento } = llegada
  const [dato, setDato] = useState('densidad'), [escala, setEscala] = useState<Nivel>(llegada.escala), [recorridos, setRecorridos] = useState(true), [verTerminales, setVerTerminales] = useState(false), [elegido, setElegido] = useState(llegada.elegido), [todas, setTodas] = useState(false)
  const svg = useRef<SVGSVGElement | null>(null)
  const capa = useMemo(() => capaDe(datos, dato, escala, departamento), [datos, dato, escala, departamento])
  const frases = useMemo(() => (datos ? leerTransporte(datos, departamento) : []), [datos, departamento])
  const filas = useMemo(() => (datos ? filasDe(datos, escala, departamento) : []), [datos, escala, departamento])
  const encima = recorridos ? RUTAS : NADA, zona = departamento ? nombreZona(departamento) : PAIS.nombre, { uno, varios } = NIVELES[escala], columnas = COLUMNAS[escala]
  const opciones = (c: string[]) => c.flatMap((x) => (datos?.indicadores ?? []).filter((i) => i.codigo === x)).map((i) => <option key={i.codigo} value={i.codigo}>{i.nombre}</option>)
  const cambiar = (d: string) => { setElegido(''); setTodas(false); setParametros(d ? { departamento: d } : {}, { replace: true }) }
  const valor = (v: number | undefined, d: number) => (v === undefined ? 'Sin dato' : numero(v, d))

  const csv = () => { contarDescarga('transporte_csv'); descargar(`observatorio-transporte-${uno}.csv`, aCsv(filas.map(({ t, v }) => ({ codigo: t.codigo, departamento: ruta(t.codigo)[1]!.nombre, ...(escala > 1 ? { municipio: ruta(t.codigo)[2]!.nombre } : {}), ...(escala > 2 ? { distrito: t.nombre } : {}), ...Object.fromEntries(columnas.map(([c], n) => [c, v[n] ?? ''])) })))) }
  const cuadro = (nivel: Nivel, soloPdf?: boolean) => {
    const c = COLUMNAS[nivel], ancho = nivel === 1 ? 0.22 : 0.34
    return { titulo: `Transporte por ${NIVELES[nivel].uno}`, soloPdf, nota: POR_NIVEL[nivel],
      columnas: [{ titulo: NIVELES[nivel].uno[0]!.toUpperCase() + NIVELES[nivel].uno.slice(1), ancho }, ...c.map(([, titulo]): Celda => ({ titulo, ancho: (1 - ancho) / c.length, derecha: true }))],
      grupos: [{ filas: filasDe(datos!, nivel, departamento).map(({ t, v }) => ({ celdas: [nivel === 3 ? nombreZona(t.codigo) : t.nombre, ...v.map((x, n) => valor(x, c[n]![2]))], fuerte: 0 })) }] }
  }
  /** Lo que se está viendo en el mapa, para explicarlo al descargarlo. */
  const enMapa = () => {
    const mapa = svg.current!.dataset, i = mapa.fuerza === 'nada' ? undefined : capa?.indicador, textos = i && capa ? rangos(capa.cortes, capa.maximo, i.decimales) : [], colores = coloresDe(capa, encima)
    return { i, leyenda: [...textos.map((texto, n) => ({ texto, color: colores[n + colores.length - textos.length]! })), ...(recorridos ? LEYENDAS.rutas : []), ...(verTerminales ? [{ color: '#ffffff', texto: 'Terminal de buses' }] : []), ...leyendaDe(fondoDe(mapa.fondo ?? ''))] }
  }
  const lamina = (f: Formato) => {
    const { i, leyenda } = enMapa()
    return laminaMapa(f, {
      titulo: recorridos ? 'Rutas de transporte colectivo' : (i?.nombre ?? 'Transporte y movilidad'), sub: `${zona}, por ${NIVELES[capa?.nivel ?? escala].uno}`, svg: svg.current!, leyenda,
      dato: i ? rotulo(i) : recorridos ? 'Recorridos autorizados' : 'Límites del territorio',
      notas: [...(i ? [`${i.descripcion} ${i.nota} Fuente: ${i.fuente}, ${i.institucion}.`] : []), 'Los límites son una referencia visual, no límites legales.'],
    })
  }
  const documento = (f: Formato) => {
    const { i, leyenda } = enMapa()
    return informe(f, {
      titulo: `Transporte colectivo. ${zona}`, nombre: `transporte-${departamento ? departamento.toLowerCase() : 'el-salvador'}`, sub: 'Rutas, flota y siniestros viales por departamento, municipio y distrito, con datos del Viceministerio de Transporte.', svg: svg.current!, leyenda,
      mapa: i ? `Colores de fondo: ${rotulo(i)}. Fuente: ${i.fuente}, ${i.institucion}.` : '',
      hallazgos: frases, cuadros: [cuadro(1), cuadro(2), cuadro(3, true)],
      notas: ['Fuente: capas públicas del Viceministerio de Transporte y censo de 2024. Del registro de siniestros se tomaron solo los totales por distrito, sin ningún dato de las personas.'],
    })
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-10">
        <section aria-labelledby="titulo" className="mapa-primero">
          <h1 id="titulo">Transporte y movilidad</h1>
          <p className="texto mt-3">Por dónde pasan los buses, cuántos hay y a quiénes les quedan lejos. Con datos del Viceministerio de Transporte.</p>
          {error && <div className="mt-4"><Aviso tipo="error">{error}</Aviso></div>}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><Campo etiqueta="Dato debajo de las rutas">{(p) => <select {...p} value={dato} onChange={(e) => setDato(e.target.value)}><optgroup label="Transporte">{opciones(PROPIOS)}</optgroup><optgroup label="Para comparar">{opciones(COMPARAR)}</optgroup></select>}</Campo></div>
            <div className="sm:col-span-2"><ElegirNivel nombre="escala-transporte" valor={escala} cambiar={(n) => { setElegido(''); setTodas(false); setEscala(n) }} /></div>
            <AcercarA departamento={departamento} acercar={cambiar} escala={escala} elegido={elegido} elegir={setElegido} />
          </div>
          <div className="mt-1 mb-2 flex flex-wrap gap-x-5"><Marcar texto="Recorridos de las rutas" valor={recorridos} cambiar={setRecorridos} /><Marcar texto="Terminales" valor={verTerminales} cambiar={setVerTerminales} /></div>
          <Mapa departamento={departamento} elegido={elegido} elegir={(c) => setElegido(c === elegido ? '' : c)} escala={escala} capa={capa} datos={datos} vineta={VINETA} encima={encima} terminales={verTerminales ? terminales : undefined} dibujado={(x) => { svg.current = x }} />
          <div className="mt-4"><Descarga tipo="mapa" que="el mapa que está viendo" crear={lamina} /></div>
          <div className="mt-4"><Compartir que={elegido || departamento ? `la información de ${territorio(elegido || departamento)!.nombre}` : 'esta página'} texto={`${elegido ? nombreZona(elegido) : zona}: rutas de bus y transporte, en el ${SITIO.nombre}.`} camino={enlaceLugar('/transporte', elegido, departamento)} /></div>
          {datos && <div className="mt-4"><Descarga tipo="informe" que="mapa, análisis y cuadros por territorio" crear={documento} /></div>}
        </section>
        <section aria-label="Análisis" className="mt-10 lg:mt-0">
          <Hallazgos titulo="Qué muestran los datos" frases={frases} />
          <h2 className="mt-8 border-b-2 border-tinta pb-2">Lo que no se sabe</h2>
          <p className="mt-3">{SIN_FLOTA}</p>
          <p className="mt-3">Desde 2020 la flota se redujo: en enero de 2026 había 9,092 permisos vigentes en el país (6,008 autobuses y 3,084 microbuses), según cifras del Viceministerio que <a href="https://www.elsalvador.com/?p=1277676" rel="noreferrer">publicó la prensa</a>. No se encontró ese dato por departamento.</p>
          <p className="mt-3">Los recorridos son los autorizados. No dicen cada cuánto pasa un bus, hasta qué hora, ni si la ruta dejó de salir. Un reporte de la comunidad puede contarlo: <Link to="/solicitud">escríbanos</Link>.</p>
        </section>
      </div>
      <section aria-labelledby="cuadro" className="mt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b-2 border-tinta pb-2">
          <h2 id="cuadro">Flota y rutas por {uno}. {zona}</h2>
          <button type="button" className="min-h-11 font-semibold text-anil-4 underline underline-offset-3" onClick={csv}>Descargar datos (CSV)</button>
        </div>
        <Tabla nombre={`Flota y rutas por ${uno}`}>
          <thead><tr className="border-b border-suave align-bottom text-sm text-suave"><th scope="col" className="py-2 pr-4">{uno[0]!.toUpperCase() + uno.slice(1)}</th>{columnas.map(([c, t]) => <th key={c} scope="col" className="px-3 py-2 text-right">{t}</th>)}</tr></thead>
          <tbody>{filas.slice(0, todas ? undefined : 20).map(({ t, v }) => <tr key={t.codigo} className={`border-b border-linea ${t.codigo === elegido ? 'bg-maiz/25' : ''}`}><th scope="row" className="py-2 pr-4 font-semibold">{t.nombre}{escala === 3 && !departamento && <span className="font-normal text-suave">, {ruta(t.codigo)[1]!.nombre}</span>}</th>{v.map((x, n) => <td key={columnas[n]![0]} className={`px-3 py-2 text-right tabular-nums ${x === undefined ? 'text-sm text-suave' : ''}`}>{valor(x, columnas[n]![2])}</td>)}</tr>)}</tbody>
        </Tabla>
        {!todas && filas.length > 20 && <button type="button" className="boton-normal mt-4" onClick={() => setTodas(true)}>Ver los {filas.length} {varios}</button>}
        <p className="texto mt-3 text-sm text-suave">{POR_NIVEL[escala]}{elegido && ` En el mapa está elegido ${territorio(elegido)!.nombre}.`}</p>
      </section>
    </div>
  )
}
