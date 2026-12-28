import { useState, type FormEvent } from 'react'
import { Aviso, Campo, fechaCorta, useAccion, useCarga } from '../../componentes/ui.tsx'
import { llamar, type Cliente } from '../../lib/clientes.ts'
import { InvitacionLista, Invitar, venceEn } from './Equipo.tsx'

type Organizacion = { id: string; nombre: string; tipo: Tipo; correo: string | null; activa: boolean; administradores: number; publicados: number }
const TIPOS = { ong: 'ONG', adesco: 'ADESCO', universidad: 'Universidad', otra: 'Otra organización', colaborar: 'Quiere colaborar' }
type Tipo = keyof typeof TIPOS
const VACIO = { nombre: '', tipo: 'ong' as Tipo, cargo: '' }

/** Un solo paso: se dice a quién se invita y sale el código. El correo y la contraseña los pone la persona. */
function InvitarEspacio({ c, listo }: { c: Cliente; listo: () => void }) {
  const [f, setF] = useState(VACIO), [lista, setLista] = useState<{ codigo: string; vence: string }>()
  const { ocupado, error, hacer } = useAccion(), colabora = f.tipo === 'colaborar'
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void hacer(async () => {
      const { codigo } = await llamar<{ codigo: string }>(c, 'invitar_organizacion', { p_nombre: f.nombre, p_tipo: f.tipo, p_etiqueta: colabora ? null : f.cargo })
      setLista({ codigo, vence: venceEn() })
      listo()
    })
  }
  if (lista) return <div><h2>Invitación lista</h2><InvitacionLista {...lista} rol="administrador" etiqueta={colabora ? 'Colaboración' : f.cargo} espacio={colabora ? f.nombre : `${f.cargo}, ${f.nombre}`} otra={() => { setLista(undefined); setF(VACIO) }} /></div>
  return (
    <form onSubmit={enviar} className="space-y-5">
      <div><h2>Invitar</h2><p className="mt-1 text-suave">Aquí se genera el código. La persona pone después su correo y su contraseña, que no se muestran en este panel.</p></div>
      <Campo etiqueta="¿A quién invita?">{(p) => <select {...p} value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as Tipo })}>{Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Campo>
      <Campo etiqueta={colabora ? 'En qué colaborará' : 'Nombre de la organización'} ayuda={colabora ? 'Es el nombre de su espacio. Por ejemplo: Colaboración en mapas. No se publica.' : 'No se publica.'}>{(p) => <input {...p} required minLength={3} maxLength={120} value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />}</Campo>
      {!colabora && <Campo etiqueta="Cargo de la persona" ayuda="Para que usted reconozca la invitación. Por ejemplo: Presidencia.">{(p) => <input {...p} required maxLength={60} value={f.cargo} onChange={(e) => setF({ ...f, cargo: e.target.value })} />}</Campo>}
      {error && <Aviso tipo="error">{error}</Aviso>}
      <button className="boton-principal" disabled={ocupado}>Generar código de invitación</button>
    </form>
  )
}

export function Organizaciones({ c }: { c: Cliente }) {
  const { datos, error, recargar } = useCarga(() => llamar<Organizacion[]>(c, 'organizaciones'), [])
  const [abierta, setAbierta] = useState<string>(), [invitadas, setInvitadas] = useState(0)
  const accion = useAccion(), cambio = () => { setInvitadas((n) => n + 1); recargar() }
  return (
    <section className="grid gap-10 lg:grid-cols-2">
      <InvitarEspacio c={c} listo={cambio} />
      <div>
        <h2>Organizaciones y colaboradores</h2>
        <p className="mt-1 text-sm text-suave">Usted no ve los reportes sin publicar: son de cada organización.</p>
        {(error || accion.error) && <Aviso tipo="error">{error ?? accion.error}</Aviso>}
        {datos && !datos.length && <p className="py-5 text-suave">Todavía no ha invitado a nadie.</p>}
        <ul>
          {datos?.map((o) => (
            <li key={o.id} className="border-b border-linea py-4">
              <h3>{o.nombre}{!o.activa && ' (suspendida)'}</h3>
              <p className="text-sm text-suave">{TIPOS[o.tipo]}{o.correo && `, ${o.correo}`}. {o.administradores === 0 ? 'Nadie ha entrado todavía' : `${o.administradores} ${o.administradores === 1 ? 'persona administra' : 'personas administran'}, ${o.publicados} publicados`}.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="boton-normal" aria-expanded={abierta === o.id} onClick={() => setAbierta(abierta === o.id ? undefined : o.id)}>Accesos</button>
                <button type="button" className={o.activa ? 'boton-peligro' : 'boton-normal'} onClick={() => void accion.hacer(async () => { await llamar(c, 'activar_organizacion', { p_id: o.id, p_activa: !o.activa }); recargar() })}>{o.activa ? 'Suspender' : 'Reactivar'}</button>
              </div>
              {abierta === o.id && <div className="mt-4 space-y-6"><Administradores c={c} organizacion={o.id} cambio={recargar} invitadas={invitadas} /><Invitar c={c} organizacion={o.id} roles={['administrador']} listo={cambio} /></div>}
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
