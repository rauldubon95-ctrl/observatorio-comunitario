import { useState, type FormEvent } from 'react'
import { Lugar } from '../../componentes/Lugar.tsx'
import { Aviso, Campo, useAccion, useCarga } from '../../componentes/ui.tsx'
import { llamar, type Cliente } from '../../lib/clientes.ts'
import { donde, fechaHecho, RESPALDO, victimas } from '../../lib/historia.ts'
import { nombreZona } from '../../lib/territorio.ts'
import type { Cita, FuenteHistorica, Hecho } from '../../lib/tipos.ts'

type Guardado = Omit<Hecho, 'precision'> & { visible: boolean }
const CITA: Cita = { fuente: '', minimo: null, maximo: null, detalle: '' }
const NUEVO: Guardado = { codigo: '', nombre: '', desde: '', hasta: '', territorio: null, lugar: '', lon: null, lat: null, resumen: '', atribucion: '', nota: '', fuentes: [CITA], visible: false }

/** Agrega, corrige u oculta hechos de la pestaña Historia. */
export function HistoriaAdmin({ c }: { c: Cliente }) {
  const { datos, error, recargar } = useCarga(() => llamar<{ fuentes: FuenteHistorica[]; hechos: Guardado[] }>(c, 'hechos'), [])
  const [abierto, setAbierto] = useState<Guardado>(), [buscar, setBuscar] = useState(''), [mensaje, setMensaje] = useState('')
  const accion = useAccion(), { fuentes = [], hechos = [] } = datos ?? {}
  const guardar = async (h: Guardado) => {
    await llamar(c, 'guardar_hecho', { p: h })
    setMensaje(h.visible ? 'Hecho publicado. En un par de minutos lo verá todo el público en la pestaña Historia.' : 'Hecho guardado sin publicar. Solo lo ve usted.')
    setAbierto(undefined); recargar(); scrollTo(0, 0)
  }
  if (abierto) return <Formulario c={c} inicial={abierto} fuentes={fuentes} recargar={recargar} guardar={guardar} cancelar={() => setAbierto(undefined)} />
  const limpio = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const lista = hechos.filter((h) => limpio(`${h.nombre} ${donde({ ...h, precision: 'distrito' })} ${h.desde}`).includes(limpio(buscar)))
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>Hechos históricos</h2>
        <button type="button" className="boton-principal" disabled={!datos} onClick={() => { setMensaje(''); setAbierto(NUEVO) }}>Agregar hecho</button>
      </div>
      {mensaje && <div className="mt-4"><Aviso tipo="bien">{mensaje}</Aviso></div>}
      {(error || accion.error) && <div className="mt-4"><Aviso tipo="error">{error ?? accion.error}</Aviso></div>}
      <div className="mt-4 max-w-md"><Campo etiqueta="Buscar por nombre, lugar o año">{(p) => <input {...p} type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} />}</Campo></div>
      <p className="mt-3 text-sm text-suave">{lista.length} de {hechos.length} hechos.</p>
      <ul>
        {lista.slice(0, 60).map((h) => (
          <li key={h.codigo} className="flex flex-wrap items-start justify-between gap-3 border-b border-linea py-4">
            <div className="max-w-[70ch]">
              <p className="font-semibold">{h.nombre}{!h.visible && ' (sin publicar)'}</p>
              <p className="text-sm text-suave">{fechaHecho(h)}. {donde({ ...h, precision: 'distrito' })}. {victimas({ ...h, precision: 'distrito' })}.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="boton-normal" onClick={() => { setMensaje(''); setAbierto(h) }}>Corregir</button>
              <button type="button" className={h.visible ? 'boton-peligro' : 'boton-normal'} disabled={accion.ocupado} onClick={() => void accion.hacer(() => guardar({ ...h, visible: !h.visible }))}>{h.visible ? 'Quitar del mapa' : 'Publicar'}</button>
            </div>
          </li>))}
      </ul>
      {lista.length > 60 && <p className="mt-3 text-suave">Se muestran los primeros 60. Escriba en el buscador para encontrar los demás.</p>}
    </section>
  )
}

