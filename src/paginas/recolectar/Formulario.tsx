import { useState, type FormEvent } from 'react'
import { Aviso, Campo, mensajeDe, Opciones } from '../../componentes/ui.tsx'
import type { DatosReporte } from '../../lib/cola.ts'
import { prepararFoto } from '../../lib/foto.ts'
import { datoPersonal, posibleNombre } from '../../lib/privacidad.ts'
import { hijos, nombreZona, ruta } from '../../lib/territorio.ts'
import { DESDE, GESTION_PREVIA, HOGARES, type Pregunta, type Trabajo } from '../../lib/tipos.ts'

type Props = {
  levantamiento: Trabajo['levantamientos'][number]
  aviso: string
  inicial?: Partial<DatosReporte>
  nota?: string | null
  guardar: (d: DatosReporte, titulo: string) => Promise<void>
  cancelar: () => void
}

export function Formulario({ levantamiento: l, aviso, inicial = {}, nota, guardar, cancelar }: Props) {
  const lugar = inicial.territorio ? ruta(inicial.territorio) : []
  const [categoria, setCategoria] = useState(inicial.categoria ?? '')
  const [departamento, setDepartamento] = useState(lugar[1]?.codigo ?? '')
  const [municipio, setMunicipio] = useState(lugar[2]?.codigo ?? '')
  const [distrito, setDistrito] = useState(lugar[3]?.codigo ?? '')
  const [desde, setDesde] = useState(inicial.desde ?? '')
  const [hogares, setHogares] = useState(inicial.hogares ?? '')
  const [gestion, setGestion] = useState(inicial.gestion_previa ?? '')
  const [descripcion, setDescripcion] = useState(inicial.descripcion ?? '')
  const [respuestas, setRespuestas] = useState<Record<string, unknown>>(inicial.respuestas ?? {})
  const [punto, setPunto] = useState<{ latitud: number; longitud: number }>()
  const [foto, setFoto] = useState<string>()
  const [errores, setErrores] = useState<string[]>([])
  const [mensajeFoto, setMensajeFoto] = useState('')
  const [mensajePunto, setMensajePunto] = useState('')
  const [guardando, setGuardando] = useState(false)

  const c = l.categorias.find((x) => x.codigo === categoria)
  const dato = datoPersonal(descripcion)
  const nombre = posibleNombre(descripcion)

  const revisar = () => {
    const e: string[] = []
    if (!c) e.push('Elija el tema.')
    if (!municipio) e.push('Elija el departamento y el municipio.')
    if (!desde) e.push('Indique desde cuándo ocurre.')
    if (!hogares) e.push('Indique cuántos hogares afecta.')
    if (!gestion) e.push('Indique si ya se gestionó.')
    if (descripcion.trim().length < 20) e.push('Describa el problema con al menos 20 letras.')
    if (dato) e.push(`La descripción parece incluir ${dato}. Quítelo.`)
    for (const p of l.preguntas) {
      const r = respuestas[p.id]
      if (p.obligatoria && (r === undefined || r === '' || (Array.isArray(r) && !r.length))) e.push(`Falta responder: ${p.texto}`)
      if (typeof r === 'string' && p.tipo === 'texto' && datoPersonal(r)) e.push(`La respuesta a «${p.texto}» parece incluir ${datoPersonal(r)}. Quítelo.`)
    }
    return e
  }

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    const e = revisar()
    setErrores(e)
    if (e.length) return scrollTo({ top: 0 })
    setGuardando(true)
    try {
      await guardar({
        levantamiento: l.id, categoria, territorio: distrito || municipio, desde, hogares, gestion_previa: gestion, descripcion: descripcion.trim(), aviso,
        respuestas: Object.fromEntries(Object.entries(respuestas).filter(([, v]) => v !== '' && v !== undefined)),
        ...(c!.sensible ? {} : { ...punto, foto }),
      }, c!.nombre)
    } catch (x) { setErrores([mensajeDe(x)]) } finally { setGuardando(false) }
  }

  const ubicar = () => {
    setMensajePunto('Buscando ubicación…')
    navigator.geolocation.getCurrentPosition(
      (p) => { setPunto({ latitud: +p.coords.latitude.toFixed(4), longitud: +p.coords.longitude.toFixed(4) }); setMensajePunto('Ubicación agregada. Solo la verá su organización.') },
      () => setMensajePunto('No se pudo obtener la ubicación. Puede seguir sin ella.'), { enableHighAccuracy: true, timeout: 20_000 })
  }

  return (
    <form onSubmit={(e) => void enviar(e)} noValidate className="mx-auto max-w-2xl space-y-8 px-4 py-6">
      <div>
        <h1>{nota ? 'Corregir reporte' : 'Nuevo reporte'}</h1>
        <p className="text-suave">{l.nombre}</p>
      </div>
      {nota && <Aviso tipo="cuidado"><strong>Qué corregir:</strong> {nota}</Aviso>}
      {errores.length > 0 && <Aviso tipo="error"><ul className="list-disc pl-5">{errores.map((e) => <li key={e}>{e}</li>)}</ul></Aviso>}

      <fieldset className="space-y-2">
        <legend className="mb-2 text-lg font-bold">¿Cuál es el tema?</legend>
        {l.categorias.map((x) => (
          <label key={x.codigo} className="flex cursor-pointer gap-3 border border-linea p-3 has-checked:border-anil-5 has-checked:bg-anil-0 has-focus-visible:outline-3 has-focus-visible:outline-maiz">
            <input type="radio" name="tema" checked={categoria === x.codigo} onChange={() => setCategoria(x.codigo)} className="mt-1.5 accent-anil-5" />
            <span><span className="font-semibold">{x.nombre}</span><span className="block text-sm text-suave">{x.ayuda}</span></span>
          </label>
        ))}
      </fieldset>
      {c?.sensible && <Aviso tipo="cuidado">Este tema se cuida más: no pide ubicación ni foto, lo revisan dos personas y se publica como máximo por municipio. No escriba nombres, cargos ni detalles que permitan saber quién lo contó.</Aviso>}

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-lg font-bold">¿Dónde ocurre?</legend>
        <Campo etiqueta="Departamento">{(p) => (
          <select {...p} value={departamento} onChange={(e) => { setDepartamento(e.target.value); setMunicipio(''); setDistrito('') }}>
            <option value="">Elija</option>{hijos('SV').map((t) => <option key={t.codigo} value={t.codigo}>{t.nombre}</option>)}
          </select>)}</Campo>
        <Campo etiqueta="Municipio">{(p) => (
          <select {...p} value={municipio} disabled={!departamento} onChange={(e) => { setMunicipio(e.target.value); setDistrito('') }}>
            <option value="">Elija</option>{hijos(departamento).map((t) => <option key={t.codigo} value={t.codigo}>{t.nombre}</option>)}
          </select>)}</Campo>
        <Campo etiqueta="Distrito (opcional)">{(p) => (
          <select {...p} value={distrito} disabled={!municipio} onChange={(e) => setDistrito(e.target.value)}>
            <option value="">No indicar</option>{hijos(municipio).map((t) => <option key={t.codigo} value={t.codigo}>{t.nombre}</option>)}
          </select>)}</Campo>
        {municipio && <p className="text-sm text-suave sm:col-span-3">Se guardará: {nombreZona(distrito || municipio)}</p>}
      </fieldset>

      <Opciones nombre="desde" leyenda="¿Desde cuándo ocurre?" valores={DESDE} valor={desde} cambiar={setDesde} />
      <Opciones nombre="hogares" leyenda="¿A cuántos hogares afecta?" valores={HOGARES} valor={hogares} cambiar={setHogares} />
      <Opciones nombre="gestion" leyenda="¿Ya se gestionó ante alguna institución?" valores={GESTION_PREVIA} valor={gestion} cambiar={setGestion} />

      <div>
        <Campo etiqueta="Describa el problema" ayuda="Qué pasa y cómo afecta. No escriba nombres, teléfonos ni direcciones.">
          {(p) => <textarea {...p} rows={6} maxLength={1500} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />}</Campo>
        <p className="mt-1 text-right text-sm text-suave">{descripcion.length} de 1,500</p>
        {dato && <Aviso tipo="error">Parece que escribió {dato}. Quítelo para poder guardar.</Aviso>}
        {!dato && nombre && <Aviso tipo="cuidado">¿«{nombre}» es una persona? Es mejor no nombrarla.</Aviso>}
      </div>

      {l.preguntas.map((p) => <CampoPregunta key={p.id} p={p} valor={respuestas[p.id]} cambiar={(v) => setRespuestas((r) => ({ ...r, [p.id]: v }))} />)}

      {c && !c.sensible && (
        <fieldset className="space-y-4">
          <legend className="mb-2 text-lg font-bold">Ayudas opcionales</legend>
          <div>
            <button type="button" className="boton-normal" onClick={punto ? () => { setPunto(undefined); setMensajePunto('') } : ubicar}>{punto ? 'Quitar ubicación' : 'Agregar mi ubicación actual'}</button>
            <p role="status" className="mt-1 text-sm text-suave">{mensajePunto || 'Hágalo solo si está en el lugar del problema, no en su casa.'}</p>
          </div>
          <div>
            <Campo etiqueta="Foto del problema" ayuda="Sin personas, placas ni casas reconocibles. No se publica: solo la ve su organización.">
              {(p) => <input {...p} type="file" accept="image/*" onChange={(e) => {
                const f = e.target.files?.[0]
                setFoto(undefined)
                if (!f) return setMensajeFoto('')
                setMensajeFoto('Preparando…')
                prepararFoto(f).then((x) => { setFoto(x); setMensajeFoto('Foto lista, sin fecha ni ubicación ocultas.') }, () => setMensajeFoto('No se pudo usar esa foto. Pruebe con otra.'))
              }} />}</Campo>
            <p role="status" className="mt-1 text-sm text-suave">{mensajeFoto}</p>
            {foto && <img src={`data:image/jpeg;base64,${foto}`} alt="Foto que se enviará" className="mt-2 max-h-64" />}
          </div>
        </fieldset>
      )}

      <div className="flex flex-wrap gap-3 border-t border-linea pt-5">
        <button className="boton-principal" disabled={guardando || Boolean(dato)}>{guardando ? 'Guardando…' : 'Guardar y enviar'}</button>
        <button type="button" className="boton-normal" onClick={cancelar}>Cancelar</button>
      </div>
    </form>
  )
}

