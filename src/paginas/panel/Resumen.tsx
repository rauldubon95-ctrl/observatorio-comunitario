import { useState } from 'react'
import { Aviso, fechaCorta, Opciones, useCarga } from '../../componentes/ui.tsx'
import { numero } from '../../lib/capas.ts'
import { llamar, type Cliente } from '../../lib/clientes.ts'
import { aCsv, descargar } from '../../lib/csv.ts'
import { PAIS, SITIO } from '../../sitio.ts'

type Medida = 'visitas' | 'paginas' | 'descargas' | 'ia'
type Dia = { dia: string } & Record<Medida, number>
type Total = { tipo: string; detalle: string; actual: number; anterior: number }
type Datos = {
  desde: string; hasta: string; inicio: string | null; dias: Dia[]; totales: Total[]
  estado: { organizaciones: number; levantamientos: number; por_revisar: number; publicados: number; noticias: number; hechos: number; solicitudes: number; vence: string | null; bytes: number }
}
const MEDIDAS: Record<Medida, { nombre: string; tipo: string; ayuda: string }> = {
  visitas: { nombre: 'Visitas', tipo: 'visita', ayuda: 'Veces que alguien abrió el sitio' },
  paginas: { nombre: 'Páginas vistas', tipo: 'pagina', ayuda: 'Pantallas abiertas en esas visitas' },
  descargas: { nombre: 'Descargas', tipo: 'descarga', ayuda: 'Fichas, mapas, cuadros y datos' },
  ia: { nombre: 'Lecturas de IA', tipo: 'ia', ayuda: 'Páginas que leyó un programa de IA' },
}
const NOMBRES: Record<string, Record<string, string>> = {
  pagina: { mapa: 'Mapa', publicacion: 'Detalle de un caso', analisis: 'Análisis', ambiente: 'Ambiente', transporte: 'Transporte', historia: 'Historia', acerca: 'Acerca', privacidad: 'Aviso de privacidad', solicitud: 'Solicitudes', colaborar: 'Cómo colaborar' },
  origen: { directo: 'Directo o sin dato', google: 'Google', buscador: 'Otro buscador', facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', whatsapp: 'WhatsApp', x: 'X', ia: 'Una IA', rauldubon: SITIO.sitioPropio, otro: 'Otro sitio' },
  visita: { sv: PAIS.nombre, centroamerica: `Resto de ${PAIS.region}`, otro: 'Otros países' },
  ia: { chatgpt: 'ChatGPT', claude: 'Claude', gemini: 'Gemini', perplexity: 'Perplexity', copilot: 'Copilot', meta: 'Meta', mistral: 'Mistral', apple: 'Apple', amazon: 'Amazon', commoncrawl: 'Common Crawl', otra: 'Otra' },
  buscador: { google: 'Google', bing: 'Bing', duckduckgo: 'DuckDuckGo', yandex: 'Yandex', otro: 'Otro' },
}
const COSAS: Record<string, string> = { ficha: 'Ficha de un lugar', mapa: 'Mapa', cuadro: 'Cuadro', hecho: 'Ficha histórica', informe: 'Mapa con análisis', ambiente: 'Lista de casos ambientales', estudios: 'Bibliografía', transporte: 'Cuadro de transporte', casos: 'Lista de casos', historia: 'Lista de hechos', datos: 'Datos por territorio' }
const nombre = (t: Total) => (t.tipo === 'descarga' ? `${COSAS[t.detalle.split('_')[0]!]}, ${t.detalle.split('_')[1]!.toUpperCase()}` : (NOMBRES[t.tipo]?.[t.detalle] ?? t.detalle))
const PERIODOS = { 7: '7 días', 30: '30 días', 90: '90 días', 365: 'Un año' }

/** En periodos largos, una barra por semana. */
function barras(dias: Dia[], m: Medida) {
  const paso = dias.length > 100 ? 7 : 1, grupos: { desde: string; hasta: string; n: number }[] = []
  for (let i = dias.length; i > 0; i -= paso) { const g = dias.slice(Math.max(0, i - paso), i); grupos.unshift({ desde: g[0]!.dia, hasta: g.at(-1)!.dia, n: g.reduce((s, d) => s + d[m], 0) }) }
  return grupos
}
function Grafica({ dias, medida }: { dias: Dia[]; medida: Medida }) {
  const [sobre, setSobre] = useState<number>(), g = barras(dias, medida), techo = Math.max(1, ...g.map((x) => x.n)), ancho = 720 / g.length, ver = sobre === undefined ? undefined : g[sobre]
  const fecha = (x: { desde: string; hasta: string }) => (x.desde === x.hasta ? fechaCorta(x.desde) : `${fechaCorta(x.desde)} al ${fechaCorta(x.hasta)}`)
  return (
    <figure className="mt-6">
      <figcaption className="font-semibold">{MEDIDAS[medida].nombre} por {g.length === dias.length ? 'día' : 'semana'}</figcaption>
      <p className="min-h-6 text-sm text-suave">{ver ? <><strong className="text-tinta">{numero(ver.n)}</strong>, {fecha(ver)}</> : 'Señale una barra para ver su valor.'}</p>
      <svg viewBox="0 0 760 190" className="mt-1 w-full" role="img" aria-label={`${MEDIDAS[medida].nombre}, de ${fechaCorta(dias[0]!.dia)} a ${fechaCorta(dias.at(-1)!.dia)}. Máximo: ${numero(techo)}.`} onPointerLeave={() => setSobre(undefined)}>
        {[0, techo / 2, techo].map((v) => <line key={v} x1="0" x2="720" y1={160 - (v / techo) * 140} y2={160 - (v / techo) * 140} className="stroke-linea" strokeWidth="1" />)}
        <text x="726" y="24" className="fill-suave text-[12px]">{numero(techo)}</text><text x="726" y="164" className="fill-suave text-[12px]">0</text>
        {g.map((x, i) => <rect key={x.desde} x={i * ancho + Math.min(1, ancho * 0.1)} y={160 - (x.n / techo) * 140} width={Math.min(28, ancho - Math.min(2, ancho * 0.2))} height={(x.n / techo) * 140} rx={Math.min(3, ancho / 5)} className={i === sobre ? 'fill-anil-5' : 'fill-anil-3'} />)}
        {g.map((x, i) => <rect key={x.desde} x={i * ancho} y="0" width={ancho} height="165" className="fill-transparent" onPointerEnter={() => setSobre(i)} onClick={() => setSobre(i)} />)}
        <text x="0" y="182" className="fill-suave text-[12px]">{fechaCorta(dias[0]!.dia)}</text><text x="720" y="182" textAnchor="end" className="fill-suave text-[12px]">{fechaCorta(dias.at(-1)!.dia)}</text>
      </svg>
    </figure>
  )
}

function Lista({ titulo, filas, vacio, nota }: { titulo: string; filas: Total[]; vacio: string; nota?: string }) {
  const con = filas.filter((t) => t.actual > 0), techo = Math.max(1, ...con.map((t) => t.actual))
  return (
    <div>
      <h3>{titulo}</h3>
      {con.length ? <ul className="mt-2">{con.slice(0, 10).map((t) => (
        <li key={t.detalle} className="py-1"><span className="flex justify-between gap-3"><span>{nombre(t)}</span><strong>{numero(t.actual)}</strong></span>
          <svg viewBox="0 0 100 2" preserveAspectRatio="none" className="mt-0.5 block h-1.5 w-full" aria-hidden="true"><rect width={(t.actual / techo) * 100} height="2" className="fill-anil-3" /></svg></li>))}</ul>
        : <p className="mt-2 text-suave">{vacio}</p>}
      {nota && <p className="mt-2 text-sm text-suave">{nota}</p>}
    </div>
  )
}

/** Lo primero que ve quien dirige la plataforma: cuánto se usa y qué tiene pendiente. */
export function Resumen({ c }: { c: Cliente }) {
  const [dias, setDias] = useState(30), [medida, setMedida] = useState<Medida>('visitas')
  const { datos: d, error } = useCarga(() => llamar<Datos>(c, 'metricas', { p_dias: dias }), [dias])
  const de = (tipo: string) => d?.totales.filter((t) => t.tipo === tipo) ?? []
  const suma = (m: Medida, k: 'actual' | 'anterior') => de(MEDIDAS[m].tipo).reduce((n, t) => n + t[k], 0)
  // Comparar solo tiene sentido si ya se contaba durante todo el periodo anterior.
  const comparable = !!d?.inicio && new Date(d.inicio).getTime() <= new Date(d.desde).getTime() - dias * 86_400_000
  const cambio = (m: Medida) => { const x = suma(m, 'actual') - suma(m, 'anterior'); return x === 0 ? 'Igual que en el periodo anterior' : `${numero(Math.abs(x))} ${x > 0 ? 'más' : 'menos'} que en el periodo anterior` }
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2>Cómo va el sitio</h2>
        <Opciones nombre="periodo" leyenda="Periodo" valores={Object.fromEntries(Object.entries(PERIODOS))} valor={String(dias)} cambiar={(v) => setDias(Number(v))} />
      </div>
      {error && <div className="mt-4"><Aviso tipo="error">{error}</Aviso></div>}
      {d && <>
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4" role="group" aria-label="Qué mostrar en la gráfica">
          {(Object.keys(MEDIDAS) as Medida[]).map((m) => (
            <button key={m} type="button" aria-pressed={m === medida} onClick={() => setMedida(m)} className={`rounded-md border p-3 text-left ${m === medida ? 'border-anil-5 bg-anil-0' : 'border-linea hover:bg-fondo'}`}>
              <span className="block font-semibold">{MEDIDAS[m].nombre}</span><span className="block text-3xl font-bold">{numero(suma(m, 'actual'))}</span>
              <span className="block text-sm text-suave">{comparable ? cambio(m) : MEDIDAS[m].ayuda}</span>
            </button>))}
        </div>
        <Grafica dias={d.dias} medida={medida} />
        {!d.inicio && <p className="mt-2 text-suave">Todavía no hay visitas contadas. Aparecerán aquí desde la primera.</p>}
        <div className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          <Lista titulo="Qué páginas ven" filas={de('pagina')} vacio="Sin visitas en este periodo." />
          <Lista titulo="Qué descargan" filas={de('descarga')} vacio="Sin descargas en este periodo." />
          <Lista titulo="De qué sitio llegan" filas={de('origen')} vacio="Sin visitas en este periodo." nota="WhatsApp y otras aplicaciones casi siempre aparecen como «Directo»." />
          <Lista titulo="Desde dónde" filas={de('visita')} vacio="Sin visitas en este periodo." />
          <Lista titulo="Qué IA leen el sitio" filas={de('ia')} vacio="Ninguna en este periodo." nota="Según cómo se presenta cada programa." />
          <Lista titulo="Buscadores" filas={de('buscador')} vacio="Ninguno en este periodo." />
        </div>
        <h2 className="mt-10">Estado de la plataforma</h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
          {([['Organizaciones activas', numero(d.estado.organizaciones)], ['Levantamientos', numero(d.estado.levantamientos)], ['Reportes por revisar', numero(d.estado.por_revisar)], ['Reportes publicados', numero(d.estado.publicados)],
            ['Noticias publicadas', numero(d.estado.noticias)], ['Hechos históricos', numero(d.estado.hechos)], ['Solicitudes sin atender', `${numero(d.estado.solicitudes)}${d.estado.vence ? `, la primera vence el ${fechaCorta(d.estado.vence)}` : ''}`],
            ['Espacio usado', `${numero(d.estado.bytes / 1_048_576)} MB`]] as const).map(([k, v]) => <div key={k}><dt className="text-sm text-suave">{k}</dt><dd className="text-lg font-bold">{v}</dd></div>)}
        </dl>
        <h2 className="mt-10">Qué se cuenta</h2>
        <p className="texto mt-2">Solo totales por día. No se guarda la dirección IP, ni el dispositivo, ni qué lugar miró cada persona. Por eso una misma persona que entra tres veces suma tres visitas, y no se puede saber cuántas personas distintas son.</p>
        <p className="texto mt-2">No se cuenta a quien recolecta, ni a usted con la sesión abierta, ni a quien pide en su navegador que no lo rastreen. El número real de visitas es algo mayor.</p>
        <button type="button" className="boton-normal mt-4" onClick={() => descargar('observatorio-visitas.csv', aCsv(d.dias))}>Descargar totales por día (CSV)</button>
      </>}
    </section>
  )
}
