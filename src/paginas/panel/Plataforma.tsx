import { useState, type FormEvent } from 'react'
import { Aviso, Campo, fechaCorta, useAccion, useCarga } from '../../componentes/ui.tsx'
import { llamar, type Cliente } from '../../lib/clientes.ts'
import { Invitar } from './Equipo.tsx'

type Organizacion = { id: string; nombre: string; tipo: string; correo: string; activa: boolean; administradores: number; publicados: number }
const TIPOS: Record<string, string> = { ong: 'ONG', adesco: 'ADESCO', universidad: 'Universidad', otra: 'Otra', colaborar: 'Quiere colaborar' }

export function Organizaciones({ c }: { c: Cliente }) {
  const { datos, error, recargar } = useCarga(() => llamar<Organizacion[]>(c, 'organizaciones'), [])
  const [f, setF] = useState({ nombre: '', tipo: 'ong', correo: '' })
  const [invitando, setInvitando] = useState<string>(), [invitadas, setInvitadas] = useState(0)
  const accion = useAccion()
  const crear = (e: FormEvent) => {
    e.preventDefault()
    void accion.hacer(async () => {
      setInvitando(await llamar<string>(c, 'crear_organizacion', { p_nombre: f.nombre, p_tipo: f.tipo, p_correo: f.correo }))
      setF({ nombre: '', tipo: 'ong', correo: '' })
      recargar()
    })
  }
  return (
    <section className="grid gap-10 lg:grid-cols-2">
      <form onSubmit={crear} className="space-y-5">
        <h2>Agregar organización</h2>
        <Campo etiqueta="Nombre">{(p) => <input {...p} required minLength={3} maxLength={120} value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />}</Campo>
        <Campo etiqueta="Tipo">{(p) => <select {...p} value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>{Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Campo>
        <Campo etiqueta="Correo institucional">{(p) => <input {...p} type="email" required value={f.correo} onChange={(e) => setF({ ...f, correo: e.target.value })} />}</Campo>
        {accion.error && <Aviso tipo="error">{accion.error}</Aviso>}
        <button className="boton-principal" disabled={accion.ocupado}>Agregar organización</button>
      </form>
      <div>
        <h2>Organizaciones</h2>
        <p className="mt-1 text-sm text-suave">Usted no ve los reportes sin publicar: son de cada organización.</p>
        {error && <Aviso tipo="error">{error}</Aviso>}
        {datos && !datos.length && <p className="py-5 text-suave">Agregue la primera organización y luego invite a quien la administrará.</p>}
        <ul>
          {datos?.map((o) => (
            <li key={o.id} className="border-b border-linea py-4">
              <h3>{o.nombre}{!o.activa && ' (suspendida)'}</h3>
              <p className="text-sm text-suave">{TIPOS[o.tipo]}, {o.correo}. {o.administradores} {o.administradores === 1 ? 'administrador' : 'administradores'}, {o.publicados} publicados.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="boton-normal" onClick={() => setInvitando(invitando === o.id ? undefined : o.id)}>Administradores</button>
                <button type="button" className={o.activa ? 'boton-peligro' : 'boton-normal'} onClick={() => void accion.hacer(async () => { await llamar(c, 'activar_organizacion', { p_id: o.id, p_activa: !o.activa }); recargar() })}>{o.activa ? 'Suspender' : 'Reactivar'}</button>
              </div>
              {invitando === o.id && <div className="mt-4 space-y-6"><Administradores c={c} organizacion={o.id} cambio={recargar} invitadas={invitadas} /><Invitar c={c} organizacion={o.id} roles={['administrador']} listo={() => setInvitadas((n) => n + 1)} /></div>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Administradores({ c, organizacion, cambio, invitadas }: { c: Cliente; organizacion: string; cambio: () => void; /** Cambia con cada invitación nueva, para volver a leer la lista. */ invitadas: number }) {
  const { datos, recargar } = useCarga(() => llamar<{ miembros: { id: string; nombre: string; cargo: string | null }[]; invitaciones: { id: string; etiqueta: string; vence: string }[] }>(c, 'equipo', { p_organizacion: organizacion }), [organizacion, invitadas])
  const [baja, setBaja] = useState('')
  const { ocupado, error, hacer } = useAccion()
  if (!datos || !(datos.miembros.length + datos.invitaciones.length)) return null
  return (
    <div>
      <ul>{datos.miembros.map((m) => (
        <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-linea py-2">
          <span>{m.nombre}{m.cargo && `, ${m.cargo}`}</span>
          {baja === m.id
            ? <button type="button" className="boton-peligro" disabled={ocupado} onClick={() => void hacer(async () => { await llamar(c, 'dar_de_baja', { p_membresia: m.id }); recargar(); cambio() })}>Confirmar baja</button>
            : <button type="button" className="boton-normal" onClick={() => setBaja(m.id)}>Dar de baja</button>}
        </li>))}</ul>
      {datos.invitaciones.length > 0 && <><h4 className="mt-4 font-semibold">Invitaciones sin usar</h4><ul>{datos.invitaciones.map((i) => (
        <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-linea py-2">
          <span>{i.etiqueta}<span className="block text-sm text-suave">Vence el {fechaCorta(i.vence)}</span></span>
          <button type="button" className="boton-normal" disabled={ocupado} onClick={() => void hacer(async () => { await llamar(c, 'revocar_invitacion', { p_id: i.id }); recargar() })}>Anular</button>
        </li>))}</ul></>}
      {error && <Aviso tipo="error">{error}</Aviso>}
    </div>
  )
}

type Solicitud = { id: string; tipo: string; publicacion: string | null; mensaje: string; contacto: string | null; recibida: string; vence: string; resuelta: string | null; resolucion: string | null }
const QUE: Record<string, string> = { retiro: 'Retiro', correccion: 'Corrección', acceso: 'Acceso a datos', otra: 'Otra' }

export function Solicitudes({ c }: { c: Cliente }) {
  const { datos, error, recargar } = useCarga(() => llamar<Solicitud[]>(c, 'solicitudes'), [])
  const [textos, setTextos] = useState<Record<string, string>>({})
  const accion = useAccion()
  return (
    <section>
      <h2>Solicitudes y ofrecimientos</h2>
      <p className="texto mt-1 text-suave">La ley salvadoreña da 20 días hábiles para responder sobre datos. Quien quiere colaborar también espera respuesta. Escriba siempre el criterio: queda registrado.</p>
      {(error || accion.error) && <Aviso tipo="error">{error ?? accion.error}</Aviso>}
      {datos && !datos.length && <p className="py-6 text-suave">No hay solicitudes.</p>}
      <ul className="mt-3">
        {datos?.map((s) => (
          <li key={s.id} className="border-b border-linea py-5">
            <h3>{QUE[s.tipo]}{s.publicacion && ` de ${s.publicacion}`}</h3>
            <p className="text-sm text-suave">Recibida el {fechaCorta(s.recibida)}. {s.resuelta ? `Resuelta el ${fechaCorta(s.resuelta)}.` : `Responder antes del ${fechaCorta(s.vence)}.`}</p>
            <p className="texto mt-2 whitespace-pre-line">{s.mensaje}</p>
            {s.contacto && <p className="mt-1">Responder a: {s.contacto}</p>}
            {s.resuelta ? <p className="mt-2"><strong>Criterio:</strong> {s.resolucion}</p> : (
              <div className="mt-3 max-w-2xl space-y-3">
                <Campo etiqueta="Criterio y resolución">{(p) => <textarea {...p} rows={3} maxLength={1500} value={textos[s.id] ?? ''} onChange={(e) => setTextos({ ...textos, [s.id]: e.target.value })} />}</Campo>
                <button type="button" className="boton-principal" disabled={accion.ocupado || (textos[s.id] ?? '').trim().length < 10} onClick={() => void accion.hacer(async () => { await llamar(c, 'resolver_solicitud', { p_id: s.id, p_resolucion: textos[s.id] }); recargar() })}>Marcar como resuelta</button>
                {s.publicacion && <button type="button" className="boton-peligro ml-3" disabled={accion.ocupado || (textos[s.id] ?? '').trim().length < 10} onClick={() => void accion.hacer(async () => {
                  await llamar(c, 'retirar_publicacion', { p_codigo: s.publicacion, p_motivo: textos[s.id] }); await llamar(c, 'resolver_solicitud', { p_id: s.id, p_resolucion: textos[s.id] }); recargar() })}>Retirar del mapa y resolver</button>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