function CampoPregunta({ p, valor, cambiar }: { p: Pregunta; valor: unknown; cambiar: (v: unknown) => void }) {
  const etiqueta = p.obligatoria ? p.texto : `${p.texto} (opcional)`
  if (p.tipo === 'texto') return <Campo etiqueta={etiqueta}>{(x) => <textarea {...x} rows={3} maxLength={500} value={(valor as string) ?? ''} onChange={(e) => cambiar(e.target.value)} />}</Campo>
  if (p.tipo === 'numero') return <Campo etiqueta={etiqueta}>{(x) => <input {...x} type="number" inputMode="decimal" step="any" value={(valor as number) ?? ''} onChange={(e) => cambiar(e.target.value === '' ? undefined : Number(e.target.value))} />}</Campo>
  if (p.tipo === 'si_no') return <Opciones nombre={p.id} leyenda={etiqueta} valores={{ si: 'Sí', no: 'No' }} valor={valor === undefined ? '' : valor ? 'si' : 'no'} cambiar={(v) => cambiar(v === 'si')} />
  if (p.tipo === 'opcion') return <Opciones nombre={p.id} leyenda={etiqueta} valores={Object.fromEntries(p.opciones!.map((o) => [o, o]))} valor={(valor as string) ?? ''} cambiar={cambiar} />
  const elegidas = (valor as string[] | undefined) ?? []
  return (
    <fieldset>
      <legend className="mb-1.5 font-semibold">{etiqueta}</legend>
      <div className="flex flex-wrap gap-2">
        {p.opciones!.map((o) => (
          <label key={o} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-suave px-3 has-checked:border-anil-5 has-checked:bg-anil-0">
            <input type="checkbox" checked={elegidas.includes(o)} onChange={(e) => cambiar(e.target.checked ? [...elegidas, o] : elegidas.filter((x) => x !== o))} className="accent-anil-5" />{o}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
