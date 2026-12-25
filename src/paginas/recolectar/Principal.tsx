import { useCallback, useEffect, useRef, useState } from 'react'
import { Aviso, Campo, fechaCorta, useAccion } from '../../componentes/ui.tsx'
import { borrarTodo } from '../../lib/boveda.ts'
import { ErrorServidor, llamar, type Cliente } from '../../lib/clientes.ts'
import { sincronizar, type DatosReporte, type ReporteLocal, type Servidor } from '../../lib/cola.ts'
import { crearFolio, leerCodigo } from '../../lib/folio.ts'
import { ESTADO, type EstadoReporte, type Trabajo } from '../../lib/tipos.ts'
import { Formulario } from './Formulario.tsx'
import type { Abierta } from './Recolectar.tsx'

type Editando = { levantamiento: string; folio?: string; inicial?: Partial<DatosReporte>; nota?: string | null; correccion: boolean }

export function Principal({ boveda, cliente, cerrar }: Abierta & { cerrar: () => void }) {
  const [trabajo, setTrabajo] = useState<Trabajo>()
  const [reportes, setReportes] = useState<ReporteLocal[]>([])
  const [editando, setEditando] = useState<Editando>()
  const [aviso, setAviso] = useState<{ tipo: 'dato' | 'error' | 'bien' | 'cuidado'; texto: string }>()
  const [ocupado, setOcupado] = useState(false)
  const [cargado, setCargado] = useState(false)
  const lista = useRef<ReporteLocal[]>([])
  const enCurso = useRef(false)

  const guardar = useCallback(async (l: ReporteLocal[]) => { lista.current = l; setReportes(l); await boveda.escribir('reportes', l) }, [boveda])

  const actualizar = useCallback(async () => {
    if (enCurso.current) return
    enCurso.current = true
    setOcupado(true)
    try {
      const nuevo = await llamar<Trabajo>(cliente, 'mi_trabajo')
      setTrabajo(nuevo)
      await boveda.escribir('trabajo', nuevo)
      const servidor: Servidor = {
        enviar: (d, correccion) => llamar(cliente, correccion ? 'corregir_reporte' : 'enviar_reporte', { p: d }).then(() => null, (e: ErrorServidor) => ({ message: e.message, hint: e.pista })),
        consultar: (f) => llamar<Awaited<ReturnType<Servidor['consultar']>>>(cliente, 'consultar_folios', { p_folios: f }).catch(() => null),
      }
      const antes = lista.current
      const despues = await sincronizar(antes, servidor, async (l) => {
        // Conserva lo que se haya agregado mientras se enviaba.
        const nuevos = lista.current.filter((r) => !l.some((x) => x.folio === r.folio))
        await guardar([...l, ...nuevos])
      })
      const quedan = despues.filter((r) => r.datos && !r.error).length
      setAviso(quedan ? { tipo: 'cuidado', texto: 'Sin señal suficiente. Los reportes pendientes se enviarán después.' } : undefined)
    } catch (e) {
      const pista = e instanceof ErrorServidor ? e.pista : null
      setAviso(pista === 'sin_sesion'
        ? { tipo: 'error', texto: 'Su acceso fue dado de baja. Puede borrar todo de este teléfono.' }
        : { tipo: 'cuidado', texto: 'Sin señal. Puede seguir trabajando: los reportes se guardan cifrados y se envían después.' })
    } finally {
      enCurso.current = false
      setOcupado(false)
    }
  }, [boveda, cliente, guardar])

  useEffect(() => {
    void (async () => {
      const [t, r] = await Promise.all([boveda.leer<Trabajo>('trabajo'), boveda.leer<ReporteLocal[]>('reportes')])
      setTrabajo(t)
      lista.current = r ?? []
      setReportes(lista.current)
      setCargado(true)
      void actualizar()
    })()
    const volver = () => void actualizar()
    addEventListener('online', volver)
    return () => removeEventListener('online', volver)
  }, [boveda, actualizar])

  const salirYa = () => { cerrar(); location.replace('https://es.wikipedia.org/') }

  const terminar = async (datos: DatosReporte, titulo: string) => {
    const e = editando!
    const folio = e.folio ?? crearFolio()
    const nuevo: ReporteLocal = { folio, titulo, fecha: new Date().toLocaleDateString('sv-SE'), correccion: e.correccion, datos }
    await guardar([...lista.current.filter((r) => r.folio !== folio), nuevo])
    setEditando(undefined)
    scrollTo(0, 0)
    await actualizar()
  }

  const corregir = async (r: ReporteLocal) => {
    if (r.datos) return setEditando({ levantamiento: r.datos.levantamiento, folio: r.folio, inicial: r.datos, nota: r.error, correccion: r.correccion })
    try {
      const d = await llamar<DatosReporte & { nota: string }>(cliente, 'recuperar_devuelto', { p_folio: r.folio })
      setEditando({ levantamiento: d.levantamiento, folio: r.folio, inicial: d, nota: d.nota, correccion: true })
    } catch (e) { setAviso({ tipo: 'error', texto: (e as Error).message }) }
  }

  if (!cargado) return null
  const barra = (
    <div className="border-b border-linea bg-fondo">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-2">
        <button type="button" className="boton-peligro" onClick={salirYa}>Salir ya</button>
        <button type="button" className="boton-normal" onClick={cerrar}>Cerrar con clave</button>
      </div>
    </div>
  )

  const l = trabajo?.levantamientos.find((x) => x.id === editando?.levantamiento)
  if (editando && l) return <>{barra}<Formulario levantamiento={l} aviso={trabajo!.aviso} inicial={editando.inicial} nota={editando.nota} guardar={terminar} cancelar={() => setEditando(undefined)} /></>

  const texto = (r: ReporteLocal): [string, string] =>
    r.error ? ['Hay que corregirlo', 'text-alerta'] : r.datos ? ['Guardado, falta enviar', 'text-suave'] : [ESTADO[r.estado as EstadoReporte], r.estado === 'devuelto' ? 'text-alerta' : r.estado === 'publicado' ? 'text-izote' : 'text-suave']

  return (
    <>
      {barra}
      <div className="mx-auto max-w-2xl px-4 py-6">
        <h1>Recolectar</h1>
        {aviso && <div className="mt-4"><Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso></div>}
        {trabajo && trabajo.levantamientos.length === 0 && <p className="mt-6 text-suave">Su organización todavía no le ha asignado un levantamiento. Pregúntele y toque «Actualizar».</p>}
        <ul className="mt-6 space-y-3">
          {trabajo?.levantamientos.map((x) => (
            <li key={x.id} className="border border-linea bg-fondo p-4">
              <h2>{x.nombre}</h2>
              <p className="text-sm text-suave">{x.organizacion}</p>
              {x.descripcion && <p className="mt-2">{x.descripcion}</p>}
              <button type="button" className="boton-principal mt-4 w-full sm:w-auto" onClick={() => { setEditando({ levantamiento: x.id, correccion: false }); scrollTo(0, 0) }}>Nuevo reporte</button>
            </li>
          ))}
        </ul>

        <div className="mt-10 flex items-center justify-between gap-4 border-b-2 border-tinta pb-2">
          <h2>Mis reportes</h2>
          <button type="button" className="boton-normal" onClick={() => void actualizar()} disabled={ocupado}>{ocupado ? 'Actualizando…' : 'Actualizar'}</button>
        </div>
        {reportes.length === 0 && <p className="py-5 text-suave">Aquí verá en qué estado va cada reporte. El contenido se borra del teléfono al enviarlo.</p>}
        <ul>
          {reportes.toReversed().map((r) => {
            const [estado, color] = texto(r)
            return (
              <li key={r.folio} className="border-b border-linea py-3">
                <div className="flex items-start justify-between gap-3">
                  <div><p className="font-semibold">{r.titulo}</p><p className="text-sm text-suave">{fechaCorta(r.fecha)}</p></div>
                  <p className={`text-right font-semibold ${color}`}>{estado}</p>
                </div>
                {(r.error || r.nota) && <p className="mt-1">{r.error ?? r.nota}</p>}
                {(r.error || r.estado === 'devuelto') && <button type="button" className="boton-normal mt-2" onClick={() => void corregir(r)}>Corregir</button>}
              </li>
            )
          })}
        </ul>

        <OtraInvitacion cliente={cliente} listo={() => void actualizar()} />
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer py-2 font-semibold">Borrar todo de este teléfono</summary>
          <p className="my-2">Se borran la sesión, los folios y lo que no haya enviado. Para volver necesitará otra invitación.</p>
          <button type="button" className="boton-peligro" onClick={() => { boveda.cerrar(); void borrarTodo().then(() => location.replace('/')) }}>Sí, borrar todo</button>
        </details>
      </div>
    </>
  )
}

