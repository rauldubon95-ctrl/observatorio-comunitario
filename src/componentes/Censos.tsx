import { useMemo, useState } from 'react'
import { ANCHO, plano, useArchivo, type Topo } from '../lib/dibujo.ts'
import { movimientos, pares, piramide } from '../lib/graficas.ts'
import { comparadosDe, EDADES, graficasDe, informeCategoria, llavePares, rotulo } from '../lib/informeSeries.ts'
import { cambioCensal, categorias, cuadroCensos, edadesDe, JUICIOS, leerCategoria, nombreCorto, textoCambio, valorDe, type ArchivoEdades, type DatosSeries, type FilaCambio, type Juicio, type Serie } from '../lib/series.ts'
import { nombreZona, ruta, territorio } from '../lib/territorio.ts'
import type { Nivel } from '../lib/tipos.ts'
import { Grafica, Llave } from './Grafica.tsx'
import { Descarga, Opciones, Tabla } from './ui.tsx'
import { PAIS } from '../sitio.ts'

const TAM = 13, TODAS = 'todas'
const COLOR: Record<Juicio, string> = { mejora: 'text-izote', empeora: 'text-alerta', igual: 'text-suave', '': '' }

/** Los dos censos lado a lado: se elige una categoría y salen su cuadro, sus gráficas y sus notas al pie. */
export function Censos({ d, t, otro, tema, cambiar }: { d: DatosSeries; t: string; otro: string; tema: string; cambiar: (tema: string) => void }) {
  const temas = categorias(d), edades = useArchivo<ArchivoEdades>(EDADES)
  return (
    <>
      <h3 className="mt-10 text-2xl">2007 y 2024, lado a lado</h3>
      <div className="mt-3"><Opciones nombre="serie-categoria" leyenda="¿Qué quiere comparar?" valores={{ ...Object.fromEntries(temas.map((x) => [x, x])), [TODAS]: 'Todo' }} valor={tema} cambiar={cambiar} /></div>
      {(tema === TODAS ? temas : [tema]).map((x) => <Categoria key={x} d={d} tema={x} t={t} otro={otro} edades={edades} />)}
      <p className="mt-6 text-sm text-suave">En los porcentajes, el cambio va en puntos: de 10% a 15% son 5 puntos. «Mejoró» o «Empeoró» solo se escribe donde hay acuerdo sobre qué es mejor, como tener agua o saber leer. En lo demás, el cambio se muestra sin calificarlo.</p>
    </>
  )
}

