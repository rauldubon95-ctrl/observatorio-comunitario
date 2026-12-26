import { useState } from 'react'
import { Aviso, Campo, fechaCorta, useAccion, useCarga } from '../../componentes/ui.tsx'
import { llamar, type Cliente } from '../../lib/clientes.ts'
import { aCsv, descargar } from '../../lib/csv.ts'
import { consultar } from '../../lib/publico.ts'
import { posibleNombre } from '../../lib/privacidad.ts'
import { nombreZona, ruta } from '../../lib/territorio.ts'
import { DESDE, GESTION, GESTION_PREVIA, HOGARES, type Categoria, type Pregunta } from '../../lib/tipos.ts'

type Fila = { id: string; categoria: string; sensible: boolean; territorio: string; recibido: string; hogares: string; extracto: string; con_foto: boolean; aprobaciones: number; requeridas: number; revisado_por_mi: boolean; codigo: string | null }
type Detalle = {
  id: string; categoria: string; territorio: string; desde: string; hogares: string; gestion_previa: string; descripcion: string; respuestas: Record<string, unknown>
  latitud: number | null; longitud: number | null; foto: string | null; estado: string; recibido: string; sensible: boolean; detalle_maximo: number; requeridas: number; ronda: number
  propuesta_resumen: string | null; propuesta_territorio: string | null; levantamiento: string; preguntas: Pregunta[]; codigo: string | null
  revisiones: { nombre: string; decision: string; nota: string | null; ronda: number; mia: boolean }[]
}

