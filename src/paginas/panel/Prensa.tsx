import { useMemo, useState, type FormEvent } from 'react'
import { Lugar } from '../../componentes/Lugar.tsx'
import { Aviso, Campo, fechaCorta, useAccion, useCarga } from '../../componentes/ui.tsx'
import { llamar, type Cliente } from '../../lib/clientes.ts'
import { posibleNombre } from '../../lib/privacidad.ts'
import { consultar } from '../../lib/publico.ts'
import { nombreZona, ruta } from '../../lib/territorio.ts'
import { coinciden, sitiosDe } from '../../lib/ubicar.ts'
import { GESTION, HOGARES, type CasoPrensa, type Categoria } from '../../lib/tipos.ts'

type Caso = Omit<CasoPrensa, 'nivel' | 'consultado' | 'lon' | 'lat'> & { visible: boolean; longitud: number | null; latitud: number | null }
const SIN_PUNTO = { longitud: null, latitud: null }
const NUEVO: Caso = { codigo: '', categoria: '', territorio: '', lugar: '', publicado: '', hogares: 'no_se', resumen: '', gestion: 'sin_gestion', medio: '', titulo: '', enlace: '', visible: false, ...SIN_PUNTO }

export function Prensa({ c }: { c: Cliente }) {
  const { datos, error, recargar } = useCarga(() => Promise.all([llamar<Caso[]>(c, 'prensa'), consultar<Categoria[]>('categorias')]), [])
  const [abierto, setAbierto] = useState<Caso>()
  const [mensaje, setMensaje] = useState('')
  const accion = useAccion()
  const [casos = [], categorias = []] = datos ?? []
  const guardar = async (x: Caso) => {
    await llamar(c, 'guardar_prensa', { p: x })
    setMensaje(x.visible ? 'Noticia publicada. En un par de minutos la verá todo el público en el mapa.' : 'Noticia guardada sin publicar. Solo la ve usted.')
    setAbierto(undefined)
    recargar()
    scrollTo(0, 0)
  }

  if (abierto) return <Formulario inicial={abierto} categorias={categorias} guardar={guardar} cancelar={() => setAbierto(undefined)} />
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>Noticias en el mapa</h2>
        <button type="button" className="boton-principal" disabled={!datos} onClick={() => { setMensaje(''); setAbierto(NUEVO) }}>Agregar noticia</button>
      </div>
      {mensaje && <div className="mt-4"><Aviso tipo="bien">{mensaje}</Aviso></div>}
      {(error || accion.error) && <div className="mt-4"><Aviso tipo="error">{error ?? accion.error}</Aviso></div>}
      {datos && !casos.length && <p className="py-6 text-suave">Todavía no hay noticias. Agregue la primera con el enlace de la nota.</p>}
      {[false, true].map((visible) => {
        const grupo = casos.filter((x) => x.visible === visible)
        return grupo.length > 0 && (
          <div key={String(visible)}>
            <h3 className="mt-8 border-b-2 border-tinta pb-2">{visible ? 'Publicadas' : 'Sin publicar'} ({grupo.length})</h3>
            <ul>
              {grupo.map((x) => (
                <li key={x.codigo} className="flex flex-wrap items-start justify-between gap-3 border-b border-linea py-4">
                  <div className="max-w-[70ch]">
                    <p className="text-sm text-suave">{categorias.find((k) => k.codigo === x.categoria)?.nombre}. {x.lugar && `${x.lugar}. `}{nombreZona(x.territorio)}</p>
                    <p className="mt-0.5">{x.resumen}</p>
                    <p className="mt-1 text-sm text-suave"><a href={x.enlace} rel="noreferrer">{x.titulo}</a>, {x.medio}, {fechaCorta(x.publicado)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="boton-normal" onClick={() => { setMensaje(''); setAbierto(x) }}>Corregir</button>
                    <button type="button" className={visible ? 'boton-peligro' : 'boton-normal'} disabled={accion.ocupado} onClick={() => void accion.hacer(() => guardar({ ...x, visible: !visible }))}>{visible ? 'Quitar del mapa' : 'Publicar'}</button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </section>
  )
}

/** Busca en OpenStreetMap y en la lista de escuelas públicas el lugar escrito, dentro del territorio elegido. Quien carga la noticia decide cuál es. */
function ElegirPunto({ f, cambiar }: { f: Caso; cambiar: (x: Partial<Caso>) => void }) {
  const { datos: sitios, error } = useCarga(() => sitiosDe(f.territorio), [f.territorio])
  const hallados = useMemo(() => coinciden(f.lugar, sitios ?? []).map((s) => ({ ...s, longitud: Number(s.lon.toFixed(3)), latitud: Number(s.lat.toFixed(3)) })), [f.lugar, sitios])
  if (error) return <div className="mt-4"><Aviso tipo="error">No se pudo buscar el punto. Puede guardar la noticia sin él.</Aviso></div>
  if (!sitios) return <p className="mt-4 text-sm text-suave">Buscando el punto en el mapa…</p>
  const aqui = (s: { longitud: number; latitud: number }) => Number(f.longitud) === s.longitud && Number(f.latitud) === s.latitud, propio = f.longitud !== null && !hallados.some(aqui)
  if (!hallados.length && !propio) return <p className="mt-4 text-sm text-suave">Ese nombre no está en OpenStreetMap ni en la lista de escuelas de {nombreZona(f.territorio)}. La noticia se guarda igual, sin punto propio.</p>
  const opcion = (clave: string, texto: string, marcada: boolean, elegir: () => void) => <label key={clave} className="flex min-h-11 items-center gap-2"><input type="radio" name="punto" checked={marcada} onChange={elegir} />{texto}</label>
  return (
    <fieldset className="mt-4">
      <legend className="font-semibold">Punto en el mapa</legend>
      <p className="text-sm text-suave">Elija el que corresponde a la nota. Se guarda el centro del lugar, a unos cien metros.</p>
      {opcion('no', `Ninguno: dejarla solo en ${nombreZona(f.territorio)}`, f.longitud === null, () => cambiar(SIN_PUNTO))}
      {propio && opcion('propio', 'El punto que ya tiene', true, () => undefined)}
      {hallados.map((s, n) => opcion(`${n}`, `${s.que}: ${s.nombre}`, aqui(s), () => cambiar({ longitud: s.longitud, latitud: s.latitud })))}
    </fieldset>
  )
}

function Formulario({ inicial, categorias, guardar, cancelar }: { inicial: Caso; categorias: Categoria[]; guardar: (x: Caso) => Promise<void>; cancelar: () => void }) {
  const [f, setF] = useState(inicial)
  const { ocupado, error, hacer } = useAccion()
  const con = (cambio: Partial<Caso>) => setF({ ...f, ...cambio })
  const tema = categorias.find((k) => k.codigo === f.categoria)
  const nombre = posibleNombre(f.resumen)
  const elegirTema = (categoria: string) => {
    const sensible = categorias.find((k) => k.codigo === categoria)?.sensible
    con({ categoria, ...(sensible ? { lugar: '', ...SIN_PUNTO, territorio: ruta(f.territorio)[2]?.codigo ?? f.territorio } : {}) })
  }
  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const publicar = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'publicar'
    void hacer(() => guardar({ ...f, visible: publicar }))
  }
  return (
    <form onSubmit={enviar} className="max-w-3xl space-y-8">
      <h2>{f.codigo ? `Corregir la noticia ${f.codigo}` : 'Agregar noticia'}</h2>
      <fieldset className="space-y-4">
        <legend className="mb-2 text-lg font-bold">1. La nota</legend>
        <Campo etiqueta="Enlace" ayuda="Abra la noticia, copie la dirección completa de arriba del navegador y péguela aquí.">{(p) => <input {...p} type="url" required pattern="https://.+" maxLength={500} placeholder="https://" value={f.enlace} onChange={(e) => con({ enlace: e.target.value })} />}</Campo>
        <Campo etiqueta="Título" ayuda="Tal como aparece en la noticia.">{(p) => <input {...p} required minLength={5} maxLength={250} value={f.titulo} onChange={(e) => con({ titulo: e.target.value })} />}</Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Medio">{(p) => <input {...p} required minLength={2} maxLength={80} value={f.medio} onChange={(e) => con({ medio: e.target.value })} />}</Campo>
          <Campo etiqueta="Fecha de la nota">{(p) => <input {...p} type="date" required min="2000-01-01" max={new Date().toLocaleDateString('sv-SE')} value={f.publicado} onChange={(e) => con({ publicado: e.target.value })} />}</Campo>
        </div>
      </fieldset>
      <fieldset className="space-y-4">
        <legend className="mb-2 text-lg font-bold">2. El problema</legend>
        <Campo etiqueta="Tema">{(p) => <select {...p} required value={f.categoria} onChange={(e) => elegirTema(e.target.value)}><option value="">Elija</option>{categorias.map((k) => <option key={k.codigo} value={k.codigo}>{k.nombre}</option>)}</select>}</Campo>
        {tema?.sensible && <Aviso tipo="cuidado">Tema sensible. Se ubica como máximo por municipio y sin escribir el lugar, para no señalar a la comunidad.</Aviso>}
        <Campo etiqueta="Resumen" ayuda="Dos o tres frases con sus palabras; no copie el texto de la nota. Sin nombres de personas ni acusaciones: qué pasa, desde cuándo y qué respondió la institución.">
          {(p) => <textarea {...p} required minLength={20} maxLength={600} rows={5} value={f.resumen} onChange={(e) => con({ resumen: e.target.value })} />}</Campo>
        {nombre && <Aviso tipo="cuidado">¿«{nombre}» es una persona? No debe publicarse.</Aviso>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Hogares afectados">{(p) => <select {...p} value={f.hogares} onChange={(e) => con({ hogares: e.target.value })}>{Object.entries(HOGARES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Campo>
          <Campo etiqueta="En qué está">{(p) => <select {...p} value={f.gestion} onChange={(e) => con({ gestion: e.target.value })}>{Object.entries(GESTION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Campo>
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-lg font-bold">3. Dónde ocurre</legend>
        <div className="grid gap-4 sm:grid-cols-3"><Lugar valor={f.territorio} cambiar={(territorio) => con({ territorio, ...SIN_PUNTO })} hasta={tema?.sensible ? 2 : 3} /></div>
        {f.territorio && <p className="mt-2 text-sm text-suave">En el mapa quedará en: {nombreZona(f.territorio)}. Lleva marca en el mapa si elige el distrito o si marca el punto.</p>}
        {!tema?.sensible && <div className="mt-4"><Campo etiqueta="Colonia, cantón o caserío (opcional)" ayuda="Como lo menciona la nota.">{(p) => <input {...p} maxLength={160} value={f.lugar} onChange={(e) => con({ lugar: e.target.value, ...SIN_PUNTO })} />}</Campo></div>}
        {!tema?.sensible && f.territorio && f.lugar.trim().length > 3 && <ElegirPunto f={f} cambiar={con} />}
      </fieldset>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex flex-wrap gap-3">
        <button className="boton-principal" value="publicar" disabled={ocupado}>Guardar y publicar</button>
        <button className="boton-normal" value="guardar" disabled={ocupado}>Guardar sin publicar</button>
        <button type="button" className="boton-normal" onClick={cancelar}>Cancelar</button>
      </div>
    </form>
  )
}
