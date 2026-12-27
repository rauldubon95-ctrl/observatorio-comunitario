import { useState, type FormEvent } from 'react'
import { Aviso, Campo, useAccion, useCarga } from '../../componentes/ui.tsx'
import { Marcar } from '../../componentes/Zona.tsx'
import { CLASES, dondeEsta, referencia } from '../../lib/ambiente.ts'
import { llamar, type Cliente } from '../../lib/clientes.ts'
import type { Ambiental, Estudio } from '../../lib/tipos.ts'

type Guardado = Estudio & { visible: boolean }
const NUEVO: Guardado = { codigo: '', autores: '', anio: new Date().getFullYear(), titulo: '', publicado_en: '', tipo: 'articulo', enlace: '', abierto: false, resumen: '', casos: [], visible: false }
const limpio = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Agrega, corrige u oculta los estudios de la pestaña Ambiente. */
export function EstudiosAdmin({ c }: { c: Cliente }) {
  const { datos, error, recargar } = useCarga(async () => { const [estudios, casos] = await Promise.all([llamar<Guardado[]>(c, 'estudios_todos'), llamar<Ambiental[]>(c, 'casos_ambientales')]); return { estudios, casos } }, [])
  const [abierto, setAbierto] = useState<Guardado>(), [buscar, setBuscar] = useState(''), [mensaje, setMensaje] = useState(''), accion = useAccion()
  const guardar = async (x: Guardado) => {
    await llamar(c, 'guardar_estudio', { p: x })
    setMensaje(x.visible ? 'Estudio publicado. En un par de minutos lo verá todo el público en la pestaña Ambiente.' : 'Estudio guardado sin publicar. Solo lo ve usted.')
    setAbierto(undefined); recargar(); scrollTo(0, 0)
  }
  if (abierto && datos) return <Formulario inicial={abierto} casos={datos.casos} guardar={guardar} cancelar={() => setAbierto(undefined)} />
  const estudios = datos?.estudios ?? [], lista = estudios.filter((x) => limpio(`${x.autores} ${x.titulo} ${x.anio}`).includes(limpio(buscar)))
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2>Estudios sobre los casos ambientales</h2><button type="button" className="boton-principal" disabled={!datos} onClick={() => { setMensaje(''); setAbierto(NUEVO) }}>Agregar estudio</button></div>
      {mensaje && <div className="mt-4"><Aviso tipo="bien">{mensaje}</Aviso></div>}
      {(error || accion.error) && <div className="mt-4"><Aviso tipo="error">{error ?? accion.error}</Aviso></div>}
      <div className="mt-4 max-w-md"><Campo etiqueta="Buscar por autor, título o año">{(p) => <input {...p} type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} />}</Campo></div>
      <p className="mt-3 text-sm text-suave">{lista.length} de {estudios.length} estudios.</p>
      <ul>
        {lista.map((x) => (
          <li key={x.codigo} className="flex flex-wrap items-start justify-between gap-3 border-b border-linea py-4">
            <div className="max-w-[70ch]"><p className="font-semibold">{x.titulo}{!x.visible && ' (sin publicar)'}</p><p className="text-sm text-suave">{x.autores}. {referencia(x)} {x.casos.length ? `Casos: ${x.casos.length}.` : 'Todo el país.'}</p></div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="boton-normal" onClick={() => { setMensaje(''); setAbierto(x) }}>Corregir</button>
              <button type="button" className={x.visible ? 'boton-peligro' : 'boton-normal'} disabled={accion.ocupado} onClick={() => void accion.hacer(() => guardar({ ...x, visible: !x.visible }))}>{x.visible ? 'Ocultar' : 'Publicar'}</button>
            </div>
          </li>))}
      </ul>
    </section>
  )
}

function Formulario({ inicial, casos, guardar, cancelar }: { inicial: Guardado; casos: Ambiental[]; guardar: (x: Guardado) => Promise<void>; cancelar: () => void }) {
  const [f, setF] = useState(inicial), { ocupado, error, hacer } = useAccion(), con = (cambio: Partial<Guardado>) => setF({ ...f, ...cambio })
  const enviar = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const publicar = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'publicar'; void hacer(() => guardar({ ...f, visible: publicar })) }
  return (
    <form onSubmit={enviar} className="max-w-3xl space-y-4">
      <h2>{f.codigo ? 'Corregir estudio' : 'Agregar estudio'}</h2>
      <Campo etiqueta="Título">{(p) => <input {...p} required minLength={5} maxLength={400} value={f.titulo} onChange={(e) => con({ titulo: e.target.value })} />}</Campo>
      <Campo etiqueta="Quiénes lo hicieron" ayuda="Como aparece en la publicación. Si son muchos: «García y otros».">{(p) => <input {...p} required minLength={3} maxLength={300} value={f.autores} onChange={(e) => con({ autores: e.target.value })} />}</Campo>
      <div className="grid gap-4 sm:grid-cols-3">
        <Campo etiqueta="Tipo">{(p) => <select {...p} value={f.tipo} onChange={(e) => con({ tipo: e.target.value as Estudio['tipo'] })}>{Object.entries(CLASES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}</Campo>
        <Campo etiqueta="Año">{(p) => <input {...p} type="number" required min={1900} max={2100} value={f.anio} onChange={(e) => con({ anio: Number(e.target.value) })} />}</Campo>
        <Campo etiqueta="Revista, universidad o editorial">{(p) => <input {...p} required minLength={2} maxLength={200} value={f.publicado_en} onChange={(e) => con({ publicado_en: e.target.value })} />}</Campo>
      </div>
      <Campo etiqueta="Enlace">{(p) => <input {...p} type="url" required pattern="https://.+" placeholder="https://doi.org/…" value={f.enlace} onChange={(e) => con({ enlace: e.target.value })} />}</Campo>
      <Marcar texto="Se puede leer completo sin pagar" valor={f.abierto} cambiar={(abierto) => con({ abierto })} />
      <Campo etiqueta="Qué encontró" ayuda="Dos o tres frases con sus palabras. No copie el resumen original.">{(p) => <textarea {...p} required minLength={20} maxLength={700} rows={5} value={f.resumen} onChange={(e) => con({ resumen: e.target.value })} />}</Campo>
      <fieldset>
        <legend className="mb-1 font-semibold">De qué casos trata</legend>
        <p className="mb-2 text-sm text-suave">Si no marca ninguno, aparece como un estudio sobre todo el país.</p>
        <div className="grid max-h-80 gap-x-6 overflow-y-auto rounded-md border border-suave px-3 py-2 sm:grid-cols-2">
          {casos.map((x) => <span key={x.codigo} title={dondeEsta(x)}><Marcar texto={x.nombre} valor={f.casos.includes(x.codigo)} cambiar={(si) => con({ casos: si ? [...f.casos, x.codigo] : f.casos.filter((k) => k !== x.codigo) })} /></span>)}
        </div>
      </fieldset>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex flex-wrap gap-3">
        <button className="boton-principal" value="publicar" disabled={ocupado}>Guardar y publicar</button><button className="boton-normal" value="guardar" disabled={ocupado}>Guardar sin publicar</button><button type="button" className="boton-normal" onClick={cancelar}>Cancelar</button>
      </div>
    </form>
  )
}