function Categoria({ d, tema, t, otro, edades }: { d: DatosSeries; tema: string; t: string; otro: string; edades?: ArchivoEdades }) {
  const { filas, notas, general } = useMemo(() => cuadroCensos(d, tema, t), [d, tema, t]), g = useMemo(() => graficasDe(d, tema, t, otro), [d, tema, t, otro]), otros = comparadosDe(t, otro)
  const conEdades = tema === d.serie('ninez').tema && edades, lugar = nombreZona(t)
  return (
    <section aria-label={`${tema}, 2007 y 2024`} className="mt-6">
      <h4 className="border-b-2 border-tinta pb-1.5 text-xl font-bold">{tema}</h4>
      <ul className="texto mt-3 space-y-1">{leerCategoria(d, tema, t).map((f) => <li key={f}>{f}</li>)}</ul>
      <Tabla nombre={`${tema}, 2007 y 2024. ${lugar}`}>
        <thead><tr className="text-sm"><th className="align-bottom">Dato</th><th className="text-right align-bottom text-base">2007</th><th className="text-right align-bottom text-base">2024</th><th className="text-right align-bottom text-base">Cambio</th>{otros.map((o) => <th key={o} className="max-w-36 text-right align-bottom font-normal text-suave">Cambio en {o === otro ? rotulo(o) : o === PAIS.codigo ? 'el país' : 'el departamento'}</th>)}</tr></thead>
        <tbody>{filas.map(({ s, c, juicio, notas: n }) => (
          <tr key={s.codigo}>
            <th scope="row" className="min-w-28 font-normal sm:min-w-36">{s.nombre}{n.length > 0 && <sup className="ml-0.5 font-semibold text-anil-4"><span className="sr-only">Nota </span>{n.join(', ')}</sup>}{s.forma !== 'conteo' && s.unidad !== 'por cada 100 hogares' && <span className="block text-sm text-suave">{s.unidad}</span>}</th>
            <td className="text-right whitespace-nowrap tabular-nums text-suave">{valorDe(c.desde.valor, s)}</td>
            <td className="text-right font-bold whitespace-nowrap tabular-nums">{valorDe(c.hasta.valor, s)}</td>
            <td className="text-right whitespace-nowrap tabular-nums"><Cambio c={textoCambio(c, s)} s={s} sube={c.dif > 0} juicio={juicio} /></td>
            {otros.map((o) => <td key={o} className="text-right whitespace-nowrap tabular-nums text-suave">{textoCambio(cambioCensal(d, s.codigo, o), s)}</td>)}
          </tr>))}</tbody>
      </Tabla>
      {g.pares.length > 0 && (
        <div className="mt-6 grid gap-x-12 gap-y-8 lg:grid-cols-2">
          <figure className="min-w-0"><figcaption className="font-bold">Cómo estaba y cómo está, de cada 100</figcaption>
            <Llave partes={llavePares(t).map((p) => ({ ...p, forma: 'barra' as const }))} />
            <Grafica describe={`${tema}: valores de 2007 y 2024 en ${lugar}. Los mismos números están en el cuadro.`} dibujar={(ancho) => pares(g.pares, { ancho, tam: TAM })} /></figure>
          <figure className="min-w-0"><figcaption className="font-bold">Cuánto cambió{g.lugares.length > 1 ? ' aquí y en otros lugares' : ''}, en puntos</figcaption>
            {g.lugares.length > 1 && <Llave partes={g.lugares.map((z, i) => ({ color: g.colores[i]!, texto: z === t ? 'Aquí' : z === PAIS.codigo ? 'El país' : rotulo(z), forma: 'barra' as const }))} />}
            <Grafica describe={`${tema}: cambio de 2007 a 2024 en ${g.lugares.map(nombreCorto).join(', ')}. Los mismos números están en el cuadro.`} dibujar={(ancho) => movimientos(g.movimientos, g.colores, { ancho, tam: TAM })} /></figure>
        </div>
      )}
      {conEdades && (
        <figure className="mt-8 max-w-3xl"><figcaption className="font-bold">Edades de la población, de cada 100 habitantes</figcaption>
          <Llave partes={llavePares(PAIS.codigo).map((p) => ({ ...p, forma: 'barra' as const }))} />
          <Grafica describe={`Hombres y mujeres por grupo de edad en ${lugar}, en 2007 y en 2024.`} dibujar={(ancho) => piramide(edades.grupos, edadesDe(edades, t, 2007), edadesDe(edades, t, 2024), { ancho, alto: 400, tam: TAM })} /></figure>
      )}
      {(notas.length > 0 || general) && <div className="texto mt-5 space-y-1.5 border-t border-linea pt-3 text-sm text-suave" role="note" aria-label={`Notas de ${tema}`}>{notas.map((n, i) => <p key={n} className="flex gap-2"><span className="font-semibold text-anil-4">{i + 1}</span><span>{n}</span></p>)}{general && <p>{general}</p>}</div>}
      <div className="mt-4"><Descarga tipo="cuadro" que={`«${tema}»`} crear={(f) => informeCategoria(f, d, tema, t, otro, edades)} /></div>
    </section>
  )
}
/** El cambio con su flecha y, donde se puede, qué significa. El color nunca va solo. En el teléfono, la unidad baja al renglón siguiente. */
function Cambio({ c, s, sube, juicio }: { c: string; s: Serie; sube: boolean; juicio: Juicio }) {
  if (s.solo_niveles) return <span className="text-sm whitespace-normal text-suave">{c}</span>
  const [numero, unidad] = c.split(' ')
  return <><span className="font-semibold">{!/^0/.test(c) && <span aria-hidden className="mr-1 text-xs text-suave">{sube ? '▲' : '▼'}</span>}{numero}{unidad && <span className="block text-sm font-normal sm:inline sm:text-base sm:font-semibold"> {unidad}</span>}</span>{juicio && <span className={`block text-sm font-semibold ${COLOR[juicio]}`}>{JUICIOS[juicio]}</span>}</>
}