function Formulario({ c, inicial, fuentes, recargar, guardar, cancelar }: { c: Cliente; inicial: Guardado; fuentes: FuenteHistorica[]; recargar: () => void; guardar: (h: Guardado) => Promise<void>; cancelar: () => void }) {
  const [f, setF] = useState(inicial), { ocupado, error, hacer } = useAccion()
  const con = (cambio: Partial<Guardado>) => setF({ ...f, ...cambio })
  const cita = (n: number, cambio: Partial<Cita>) => con({ fuentes: f.fuentes.map((x, i) => (i === n ? { ...x, ...cambio } : x)) })
  const cifra = (v: string) => (v === '' ? null : Number(v))
  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const publicar = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'publicar'
    void hacer(() => guardar({ ...f, hasta: f.hasta || f.desde, visible: publicar }))
  }
  return (
    <div className="max-w-3xl">
      <form onSubmit={enviar} className="space-y-8">
        <h2>{f.codigo ? `Corregir: ${inicial.nombre}` : 'Agregar hecho'}</h2>
        <fieldset className="space-y-4">
          <legend className="mb-2 text-lg font-bold">1. Qué ocurrió</legend>
          <Campo etiqueta="Nombre" ayuda="Como se conoce el hecho. Por lo general, el lugar.">{(p) => <input {...p} required minLength={3} maxLength={120} value={f.nombre} onChange={(e) => con({ nombre: e.target.value })} />}</Campo>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Fecha">{(p) => <input {...p} type="date" required min="1970-01-01" max="1992-01-16" value={f.desde} onChange={(e) => con({ desde: e.target.value })} />}</Campo>
            <Campo etiqueta="Fecha final (opcional)">{(p) => <input {...p} type="date" min={f.desde || '1970-01-01'} max="1992-01-16" value={f.hasta} onChange={(e) => con({ hasta: e.target.value })} />}</Campo>
          </div>
          <Campo etiqueta="Resumen (opcional)" ayuda="Dos o tres frases con sus palabras. Sin nombres de personas.">{(p) => <textarea {...p} maxLength={600} rows={4} value={f.resumen} onChange={(e) => con({ resumen: e.target.value })} />}</Campo>
          <Campo etiqueta="A quién lo atribuye la fuente (opcional)" ayuda="Diga siempre qué informe lo afirma. Por ejemplo: «La Comisión de la Verdad señala al…».">{(p) => <textarea {...p} maxLength={300} rows={2} value={f.atribucion} onChange={(e) => con({ atribucion: e.target.value })} />}</Campo>
          <Campo etiqueta="Nota (opcional)" ayuda="Diferencias entre las fuentes o dudas sobre el dato.">{(p) => <textarea {...p} maxLength={400} rows={2} value={f.nota} onChange={(e) => con({ nota: e.target.value })} />}</Campo>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-lg font-bold">2. Dónde ocurrió</legend>
          <div className="grid gap-4 sm:grid-cols-3"><Lugar valor={f.territorio ?? ''} cambiar={(t) => con({ territorio: t || null })} desde={0} /></div>
          {f.territorio && <p className="mt-2 text-sm text-suave">Quedará en: {nombreZona(f.territorio)}. Aparece en el mapa solo si elige el distrito.</p>}
          <div className="mt-4"><Campo etiqueta="Cantón, caserío o lugar (opcional)">{(p) => <input {...p} maxLength={160} value={f.lugar} onChange={(e) => con({ lugar: e.target.value })} />}</Campo></div>
        </fieldset>
        <fieldset className="space-y-5">
          <legend className="mb-2 text-lg font-bold">3. Qué dice cada fuente</legend>
          {f.fuentes.map((x, n) => (
            <div key={n} className="space-y-3 border-l-4 border-linea pl-4">
              <Campo etiqueta={`Fuente ${n + 1}`}>{(p) => <select {...p} required value={x.fuente} onChange={(e) => cita(n, { fuente: e.target.value })}><option value="">Elija</option>{fuentes.map((k) => <option key={k.codigo} value={k.codigo}>{k.nombre}</option>)}</select>}</Campo>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="Víctimas, cifra menor">{(p) => <input {...p} type="number" min={1} value={x.minimo ?? ''} onChange={(e) => cita(n, { minimo: cifra(e.target.value) })} />}</Campo>
                <Campo etiqueta="Víctimas, cifra mayor">{(p) => <input {...p} type="number" min={1} value={x.maximo ?? ''} onChange={(e) => cita(n, { maximo: cifra(e.target.value) })} />}</Campo>
              </div>
              <Campo etiqueta="Cómo lo dice la fuente" ayuda="Por ejemplo: «no menos de 300 personas». Si no da cifra, deje vacías las dos casillas de arriba.">{(p) => <input {...p} maxLength={300} value={x.detalle} onChange={(e) => cita(n, { detalle: e.target.value })} />}</Campo>
              {f.fuentes.length > 1 && <button type="button" className="boton-normal" onClick={() => con({ fuentes: f.fuentes.filter((_, i) => i !== n) })}>Quitar esta fuente</button>}
            </div>
          ))}
          <button type="button" className="boton-normal" onClick={() => con({ fuentes: [...f.fuentes, CITA] })}>Agregar otra fuente a este hecho</button>
        </fieldset>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <div className="flex flex-wrap gap-3">
          <button className="boton-principal" value="publicar" disabled={ocupado}>Guardar y publicar</button>
          <button className="boton-normal" value="guardar" disabled={ocupado}>Guardar sin publicar</button>
          <button type="button" className="boton-normal" onClick={cancelar}>Cancelar</button>
        </div>
      </form>
      <NuevaFuente c={c} recargar={recargar} />
    </div>
  )
}