function OtraInvitacion({ cliente, listo }: { cliente: Cliente; listo: () => void }) {
  const [codigo, setCodigo] = useState('')
  const [bien, setBien] = useState('')
  const { ocupado, error, hacer } = useAccion()
  return (
    <details className="mt-12 text-sm">
      <summary className="cursor-pointer py-2 font-semibold">Usar otra invitación</summary>
      <form className="mt-2 space-y-3 text-base" onSubmit={(e) => { e.preventDefault(); setBien(''); void hacer(async () => {
        const limpio = leerCodigo(codigo)
        if (!limpio) throw new Error('El código tiene 20 letras y números. Revise que esté completo.')
        const r = await llamar<{ ok: boolean; motivo?: string; organizacion?: string }>(cliente, 'canjear_invitacion', { p_codigo: limpio })
        if (!r.ok) throw new Error(r.motivo)
        setCodigo(''); setBien(`Ahora también recolecta para ${r.organizacion}.`); listo()
      }) }}>
        <Campo etiqueta="Código de la otra organización">{(p) => <input {...p} required value={codigo} onChange={(e) => setCodigo(e.target.value)} autoComplete="off" />}</Campo>
        {error && <Aviso tipo="error">{error}</Aviso>}{bien && <Aviso tipo="bien">{bien}</Aviso>}
        <button className="boton-normal" disabled={ocupado}>Usar invitación</button>
      </form>
    </details>
  )
}
