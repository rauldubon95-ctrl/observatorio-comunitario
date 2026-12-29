import { useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { NIVELES, numero, type DatosMapa } from '../lib/capas.ts'
import { contarDescarga } from '../lib/contar.ts'
import { aCsv, descargar } from '../lib/csv.ts'
import { fichaCuadro } from '../lib/fichas.ts'
import { AHORA, ANTES, columnas, DEPTO_COLOR, lineas, PAIS_COLOR, pesas } from '../lib/graficas.ts'
import { comparadosDe, filasPesas, informeSeries, lineasDe, vidaDe } from '../lib/informeSeries.ts'
import { avisos, cambioCensal, cambiosDe, dondeHay, equivalencia, leerSeries, nombreCorto, puntos, textoCambio, valorDe, type DatosSeries } from '../lib/series.ts'
import { enlaceLugar, hijos, lugarDelEnlace, nombreZona, ruta, territorio, TERRITORIOS } from '../lib/territorio.ts'
import type { Nivel } from '../lib/tipos.ts'
import { Compartir } from './Compartir.tsx'
import { Grafica, Llave } from './Grafica.tsx'
import { Aviso, Campo, Descarga, Opciones, Tabla } from './ui.tsx'
import { PAIS, SITIO } from '../sitio.ts'

const TAM = 13
const conDepartamento = (t: string) => { const x = territorio(t)!; return x.nivel === 3 ? `${x.nombre} (${ruta(t)[1]!.nombre})` : x.nombre }
const porNombre = (a: { nombre: string }, b: { nombre: string }) => a.nombre.localeCompare(b.nombre, 'es')
const Plegado = ({ titulo, children }: { titulo: string; children: ReactNode }) => <details className="mt-4 border-t border-linea pt-2"><summary className="min-h-11 cursor-pointer content-center font-semibold text-anil-4 underline underline-offset-3">{titulo}</summary>{children}</details>
const Figura = ({ titulo, nota, children }: { titulo: string; nota?: ReactNode; children: ReactNode }) => <figure className="min-w-0"><h4 className="font-bold">{titulo}</h4>{children}{nota && <figcaption className="mt-1 text-sm text-suave">{nota}</figcaption>}</figure>

/** Cómo ha cambiado un lugar: los dos censos y lo que se mide cada año. */
export function Series({ series: d, capas }: { series: DatosSeries; capas: DatosMapa }) {
  const [parametros, setParametros] = useSearchParams(), { elegido, departamento } = lugarDelEnlace(parametros), [otro, setOtro] = useState('')
  const t = elegido || departamento || PAIS.codigo, x = territorio(t)!, nivel = x.nivel, camino = ruta(t), [, dep, muni] = camino
  const ir = (codigo: string) => { if (territorio(codigo)?.nivel !== territorio(otro)?.nivel) setOtro(''); setParametros(codigo === PAIS.codigo ? {} : { lugar: codigo }, { replace: true, preventScrollReset: true }) }
  const segundo = otro === t ? '' : otro, otros = comparadosDe(t, segundo), c = (codigo: string, z = t) => cambioCensal(d, codigo, z), z = dondeHay(d.serie('pobreza'), t)
  const frases = useMemo(() => leerSeries(d, t), [d, t]), filas = useMemo(() => filasPesas(d, t), [d, t])
  const censales = d.series.filter((s) => s.censal), temas = [...new Set(censales.map((s) => s.tema))], larga = puntos(d, 'poblacion', t)
  const vida = vidaDe(d, t), arboles = d.serie('perdida_arboles'), viales = d.serie('fallecidos_viales'), leerDos = (anios: number[], l: typeof vida, unidad = '', decimales = 0) => (i: number) => <><strong>{anios[i]}</strong>. {l.map((s) => `${s.nombre}: ${s.valores[i] === null || s.valores[i] === undefined ? 'sin dato' : `${unidad === '$' ? '$' : ''}${numero(s.valores[i], decimales)}${unidad === '%' ? '%' : ''}`}`).join('; ')}.</>
  const camino2 = `${enlaceLugar('/analisis', nivel ? t : '', '')}#series`

  return (
    <section aria-labelledby="series">
      <h2 id="series" className="scroll-mt-4">Series de tiempo: cómo ha cambiado cada lugar</h2>
      <p className="texto mt-3">Compare los censos de 2007 y 2024 y siga, año por año, nacimientos, defunciones, árboles perdidos, pobreza e ingresos. Elija un departamento, un municipio o un distrito.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Campo etiqueta="Departamento">{(p) => <select {...p} value={dep?.codigo ?? ''} onChange={(e) => ir(e.target.value || PAIS.codigo)}><option value="">Todo {PAIS.nombre}</option>{hijos(PAIS.codigo).map((h) => <option key={h.codigo} value={h.codigo}>{h.nombre}</option>)}</select>}</Campo>
        <Campo etiqueta="Municipio">{(p) => <select {...p} value={muni?.codigo ?? ''} disabled={!dep} onChange={(e) => ir(e.target.value || dep!.codigo)}><option value="">{dep ? 'Todo el departamento' : 'Elija un departamento'}</option>{dep && hijos(dep.codigo).map((h) => <option key={h.codigo} value={h.codigo}>{h.nombre}</option>)}</select>}</Campo>
        <Campo etiqueta="Distrito">{(p) => <select {...p} value={nivel === 3 ? t : ''} disabled={!dep} onChange={(e) => ir(e.target.value || (muni ?? dep)!.codigo)}><option value="">{muni ? 'Todo el municipio' : dep ? 'Elija uno' : 'Elija un departamento'}</option>{dep && TERRITORIOS.filter((h) => h.nivel === 3 && h.codigo.startsWith(`${(muni ?? dep).codigo}-`)).sort(porNombre).map((h) => <option key={h.codigo} value={h.codigo}>{h.nombre}</option>)}</select>}</Campo>
        <Campo etiqueta="Comparar también con">{(p) => <select {...p} value={segundo} disabled={!nivel} onChange={(e) => setOtro(e.target.value)}><option value="">{nivel ? 'Ningún otro lugar' : 'Elija un departamento'}</option>{nivel > 0 && TERRITORIOS.filter((h) => h.nivel === nivel && h.codigo !== t).map((h) => ({ codigo: h.codigo, nombre: conDepartamento(h.codigo) })).sort(porNombre).map((h) => <option key={h.codigo} value={h.codigo}>{h.nombre}</option>)}</select>}</Campo>
      </div>

      <h3 className="mt-8 text-2xl">{nombreZona(t)}</h3>
      <p className="texto mt-2">{equivalencia(t)}</p>
      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
        {(['poblacion', 'hogares', 'personas_hogar', 'mayores'] as const).map((k) => { const s = d.serie(k), v = c(k); return v && <div key={k}><dt className="text-sm text-suave">{s.nombre}</dt><dd><span className="block text-3xl font-bold tracking-tight">{valorDe(v.hasta.valor, s)}</span><span className="text-sm text-suave">{valorDe(v.desde.valor, s)} en {v.desde.anio}. Cambio: {textoCambio(v, s)}</span></dd></div> })}
      </dl>
      <div className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
        <div className="max-w-md"><Descarga tipo="informe" que={`el informe de ${nivel ? x.nombre : 'todo el país'}`} crear={(f) => informeSeries(f, d, capas, t, segundo)} ayuda="El PDF trae todas las series, las gráficas, los valores de cada año y cómo se comparó. La imagen es un resumen." /></div>
        <Compartir que="estas series" texto={`Cómo ha cambiado ${nivel ? nombreZona(t) : PAIS.nombre} entre los censos de 2007 y 2024, en el ${SITIO.nombre}.`} camino={camino2} />
      </div>

      <h3 className="mt-10">Qué cambió</h3>
      <ul className="texto mt-3 list-disc space-y-2.5 pl-5">{frases.map((f) => <li key={f}>{f}</li>)}</ul>
      <p className="mt-3 text-sm text-suave">Estas frases salen de reglas fijas aplicadas a los datos: dicen qué cambió, no por qué.</p>

      <h3 className="mt-10">Los dos censos, de un vistazo</h3>
      <Llave partes={[{ color: DEPTO_COLOR, texto: '2007', forma: 'hueco' }, { color: AHORA, texto: '2024' }, ...(nivel ? [{ color: PAIS_COLOR, texto: 'El país en 2024', forma: 'triangulo' as const }] : [])]} />
      <Grafica describe={`Valores de 2007 y 2024 de ${filas.length} datos en ${nombreZona(t)}. Los mismos números están en la tabla de abajo.`} dibujar={(ancho) => pesas(filas, { ancho, tam: TAM })} />
      <p className="text-sm text-suave">De cada 100 personas, hogares o viviendas, según el dato.</p>
      <Plegado titulo="Ver todos los números en una tabla">
        <Tabla nombre={`Censos de 2007 y 2024. ${nombreZona(t)}`}>
          <thead><tr><th>Dato</th><th>2007</th><th>2024</th><th>Cambio aquí</th>{otros.map((o) => <th key={o}>Cambio en {nombreCorto(o)}</th>)}</tr></thead>
          {temas.map((tema) => <tbody key={tema}><tr><th scope="rowgroup" colSpan={4 + otros.length} className="pt-5 text-anil-4">{tema}</th></tr>
            {censales.filter((s) => s.tema === tema).map((s) => { const v = c(s.codigo); return v && <tr key={s.codigo}><th scope="row" className="font-normal">{s.nombre}{!s.comparable && ' *'}{s.forma !== 'conteo' && <span className="block text-sm text-suave">{s.unidad}</span>}</th><td>{valorDe(v.desde.valor, s)}</td><td>{valorDe(v.hasta.valor, s)}</td><td className="font-semibold">{textoCambio(v, s)}</td>{otros.map((o) => <td key={o}>{textoCambio(c(s.codigo, o), s)}</td>)}</tr> })}</tbody>)}
        </Tabla>
        <p className="mt-2 text-sm text-suave">En los porcentajes, el cambio va en puntos: de 10% a 15% son 5 puntos. * La pregunta cambió entre los dos censos: lea la nota en «Cómo se comparó».</p>
      </Plegado>

      <h3 className="mt-10">Año por año</h3>
      <p className="mt-2 text-suave">Toque o señale un año en cualquier gráfica para leer su valor.</p>
      <div className="mt-4 grid gap-x-10 gap-y-8 lg:grid-cols-2">
        {larga.length > 2 && <Figura titulo="Población desde 1930" nota="Un punto por censo.">
          <Grafica describe={`Población de ${larga[0]!.anio} a ${larga.at(-1)!.anio}: de ${numero(larga[0]!.valor)} a ${numero(larga.at(-1)!.valor)}.`} dibujar={(ancho) => lineas(larga.map((p) => p.anio), [{ nombre: x.nombre, color: '#3a4dac', grosor: 3, valores: larga.map((p) => p.valor), rotular: true }], { ancho, alto: 230, tam: TAM })} leer={(i) => <><strong>{larga[i]!.anio}</strong>. {numero(larga[i]!.valor)} personas.</>} />
        </Figura>}
        <Figura titulo="Nacimientos y defunciones" nota="Según dónde vivían la madre y la persona fallecida. El último año publicado por municipio que se encontró es 2016.">
          <Llave partes={vida.map((v) => ({ color: v.color, texto: v.nombre }))} />
          <Grafica describe={`Nacimientos y defunciones de cada año en ${nombreZona(t)}.`} dibujar={(ancho) => lineas(d.serie('nacimientos').periodos, vida, { ancho, alto: 230, tam: TAM })} leer={leerDos(d.serie('nacimientos').periodos, vida)} />
        </Figura>
        <Figura titulo="Hectáreas que perdieron sus árboles" nota={arboles.nota}>
          <Llave partes={[{ color: '#8cc487', texto: 'Cada año' }, { color: AHORA, texto: 'Promedio de tres años' }]} />
          <Grafica describe={`Hectáreas que perdieron sus árboles cada año en ${nombreZona(t)}.`} dibujar={(ancho) => columnas(arboles.periodos, d.de('perdida_arboles', t), { ancho, alto: 230, tam: TAM }, { color: '#8cc487', promedio: true })} leer={leerDos(arboles.periodos, [{ nombre: 'Hectáreas', color: '', valores: d.de('perdida_arboles', t) }], '', 1)} />
        </Figura>
        <Figura titulo="Personas fallecidas en siniestros viales" nota={viales.descripcion}>
          <Grafica describe={`Personas fallecidas en siniestros viales cada año en ${nombreZona(t)}.`} dibujar={(ancho) => columnas(viales.periodos, d.de('fallecidos_viales', t), { ancho, alto: 230, tam: TAM }, { color: ANTES })} />
        </Figura>
      </div>

      <h3 className="mt-10">Pobreza, ingreso y empleo{nivel > 0 && ` en ${nombreCorto(z)}`}</h3>
      {nivel > 1 && <p className="texto mt-2">La encuesta de hogares solo publica resultados por departamento. Este dato no existe por municipio ni por distrito.</p>}
      <div className="mt-4 grid gap-x-10 gap-y-8 lg:grid-cols-2">
        {['pobreza', 'ingreso_real', 'desempleo', 'remesas_encuesta'].map((k) => { const s = d.serie(k), v = lineasDe(d, k, t, segundo), u = s.forma === 'monto' ? '$' : '%'; return (
          <Figura key={k} titulo={`${s.nombre}, ${s.unidad}`}>
            <Llave partes={v.lineas.map((l) => ({ color: l.color, texto: l.nombre }))} />
            <Grafica describe={`${s.nombre}, ${v.anios[0]} a ${v.anios.at(-1)}, en ${v.lugares.map(nombreCorto).join(' y ')}.`} dibujar={(ancho) => lineas(v.anios, v.lineas, { ancho, alto: 220, tam: TAM }, { unidad: s.forma === 'monto' ? '' : '%', decimales: s.decimales })} leer={leerDos(v.anios, v.lineas, u, s.decimales)} />
          </Figura>) })}
      </div>
      <p className="mt-3 text-sm text-suave">Donde la línea se corta no hay dato: en 2020 y 2024 solo se publicó el total del país. Es una encuesta y tiene margen de error: una diferencia de pocos puntos entre dos años seguidos no demuestra un cambio.</p>

      <DondeCambio d={d} zona={dep?.codigo ?? ''} aqui={t} />

      <h3 className="mt-10">Llevar las series a Excel, R o Python</h3>
      <p className="texto mt-2">Un solo archivo con todas las series de todos los lugares: una fila por lugar, dato y año, con el código del territorio.</p>
      <button type="button" className="boton-normal mt-3" onClick={() => { descargar('observatorio-series.csv', aCsv(largas(d))); contarDescarga('datos_csv') }}>Descargar las series (CSV)</button>

      <Plegado titulo="Cómo se comparó, qué no se puede comparar y de dónde salen los datos">
        <div className="texto mt-2 space-y-3">
          <p>Cada municipio de 2007 es hoy un distrito, por la ley de reestructuración municipal aprobada en junio de 2023 y vigente desde el 1 de mayo de 2024. Para saber cuánto había en 2007 en los municipios de hoy se sumaron los conteos de sus distritos y con esa suma se calculó el porcentaje: nunca se promediaron porcentajes. Lo que falta aparece como «sin dato».</p>
          <p>En {d.dudosos.length} distritos la población cambió mucho y los nacimientos y las defunciones registrados no siguen ese cambio: {d.dudosos.map((q) => territorio(q)!.nombre).join(', ')}. Puede ser que los dos censos no hayan contado igual a las comunidades que están cerca del límite. Ahí conviene mirar los porcentajes o el municipio completo.</p>
          <h4 className="font-bold">Notas de cada dato</h4>
          <ul className="list-disc space-y-1.5 pl-5">{d.series.filter((s) => s.nota).map((s) => <li key={s.codigo}><strong>{s.nombre}{!s.comparable && ' *'}.</strong> {s.nota}</li>)}<li><strong>Agua, saneamiento, electricidad, leña y alquiler.</strong> {avisos(d.series.find((s) => s.base)!).at(-1)}</li></ul>
          <h4 className="font-bold">Lo que no se puede comparar</h4>
          <ul className="list-disc space-y-1.5 pl-5">{d.no_comparables.map((n) => <li key={n.dato}><strong>{n.dato}.</strong> {n.razon}</li>)}</ul>
          <h4 className="font-bold">Fuentes</h4>
          <ul className="list-disc space-y-1.5 pl-5">{Object.values(d.fuentes).map((f) => <li key={f.enlace}><a href={f.enlace} rel="noreferrer">{f.nombre}</a>, {f.institucion}.</li>)}</ul>
        </div>
      </Plegado>
    </section>
  )
}

/** Todas las series, una fila por lugar, dato y año. */
const largas = (d: DatosSeries) => TERRITORIOS.flatMap((x) => { const [, dep, muni, dis] = ruta(x.codigo); return d.series.flatMap((s) => puntos(d, s.codigo, x.codigo).map((p) => ({ codigo: x.codigo, nivel: x.nivel ? NIVELES[x.nivel as Nivel].uno : 'país', departamento: dep?.nombre ?? '', municipio: muni?.nombre ?? '', distrito: dis?.nombre ?? '', serie: s.codigo, dato: s.nombre, unidad: s.unidad, periodo: p.anio, valor: p.valor }))) })

/** Los territorios de un nivel, ordenados por cuánto cambiaron entre los dos censos. */
function DondeCambio({ d, zona, aqui }: { d: DatosSeries; zona: string; aqui: string }) {
  const [codigo, setCodigo] = useState('agua_chorro'), [nivel, setNivel] = useState<Nivel>(3), [solo, setSolo] = useState(true), [todos, setTodos] = useState(false)
  const s = d.serie(codigo), dentro = solo && nivel > 1 ? zona : '', { filas, frase } = useMemo(() => cambiosDe(d, codigo, nivel, dentro), [d, codigo, nivel, dentro]), corta = !todos && filas.length > 12
  const nombre = (c: string) => (dentro ? territorio(c)!.nombre : conDepartamento(c))
  const vistas = corta ? [...filas.slice(0, 6), ...filas.slice(-6)] : filas, titulo = `${s.nombre}: cambio de 2007 a 2024, por ${NIVELES[nivel].uno}${dentro ? `. ${nombreZona(dentro)}` : ''}`
  return (
    <>
      <h3 className="mt-10">Dónde cambió más</h3>
      <div className="mt-4 space-y-4">
        <Opciones nombre="serie-nivel" leyenda="Ver por" valores={{ 3: 'Distrito', 2: 'Municipio', 1: 'Departamento' }} valor={String(nivel)} cambiar={(v) => setNivel(Number(v) as Nivel)} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Dato de los dos censos">{(p) => <select {...p} value={codigo} onChange={(e) => setCodigo(e.target.value)}>{[...new Set(d.series.filter((q) => q.censal).map((q) => q.tema))].map((tema) => <optgroup key={tema} label={tema}>{d.series.filter((q) => q.censal && q.tema === tema).map((q) => <option key={q.codigo} value={q.codigo}>{q.nombre}</option>)}</optgroup>)}</select>}</Campo>
          {zona && nivel > 1 && <Campo etiqueta="Dentro de">{(p) => <select {...p} value={solo ? 'zona' : ''} onChange={(e) => setSolo(e.target.value === 'zona')}><option value="zona">{territorio(zona)!.nombre}</option><option value="">Todo {PAIS.nombre}</option></select>}</Campo>}
        </div>
      </div>
      {frase && <p className="texto mt-4" aria-live="polite">{frase}</p>}
      {!s.comparable && <div className="mt-3"><Aviso tipo="cuidado">{s.nota}</Aviso></div>}
      <Tabla nombre={titulo}>
        <thead><tr><th>Puesto</th><th>{NIVELES[nivel].uno[0]!.toUpperCase() + NIVELES[nivel].uno.slice(1)}</th><th>2007</th><th>2024</th><th>Cambio</th></tr></thead>
        <tbody>{vistas.map((f, i) => { const puesto = corta && i > 5 ? filas.length - 11 + i : i + 1; return (
          <tr key={f.codigo} className={`${f.codigo === aqui ? 'bg-anil-0' : ''} ${corta && i === 6 ? 'border-t-4 border-t-anil-1' : ''}`}><td className="w-16">{puesto}</td><th scope="row" className="font-normal">{nombre(f.codigo)}{['poblacion', 'hogares', 'viviendas'].includes(codigo) && d.dudosos.includes(f.codigo) && ' **'}</th><td>{valorDe(f.c.desde.valor, s)}</td><td>{valorDe(f.c.hasta.valor, s)}</td><td className="font-semibold">{textoCambio(f.c, s)}</td></tr>) })}</tbody>
      </Tabla>
      {filas.length > 12 && <button type="button" className="mt-2 min-h-11 font-semibold text-anil-4 underline underline-offset-3" onClick={() => setTodos(!todos)}>{todos ? 'Ver solo los seis de cada extremo' : `Ver los ${filas.length} ${NIVELES[nivel].varios}`}</button>}
      <p className="mt-2 text-sm text-suave">{corta && 'Los seis que más subieron y los seis que menos subieron o más bajaron. '}{s.descripcion}{['poblacion', 'hogares', 'viviendas'].includes(codigo) && vistas.some((f) => d.dudosos.includes(f.codigo)) && ' ** Los nacimientos y las defunciones registrados no siguen ese cambio: puede que los dos censos no hayan contado igual a las comunidades que están cerca del límite.'}</p>
      <div className="mt-4"><Descarga tipo="cuadro" que="este cuadro de cambios" crear={(f) => fichaCuadro(f, titulo, frase, [{ titulo: 'Puesto', ancho: 0.1 }, { titulo: 'Lugar', ancho: 0.42 }, { titulo: '2007', ancho: 0.16, derecha: true }, { titulo: '2024', ancho: 0.16, derecha: true }, { titulo: 'Cambio', ancho: 0.16, derecha: true }], filas.map((r, i) => ({ celdas: [String(i + 1), nombre(r.codigo), valorDe(r.c.desde.valor, s), valorDe(r.c.hasta.valor, s), textoCambio(r.c, s)], fuerte: 4 })), [s.descripcion, ...avisos(s), 'Fuentes: censos de 2007 y 2024. Cada municipio de 2007 es hoy un distrito.'])} /></div>
    </>
  )
}