export function Revisar({ c, organizacion, estado, admin }: { c: Cliente; organizacion: string; estado: 'recibido' | 'publicado'; admin: boolean }) {
  const { datos, error, recargar } = useCarga(() => Promise.all([llamar<Fila[]>(c, 'bandeja', { p_organizacion: organizacion, p_estado: estado }), consultar<Categoria[]>('categorias')]), [organizacion, estado])
  const [abierto, setAbierto] = useState<string>()
  const [mensaje, setMensaje] = useState('')
  const exportar = useAccion()
  const [filas = [], categorias = []] = datos ?? []
  const nombre = (x: string) => categorias.find((y) => y.codigo === x)?.nombre ?? x
  const listo = (m: string) => { setMensaje(m); setAbierto(undefined); recargar(); scrollTo(0, 0) }

  if (abierto) return <Reporte c={c} id={abierto} nombre={nombre} admin={admin} volver={() => setAbierto(undefined)} listo={listo} />
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>{estado === 'recibido' ? 'Reportes por revisar' : 'Reportes publicados'}</h2>
        <div className="flex flex-wrap gap-2">
        <button type="button" className="boton-normal" onClick={() => { setMensaje(''); recargar() }}>Actualizar</button>
        {admin && estado === 'publicado' && (
          <button type="button" className="boton-normal" disabled={exportar.ocupado} onClick={() => void exportar.hacer(async () => {
            const r = await llamar<Record<string, unknown>[]>(c, 'exportar_reportes', { p_organizacion: organizacion })
            descargar('reportes-internos.csv', aCsv(r.map((f) => ({ ...f, categoria: nombre(f.categoria as string), territorio: nombreZona(f.territorio as string) }))))
          })}>Descargar todos los reportes (CSV interno)</button>
        )}
        </div>
      </div>
      {mensaje && <div className="mt-4"><Aviso tipo="bien">{mensaje}</Aviso></div>}
      {(error || exportar.error) && <div className="mt-4"><Aviso tipo="error">{error ?? exportar.error}</Aviso></div>}
      {datos && !filas.length && <p className="py-6 text-suave">{estado === 'recibido' ? 'No hay reportes pendientes. Cuando su equipo envíe uno, aparecerá aquí.' : 'Todavía no se ha publicado ningún reporte.'}</p>}
      <ul className="mt-3">
        {filas.map((f) => (
          <li key={f.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-linea py-4">
            <div className="max-w-[70ch]">
              <p className="text-sm text-suave">{nombreZona(f.territorio)}, {fechaCorta(f.recibido)}</p>
              <h3>{nombre(f.categoria)}</h3>
              <p className="mt-0.5">{f.extracto}{f.extracto.length === 160 && '…'}</p>
              {f.requeridas > 1 && estado === 'recibido' && <p className="mt-1 text-sm font-semibold">Aprobaciones: {f.aprobaciones} de {f.requeridas}{f.revisado_por_mi && '. Usted ya lo revisó; falta otra persona.'}</p>}
              {f.codigo && <p className="mt-1 text-sm text-suave">{f.codigo}</p>}
            </div>
            <button type="button" className="boton-normal" onClick={() => { setMensaje(''); setAbierto(f.id) }}>{estado === 'recibido' ? 'Revisar' : 'Abrir'}</button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Reporte({ c, id, nombre, admin, volver, listo }: { c: Cliente; id: string; nombre: (x: string) => string; admin: boolean; volver: () => void; listo: (m: string) => void }) {
  const { datos: r, error } = useCarga(() => llamar<Detalle>(c, 'ver_reporte', { p_id: id }), [id])
  return (
    <section>
      <button type="button" className="boton-normal" onClick={volver}>Volver a la lista</button>
      {error && <div className="mt-4"><Aviso tipo="error">{error}</Aviso></div>}
      {r && (
        <div className="mt-5 grid gap-10 lg:grid-cols-2">
          <div>
            <h2>{nombre(r.categoria)}</h2>
            <p className="text-suave">{r.levantamiento}. Recibido el {fechaCorta(r.recibido)}.</p>
            <dl className="mt-4 [&_dd]:mb-3 [&_dt]:text-sm [&_dt]:text-suave">
              <dt>Lugar</dt><dd>{nombreZona(r.territorio)}{r.latitud !== null && ` (${r.latitud}, ${r.longitud})`}</dd>
              <dt>Desde cuándo</dt><dd>{DESDE[r.desde]}</dd>
              <dt>Alcance</dt><dd>{HOGARES[r.hogares]}</dd>
              <dt>¿Ya se gestionó?</dt><dd>{GESTION_PREVIA[r.gestion_previa]}</dd>
              <dt>Descripción</dt><dd className="whitespace-pre-line">{r.descripcion}</dd>
              {r.preguntas.filter((p) => p.id in r.respuestas).map((p) => {
                const v = r.respuestas[p.id]
                return <div key={p.id}><dt>{p.texto}</dt><dd>{typeof v === 'boolean' ? (v ? 'Sí' : 'No') : Array.isArray(v) ? v.join(', ') : String(v)}</dd></div>
              })}
            </dl>
            {r.foto && <figure><img src={`data:image/jpeg;base64,${r.foto}`} alt="Foto adjunta al reporte" className="max-h-96" /><figcaption className="mt-1 text-sm text-suave">La foto es solo para revisar. No se publica.</figcaption></figure>}
            {r.revisiones.length > 0 && <><h3 className="mt-6">Revisiones</h3><ul className="mt-1">{r.revisiones.map((x, i) => <li key={i} className="border-b border-linea py-2">{x.nombre} {({ aprueba: 'aprobó', devuelve: 'devolvió', rechaza: 'rechazó' } as Record<string, string>)[x.decision]} (vuelta {x.ronda}){x.nota && `: ${x.nota}`}</li>)}</ul></>}
          </div>
          {r.estado === 'recibido' && <Decidir c={c} r={r} listo={listo} />}
          {r.estado === 'publicado' && r.codigo && <Seguimiento c={c} codigo={r.codigo} admin={admin} listo={listo} />}
        </div>
      )}
    </section>
  )
}

function Decidir({ c, r, listo }: { c: Cliente; r: Detalle; listo: (m: string) => void }) {
  const zonas = ruta(r.territorio).filter((t) => t.nivel >= 1 && t.nivel <= r.detalle_maximo)
  const [resumen, setResumen] = useState(r.propuesta_resumen ?? '')
  const [zona, setZona] = useState(r.propuesta_territorio ?? zonas.at(-1)!.codigo)
  const [nota, setNota] = useState('')
  const { ocupado, error, hacer } = useAccion()
  const yaAprobe = r.revisiones.some((x) => x.mia && x.decision === 'aprueba' && x.ronda === r.ronda)
  const cambio = r.propuesta_resumen !== null && (resumen.trim() !== r.propuesta_resumen || zona !== r.propuesta_territorio)
  const nombre = posibleNombre(resumen)

  const aprobar = () => void hacer(async () => {
    const x = await llamar<{ publicado: boolean; codigo?: string; faltan?: number }>(c, 'aprobar_reporte', { p_id: r.id, p_resumen: resumen, p_territorio: zona })
    listo(x.publicado ? `Publicado con el código ${x.codigo}.` : 'Aprobación guardada. Falta que otra persona del equipo lo apruebe.')
  })
  const decidir = (decision: 'devuelve' | 'rechaza') => void hacer(async () => {
    await llamar(c, 'decidir_reporte', { p_id: r.id, p_decision: decision, p_nota: nota })
    listo(decision === 'devuelve' ? 'Reporte devuelto con su nota.' : 'Reporte rechazado.')
  })

  return (
    <div className="space-y-8">
      <div className="space-y-4 border border-linea bg-fondo p-5">
        <h2>Lo que verá el público</h2>
        {r.sensible && <Aviso tipo="cuidado">Tema sensible. Necesita {r.requeridas} aprobaciones del mismo texto. Escriba hechos, no acusaciones, y quite todo lo que permita saber quién lo contó.</Aviso>}
        <Campo etiqueta="Resumen público" ayuda="Escríbalo usted; no copie la descripción. Sin nombres, cargos, caseríos ni fechas exactas.">
          {(p) => <textarea {...p} rows={5} maxLength={600} value={resumen} onChange={(e) => setResumen(e.target.value)} />}</Campo>
        {nombre && <Aviso tipo="cuidado">¿«{nombre}» es una persona? No debe publicarse.</Aviso>}
        <Campo etiqueta="Zona que se mostrará" ayuda="Si la comunidad es pequeña y se puede reconocer, elija una zona mayor.">
          {(p) => <select {...p} value={zona} onChange={(e) => setZona(e.target.value)}>{zonas.map((t) => <option key={t.codigo} value={t.codigo}>{nombreZona(t.codigo)}</option>)}</select>}</Campo>
        {cambio && <Aviso tipo="cuidado">Si cambia el texto o la zona, quienes ya aprobaron tendrán que aprobar otra vez.</Aviso>}
        <button type="button" className="boton-principal w-full" disabled={ocupado || resumen.trim().length < 20 || (yaAprobe && !cambio)} onClick={aprobar}>
          {yaAprobe && !cambio ? 'Usted ya aprobó este texto' : r.requeridas > 1 ? 'Aprobar' : 'Aprobar y publicar'}</button>
      </div>
      <div className="space-y-4">
        <h2>Si no se puede publicar</h2>
        <Campo etiqueta="Nota para quien lo recolectó">{(p) => <textarea {...p} rows={3} maxLength={600} value={nota} onChange={(e) => setNota(e.target.value)} />}</Campo>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="boton-normal" disabled={ocupado || nota.trim().length < 5} onClick={() => decidir('devuelve')}>Devolver para corregir</button>
          <button type="button" className="boton-peligro" disabled={ocupado || nota.trim().length < 5} onClick={() => decidir('rechaza')}>Rechazar</button>
        </div>
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
    </div>
  )
}

function Seguimiento({ c, codigo, admin, listo }: { c: Cliente; codigo: string; admin: boolean; listo: (m: string) => void }) {
  const [g, setG] = useState({ institucion: '', fecha: '', resultado: 'enviada', nota: '' })
  const [motivo, setMotivo] = useState('')
  const { ocupado, error, hacer } = useAccion()
  return (
    <div className="space-y-8">
      <form className="space-y-4 border border-linea bg-fondo p-5" onSubmit={(e) => { e.preventDefault(); void hacer(async () => {
        await llamar(c, 'agregar_gestion', { p_codigo: codigo, p_institucion: g.institucion, p_fecha: g.fecha, p_resultado: g.resultado, p_nota: g.nota })
        listo('Gestión agregada. Ya se ve en la publicación.')
      }) }}>
        <h2>Agregar gestión a {codigo}</h2>
        <p className="text-sm text-suave">Esto es público. Nombre instituciones, no funcionarios. Si el mapa muestra solo el departamento, no escriba aquí el lugar.</p>
        <Campo etiqueta="Institución">{(p) => <input {...p} required minLength={3} maxLength={160} value={g.institucion} onChange={(e) => setG({ ...g, institucion: e.target.value })} />}</Campo>
        <Campo etiqueta="Fecha">{(p) => <input {...p} type="date" required max={new Date().toLocaleDateString('sv-SE')} value={g.fecha} onChange={(e) => setG({ ...g, fecha: e.target.value })} />}</Campo>
        <Campo etiqueta="Resultado">{(p) => <select {...p} value={g.resultado} onChange={(e) => setG({ ...g, resultado: e.target.value })}>{Object.entries(GESTION).filter(([k]) => k !== 'sin_gestion').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Campo>
        <Campo etiqueta="Nota (opcional)">{(p) => <textarea {...p} rows={2} maxLength={400} value={g.nota} onChange={(e) => setG({ ...g, nota: e.target.value })} />}</Campo>
        <button className="boton-principal" disabled={ocupado}>Agregar gestión</button>
      </form>
      {admin && (
        <div className="space-y-4">
          <h2>Retirar del mapa</h2>
          <Campo etiqueta="Motivo">{(p) => <input {...p} maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
          <button type="button" className="boton-peligro" disabled={ocupado || motivo.trim().length < 5} onClick={() => void hacer(async () => { await llamar(c, 'retirar_publicacion', { p_codigo: codigo, p_motivo: motivo }); listo('Publicación retirada.') })}>Retirar publicación</button>
        </div>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
    </div>
  )
}
