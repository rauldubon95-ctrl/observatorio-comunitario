import { useState, type FormEvent } from 'react'
import { Lugar } from '../../componentes/Lugar.tsx'
import { Aviso, Campo, useAccion, useCarga } from '../../componentes/ui.tsx'
import { dondeEsta } from '../../lib/ambiente.ts'
import { llamar, type Cliente } from '../../lib/clientes.ts'
import { ESTADOS, TIPOS } from '../../lib/fondos.ts'
import { nombreZona } from '../../lib/territorio.ts'
import type { Ambiental } from '../../lib/tipos.ts'

type Guardado = Ambiental & { visible: boolean }
type Fuente = Ambiental['fuentes'][number]
const FUENTE: Fuente = { nombre: '', titulo: '', enlace: '', publicado: null }
const NUEVO: Guardado = { codigo: '', nombre: '', tipo: 'vertidos', estado: 'abierto', desde: null, territorio: '', lugar: '', lon: null, lat: null, precision: 'distrito', resumen: '', situacion: '', nota: '', fuentes: [FUENTE], visible: false }
const limpio = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Agrega, corrige u oculta casos de la pestaña Ambiente. */
export function AmbienteAdmin({ c }: { c: Cliente }) {
  const { datos = [], error, recargar } = useCarga(() => llamar<Guardado[]>(c, 'casos_ambientales'), [])
  const [abierto, setAbierto] = useState<Guardado>(), [buscar, setBuscar] = useState(''), [mensaje, setMensaje] = useState(''), accion = useAccion()
  const guardar = async (x: Guardado) => {
    await llamar(c, 'guardar_ambiental', { p: x })
    setMensaje(x.visible ? 'Caso publicado. En un par de minutos lo verá todo el público en la pestaña Ambiente.' : 'Caso guardado sin publicar. Solo lo ve usted.')
    setAbierto(undefined); recargar(); scrollTo(0, 0)
  }
  if (abierto) return <Formulario inicial={abierto} guardar={guardar} cancelar={() => setAbierto(undefined)} />
  const lista = datos.filter((x) => limpio(`${x.nombre} ${dondeEsta(x)} ${TIPOS[x.tipo].nombre}`).includes(limpio(buscar)))
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2>Casos ambientales</h2><button type="button" className="boton-principal" onClick={() => { setMensaje(''); setAbierto(NUEVO) }}>Agregar caso</button></div>
      {mensaje && <div className="mt-4"><Aviso tipo="bien">{mensaje}</Aviso></div>}
      {(error || accion.error) && <div className="mt-4"><Aviso tipo="error">{error ?? accion.error}</Aviso></div>}
      <div className="mt-4 max-w-md"><Campo etiqueta="Buscar por nombre, lugar o tema">{(p) => <input {...p} type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} />}</Campo></div>
      <p className="mt-3 text-sm text-suave">{lista.length} de {datos.length} casos.</p>
      <ul>
        {lista.map((x) => (
          <li key={x.codigo} className="flex flex-wrap items-start justify-between gap-3 border-b border-linea py-4">
            <div className="max-w-[70ch]"><p className="font-semibold">{x.nombre}{!x.visible && ' (sin publicar)'}</p><p className="text-sm text-suave">{TIPOS[x.tipo].nombre}. {ESTADOS[x.estado]}. {dondeEsta(x)}.</p></div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="boton-normal" onClick={() => { setMensaje(''); setAbierto(x) }}>Corregir</button>
              <button type="button" className={x.visible ? 'boton-peligro' : 'boton-normal'} disabled={accion.ocupado} onClick={() => void accion.hacer(() => guardar({ ...x, visible: !x.visible }))}>{x.visible ? 'Quitar del mapa' : 'Publicar'}</button>
            </div>
          </li>))}
      </ul>
    </section>
  )
}