function NuevaFuente({ c, recargar }: { c: Cliente; recargar: () => void }) {
  const [f, setF] = useState({ p_nombre: '', p_enlace: '', p_respaldo: 2 }), [lista, setLista] = useState(false), { ocupado, error, hacer } = useAccion()
  const enviar = (e: FormEvent) => { e.preventDefault(); void hacer(async () => { await llamar(c, 'guardar_fuente_historica', f); setF({ p_nombre: '', p_enlace: '', p_respaldo: 2 }); setLista(true); recargar() }) }
  return (
    <details className="mt-10 border-t border-linea pt-4">
      <summary className="min-h-11 cursor-pointer font-semibold text-anil-4 underline underline-offset-3">El informe que necesito no está en la lista</summary>
      <form onSubmit={enviar} className="mt-3 space-y-4">
        <Campo etiqueta="Quién lo publica, título y año">{(p) => <input {...p} required minLength={5} maxLength={200} value={f.p_nombre} onChange={(e) => setF({ ...f, p_nombre: e.target.value })} />}</Campo>
        <Campo etiqueta="Enlace del informe">{(p) => <input {...p} type="url" required pattern="https://.+" placeholder="https://" value={f.p_enlace} onChange={(e) => setF({ ...f, p_enlace: e.target.value })} />}</Campo>
        <Campo etiqueta="Tipo de fuente">{(p) => <select {...p} value={f.p_respaldo} onChange={(e) => setF({ ...f, p_respaldo: Number(e.target.value) })}>{([3, 2, 1] as const).map((n) => <option key={n} value={n}>{RESPALDO[n]}</option>)}</select>}</Campo>
        {error && <Aviso tipo="error">{error}</Aviso>}
        {lista && <Aviso tipo="bien">Fuente agregada. Ya puede elegirla en la lista de arriba.</Aviso>}
        <button className="boton-normal" disabled={ocupado}>Agregar a la lista de fuentes</button>
      </form>
    </details>
  )
}