const TONOS = ['#e6eafa', '#b9c4ef', '#8494dc', '#4a5dbb', '#1b2559']
/** El mismo dato en dos mapas, con los mismos colores para los dos años: lo que se ve más oscuro en 2024 de verdad subió. */
export function DosMapas({ s, filas, nivel, zona, aqui, elegir }: { s: Serie; filas: FilaCambio[]; nivel: Nivel; zona: string; aqui: string; elegir: (codigo: string) => void }) {
  const topo = useArchivo<Topo>('/geo/territorio.json'), departamento = zona ? ruta(zona)[1]!.codigo : '', [sobre, setSobre] = useState('')
  // Un departamento puede ser alto y angosto: su cuadro es más cuadrado que el del país.
  const [ancho, alto] = departamento ? [600, 470] : [ANCHO, 460]
  const mapa = useMemo(() => { if (!topo) return undefined; const p = plano(topo, departamento, 10, ancho, alto); return { zonas: p.zonas(nivel), borde: p.linea(1), aqui: territorio(aqui)!.nivel ? p.silueta(aqui)?.d : undefined } }, [topo, departamento, nivel, aqui, ancho, alto])
  const cortes = useMemo(() => { const v = filas.flatMap((f) => [f.c.desde.valor, f.c.hasta.valor]).sort((a, b) => a - b); return [0.2, 0.4, 0.6, 0.8].map((q) => v[Math.floor(q * (v.length - 1))]!) }, [filas])
  if (!mapa || filas.length < 3) return null
  const por = new Map(filas.map((f) => [f.codigo, f.c])), tono = (v: number | undefined) => (v === undefined ? '#eceef4' : TONOS[cortes.filter((x) => v > x).length]!), ver = por.get(sobre)
  const tramos = TONOS.map((color, i) => ({ color, texto: i === 0 ? `Hasta ${valorDe(cortes[0]!, s)}` : i === 4 ? `Más de ${valorDe(cortes[3]!, s)}` : `${valorDe(cortes[i - 1]!, s)} a ${valorDe(cortes[i]!, s)}`, forma: 'barra' as const }))
  return (
    <div className="mt-5">
      <Llave partes={tramos} />
      <div className="mt-2 grid gap-6 md:grid-cols-2">{([['desde', '2007'], ['hasta', '2024']] as const).map(([k, anio]) => (
        <figure key={anio} className="min-w-0"><figcaption className="font-bold">{anio}</figcaption>
          <svg viewBox={`0 0 ${ancho} ${alto}`} className="block w-full" role="img" aria-label={`${s.nombre} en ${anio}. Los valores están en el cuadro de abajo.`} onPointerLeave={() => setSobre('')}>
            {mapa.zonas.map((z) => <path key={z.codigo} d={z.d} fill={tono(por.get(z.codigo)?.[k].valor)} stroke={sobre === z.codigo ? '#f4b73f' : '#fff'} strokeWidth={sobre === z.codigo ? 4 : 1} className="cursor-pointer" onPointerEnter={() => setSobre(z.codigo)} onClick={() => elegir(z.codigo)} />)}
            <path d={mapa.borde} fill="none" stroke="#505a86" strokeWidth="1.4" pointerEvents="none" />
            {mapa.aqui && <path d={mapa.aqui} fill="none" stroke="#c97a00" strokeWidth="4" pointerEvents="none" />}
          </svg>
        </figure>))}</div>
      <p className="mt-1 min-h-12 text-sm sm:min-h-6" aria-live="polite">{ver ? <><strong>{territorio(sobre)!.nombre}</strong>: {valorDe(ver.desde.valor, s)} en 2007 y {valorDe(ver.hasta.valor, s)} en 2024 ({textoCambio(ver, s)}).</> : <span className="text-suave">Los dos mapas usan los mismos colores. Señale un lugar para leer sus valores; tóquelo para ver todos sus datos.{mapa.aqui && ' El borde naranja es el lugar que eligió.'}</span>}</p>
    </div>
  )
}
