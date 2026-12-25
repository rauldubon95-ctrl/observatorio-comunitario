import { useState, type FormEvent } from 'react'
import { Aviso, Campo, useAccion, useCarga } from '../../componentes/ui.tsx'
import { llamar, type Cliente } from '../../lib/clientes.ts'
import { consultar } from '../../lib/publico.ts'
import type { Categoria, Levantamiento, Pregunta, Rol } from '../../lib/tipos.ts'

const TIPOS: Record<Pregunta['tipo'], string> = { texto: 'Texto corto', numero: 'Número', si_no: 'Sí o no', opcion: 'Elegir una', varias: 'Elegir varias' }
type Miembro = { id: string; rol: Rol; etiqueta: string }

export function Levantamientos({ c, organizacion, admin }: { c: Cliente; organizacion: string; admin: boolean }) {
  const { datos, error, recargar } = useCarga(async () => {
    const [l, categorias, equipo] = await Promise.all([
      llamar<Levantamiento[]>(c, 'levantamientos', { p_organizacion: organizacion }), consultar<Categoria[]>('categorias'),
      admin ? llamar<{ miembros: Miembro[] }>(c, 'equipo', { p_organizacion: organizacion }) : { miembros: [] }])
    return { l, categorias, recolectores: equipo.miembros.filter((m) => m.rol === 'recolector') }
  }, [organizacion])
  const [editando, setEditando] = useState<Partial<Levantamiento>>()

  if (editando && datos) return <Editor c={c} organizacion={organizacion} inicial={editando} categorias={datos.categorias} recolectores={datos.recolectores} cerrar={() => { setEditando(undefined); recargar() }} />
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>Levantamientos</h2>
        {admin && <button type="button" className="boton-principal" onClick={() => setEditando({})}>Nuevo levantamiento</button>}
      </div>
      <p className="texto mt-1 text-suave">Un levantamiento es un formulario: qué temas acepta, qué preguntas agrega y quién lo llena.</p>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {datos && !datos.l.length && <p className="py-6 text-suave">Aún no hay levantamientos. Cree uno para que su equipo pueda empezar.</p>}
      <ul className="mt-3">
        {datos?.l.map((l) => (
          <li key={l.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-linea py-4">
            <div>
              <h3>{l.nombre}{!l.activo && ' (cerrado)'}</h3>
              <p className="text-sm text-suave">{l.categorias.length} temas, {l.preguntas.length} preguntas propias, {l.reportes} reportes. {l.asignados.length ? `Asignado a ${l.asignados.length}.` : 'Abierto a todo el equipo que recolecta.'}</p>
            </div>
            {admin && <button type="button" className="boton-normal" onClick={() => setEditando(l)}>Editar</button>}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Editor({ c, organizacion, inicial, categorias, recolectores, cerrar }: { c: Cliente; organizacion: string; inicial: Partial<Levantamiento>; categorias: Categoria[]; recolectores: Miembro[]; cerrar: () => void }) {
  const [f, setF] = useState({ nombre: '', descripcion: '', categorias: [] as string[], preguntas: [] as Pregunta[], activo: true, asignados: [] as string[], ...inicial })
  const { ocupado, error, hacer } = useAccion()
  const alternar = (campo: 'categorias' | 'asignados', v: string) => setF({ ...f, [campo]: f[campo].includes(v) ? f[campo].filter((x) => x !== v) : [...f[campo], v] })
  const pregunta = (i: number, x: Partial<Pregunta>) => setF({ ...f, preguntas: f.preguntas.map((p, j) => (j === i ? { ...p, ...x } : p)) })
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void hacer(async () => {
      const preguntas = f.preguntas.map((p) => ({ ...p, opciones: p.tipo === 'opcion' || p.tipo === 'varias' ? (p.opciones ?? []).map((o) => o.trim()).filter(Boolean) : undefined }))
      await llamar(c, 'guardar_levantamiento', { p_organizacion: organizacion, p: { id: inicial.id, nombre: f.nombre, descripcion: f.descripcion, categorias: f.categorias, preguntas, activo: f.activo, asignados: f.asignados } })
      cerrar()
    })
  }
  const marca = 'flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-suave px-3 has-checked:border-anil-5 has-checked:bg-anil-0'
  return (
    <form onSubmit={enviar} className="max-w-3xl space-y-7">
      <h2>{inicial.id ? 'Editar levantamiento' : 'Nuevo levantamiento'}</h2>
      <Campo etiqueta="Nombre">{(p) => <input {...p} required minLength={3} maxLength={120} value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />}</Campo>
      <Campo etiqueta="Indicaciones para el equipo (opcional)">{(p) => <textarea {...p} rows={2} maxLength={600} value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} />}</Campo>
      <fieldset>
        <legend className="mb-2 font-semibold">Temas que acepta</legend>
        <div className="flex flex-wrap gap-2">
          {categorias.map((x) => <label key={x.codigo} className={marca}><input type="checkbox" className="accent-anil-5" checked={f.categorias.includes(x.codigo)} onChange={() => alternar('categorias', x.codigo)} />{x.nombre}{x.sensible && <span className="text-sm text-alerta">sensible</span>}</label>)}
        </div>
      </fieldset>
      <fieldset className="space-y-4">
        <legend className="mb-1 font-semibold">Preguntas propias</legend>
        <p className="text-sm text-suave">Se agregan a las que siempre se hacen: tema, zona, desde cuándo, hogares, gestión y descripción. No pueden pedir datos personales.</p>
        {f.preguntas.map((p, i) => (
          <div key={p.id} className="space-y-3 border border-linea bg-fondo p-4">
            <Campo etiqueta={`Pregunta ${i + 1}`}>{(x) => <input {...x} required minLength={3} maxLength={200} value={p.texto} onChange={(e) => pregunta(i, { texto: e.target.value })} />}</Campo>
            <div className="flex flex-wrap items-end gap-4">
              <Campo etiqueta="Tipo de respuesta">{(x) => <select {...x} value={p.tipo} onChange={(e) => pregunta(i, { tipo: e.target.value as Pregunta['tipo'] })}>{Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Campo>
              <label className={marca}><input type="checkbox" className="accent-anil-5" checked={p.obligatoria ?? false} onChange={(e) => pregunta(i, { obligatoria: e.target.checked })} />Obligatoria</label>
              <button type="button" className="boton-peligro" onClick={() => setF({ ...f, preguntas: f.preguntas.filter((_, j) => j !== i) })}>Quitar</button>
            </div>
            {(p.tipo === 'opcion' || p.tipo === 'varias') && <Campo etiqueta="Opciones, una por línea">{(x) => <textarea {...x} rows={4} value={(p.opciones ?? []).join('\n')} onChange={(e) => pregunta(i, { opciones: e.target.value.split('\n') })} />}</Campo>}
          </div>
        ))}
        {f.preguntas.length < 30 && <button type="button" className="boton-normal" onClick={() => setF({ ...f, preguntas: [...f.preguntas, { id: `p_${crypto.randomUUID().slice(0, 8)}`, texto: '', tipo: 'texto' }] })}>Agregar pregunta</button>}
      </fieldset>
      {recolectores.length > 0 && (
        <fieldset>
          <legend className="mb-1 font-semibold">Quién lo llena</legend>
          <p className="mb-2 text-sm text-suave">Si no marca a nadie, lo ve todo el equipo que recolecta.</p>
          <div className="flex flex-wrap gap-2">{recolectores.map((m) => <label key={m.id} className={marca}><input type="checkbox" className="accent-anil-5" checked={f.asignados.includes(m.id)} onChange={() => alternar('asignados', m.id)} />{m.etiqueta}</label>)}</div>
        </fieldset>
      )}
      {inicial.id && <label className={`${marca} w-fit`}><input type="checkbox" className="accent-anil-5" checked={f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} />Recibe reportes nuevos</label>}
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex gap-3"><button className="boton-principal" disabled={ocupado}>Guardar levantamiento</button><button type="button" className="boton-normal" onClick={cerrar}>Cancelar</button></div>
    </form>
  )
}