function Formulario({ inicial, guardar, cancelar }: { inicial: Guardado; guardar: (x: Guardado) => Promise<void>; cancelar: () => void }) {
  const [f, setF] = useState(inicial), { ocupado, error, hacer } = useAccion()
  const con = (cambio: Partial<Guardado>) => setF({ ...f, ...cambio }), fuente = (n: number, cambio: Partial<Fuente>) => con({ fuentes: f.fuentes.map((x, i) => (i === n ? { ...x, ...cambio } : x)) })
  const enviar = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const publicar = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'publicar'; void hacer(() => guardar({ ...f, visible: publicar })) }
  return (
    <form onSubmit={enviar} className="max-w-3xl space-y-8">
      <h2>{f.codigo ? `Corregir: ${inicial.nombre}` : 'Agregar caso ambiental'}</h2>
      <fieldset className="space-y-4">
        <legend className="mb-2 text-lg font-bold">1. Qué ocurre</legend>
        <Campo etiqueta="Nombre" ayuda="Por lo general, el río, el cerro o la obra. Sin nombres de personas.">{(p) => <input {...p} required minLength={3} maxLength={120} value={f.nombre} onChange={(e) => con({ nombre: e.target.value })} />}</Campo>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo etiqueta="Tema">{(p) => <select {...p} value={f.tipo} onChange={(e) => con({ tipo: e.target.value as Ambiental['tipo'] })}>{Object.entries(TIPOS).map(([k, t]) => <option key={k} value={k}>{t.nombre}</option>)}</select>}</Campo>
          <Campo etiqueta="Situación">{(p) => <select {...p} value={f.estado} onChange={(e) => con({ estado: e.target.value as Ambiental['estado'] })}>{Object.entries(ESTADOS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}</Campo>
          <Campo etiqueta="Desde qué año (opcional)">{(p) => <input {...p} type="number" min={1900} max={2100} value={f.desde ?? ''} onChange={(e) => con({ desde: e.target.value ? Number(e.target.value) : null })} />}</Campo>
        </div>
        <Campo etiqueta="Resumen" ayuda="Dos o tres frases con sus palabras. Diga quién lo afirma: «Las comunidades señalan…», «Un estudio encontró…».">{(p) => <textarea {...p} required minLength={20} maxLength={600} rows={5} value={f.resumen} onChange={(e) => con({ resumen: e.target.value })} />}</Campo>
        <Campo etiqueta="Última noticia (opcional)" ayuda="Cómo está ahora y de cuándo es ese dato.">{(p) => <textarea {...p} maxLength={400} rows={2} value={f.situacion} onChange={(e) => con({ situacion: e.target.value })} />}</Campo>
        <Campo etiqueta="Nota (opcional)">{(p) => <textarea {...p} maxLength={400} rows={2} value={f.nota} onChange={(e) => con({ nota: e.target.value })} />}</Campo>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-lg font-bold">2. Dónde</legend>
        <div className="grid gap-4 sm:grid-cols-3"><Lugar valor={f.territorio} cambiar={(t) => con({ territorio: t })} desde={1} /></div>
        {f.territorio && <p className="mt-2 text-sm text-suave">Quedará en: {nombreZona(f.territorio)}. Aparece en el mapa solo si elige el distrito.</p>}
        <div className="mt-4"><Campo etiqueta="Río, cerro, cantón u obra">{(p) => <input {...p} maxLength={160} value={f.lugar} onChange={(e) => con({ lugar: e.target.value })} />}</Campo></div>
      </fieldset>
      <fieldset className="space-y-5">
        <legend className="mb-2 text-lg font-bold">3. Fuentes</legend>
        {f.fuentes.map((x, n) => (
          <div key={n} className="space-y-3 border-l-4 border-linea pl-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Quién lo publica">{(p) => <input {...p} required minLength={2} maxLength={120} value={x.nombre} onChange={(e) => fuente(n, { nombre: e.target.value })} />}</Campo>
              <Campo etiqueta="Fecha (opcional)">{(p) => <input {...p} type="date" value={x.publicado ?? ''} onChange={(e) => fuente(n, { publicado: e.target.value || null })} />}</Campo>
            </div>
            <Campo etiqueta="Título">{(p) => <input {...p} required minLength={3} maxLength={250} value={x.titulo} onChange={(e) => fuente(n, { titulo: e.target.value })} />}</Campo>
            <Campo etiqueta="Enlace">{(p) => <input {...p} type="url" required pattern="https://.+" placeholder="https://" value={x.enlace} onChange={(e) => fuente(n, { enlace: e.target.value })} />}</Campo>
            {f.fuentes.length > 1 && <button type="button" className="boton-normal" onClick={() => con({ fuentes: f.fuentes.filter((_, i) => i !== n) })}>Quitar esta fuente</button>}
          </div>))}
        <button type="button" className="boton-normal" onClick={() => con({ fuentes: [...f.fuentes, FUENTE] })}>Agregar otra fuente</button>
      </fieldset>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex flex-wrap gap-3">
        <button className="boton-principal" value="publicar" disabled={ocupado}>Guardar y publicar</button><button className="boton-normal" value="guardar" disabled={ocupado}>Guardar sin publicar</button><button type="button" className="boton-normal" onClick={cancelar}>Cancelar</button>
      </div>
    </form>
  )
}
