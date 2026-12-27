import { useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Qr } from '../../componentes/Qr.tsx'
import { Aviso, Campo, fechaCorta, fechaLarga, useAccion, useCarga } from '../../componentes/ui.tsx'
import { llamar, type Cliente } from '../../lib/clientes.ts'
import type { Rol } from '../../lib/tipos.ts'

const ROLES: Record<Rol, string> = { administrador: 'Administra', moderador: 'Revisa reportes', recolector: 'Recolecta' }
type Datos = {
  miembros: { id: string; rol: Rol; etiqueta: string; nombre: string | null; cargo: string | null; yo: boolean }[]
  invitaciones: { id: string; rol: Rol; etiqueta: string; vence: string }[]
}

export function Equipo({ c, organizacion }: { c: Cliente; organizacion: string }) {
  const { datos, error, recargar } = useCarga(() => llamar<Datos>(c, 'equipo', { p_organizacion: organizacion }), [organizacion])
  const accion = useAccion()
  const [baja, setBaja] = useState<string>()
  return (
    <section className="grid gap-10 lg:grid-cols-2">
      <Invitar c={c} organizacion={organizacion} roles={['recolector', 'moderador']} listo={recargar} />
      <div>
        <h2>Equipo</h2>
        {(error || accion.error) && <Aviso tipo="error">{error ?? accion.error}</Aviso>}
        <ul>
          {datos?.miembros.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-linea py-3">
              <div><p className="font-semibold">{m.nombre ?? m.etiqueta}{m.yo && ' (usted)'}</p><p className="text-sm text-suave">{ROLES[m.rol]}{m.cargo && `, ${m.cargo}`}</p></div>
              {m.rol !== 'administrador' && (baja === m.id ? (
                <span className="flex gap-2">
                  <button type="button" className="boton-peligro" onClick={() => void accion.hacer(async () => { await llamar(c, 'dar_de_baja', { p_membresia: m.id }); setBaja(undefined); recargar() })}>Confirmar baja</button>
                  <button type="button" className="boton-normal" onClick={() => setBaja(undefined)}>Cancelar</button>
                </span>
              ) : <button type="button" className="boton-normal" onClick={() => setBaja(m.id)}>Dar de baja</button>)}
              {baja === m.id && m.rol === 'recolector' && <p className="w-full text-sm">Se borrará su cuenta. Lo que no haya enviado seguirá en su teléfono, pero ya no podrá enviarlo.</p>}
            </li>
          ))}
        </ul>
        {datos && datos.invitaciones.length > 0 && <><h3 className="mt-8">Invitaciones sin usar</h3><ul>{datos.invitaciones.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-2 border-b border-linea py-3">
            <p>{i.etiqueta}<span className="block text-sm text-suave">{ROLES[i.rol]}, vence el {fechaCorta(i.vence)}</span></p>
            <button type="button" className="boton-normal" onClick={() => void accion.hacer(async () => { await llamar(c, 'revocar_invitacion', { p_id: i.id }); recargar() })}>Anular</button>
          </li>))}</ul></>}
      </div>
    </section>
  )
}

const DIAS = 7
export function Invitar({ c, organizacion, roles, listo }: { c: Cliente; organizacion: string; roles: Rol[]; listo?: () => void }) {
  const [rol, setRol] = useState<Rol>(roles[0]!)
  const [etiqueta, setEtiqueta] = useState('')
  const [codigo, setCodigo] = useState(''), [vence, setVence] = useState('')
  const [copiado, setCopiado] = useState(false)
  const { ocupado, error, hacer } = useAccion()
  const enlace = `${location.origin}/${rol === 'recolector' ? 'unirse' : 'organizaciones'}#${codigo}`
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void hacer(async () => {
      setCodigo(await llamar<string>(c, 'crear_invitacion', { p_organizacion: organizacion, p_rol: rol, p_etiqueta: etiqueta, p_dias: DIAS }))
      setVence(new Date(Date.now() + DIAS * 864e5).toLocaleDateString('sv-SE'))
      setCopiado(false)
      listo?.()
    })
  }
  return (
    <div>
      <h2>Invitar</h2>
      {codigo ? (
        <div className="mt-4 space-y-4 border border-linea bg-fondo p-5">
          <p>Invitación para <strong>{etiqueta}</strong>. Sirve una sola vez, vence el {fechaLarga(vence)} y no se volverá a mostrar.</p>
          <div className="border border-linea bg-white p-3 text-center">
            <p className="font-semibold">Que apunte aquí la cámara de su teléfono</p>
            <Qr texto={enlace} alt={`Código QR de la invitación para ${etiqueta}`} className="mx-auto w-60" />
          </div>
          <p className="text-sm text-suave">Quien tenga este código puede usarlo: muéstrelo solo a esa persona y no le tome foto. Si no la tiene enfrente, mándele el enlace por una aplicación con mensajes que se borran, como Signal.</p>
          <p className="border border-linea bg-white p-3 text-sm break-all" data-testid="enlace">{enlace}</p>
          {rol === 'recolector' && <p className="text-sm text-suave">Esta invitación no se imprime: un papel guardado podría mostrar quién recolecta.</p>}
          <div className="flex flex-wrap gap-3">
            {rol !== 'recolector' && <button type="button" className="boton-principal" onClick={() => window.print()}>Imprimir tarjeta</button>}
            <button type="button" className={rol === 'recolector' ? 'boton-principal' : 'boton-normal'} onClick={() => void navigator.clipboard.writeText(enlace).then(() => setCopiado(true))}>{copiado ? 'Enlace copiado' : 'Copiar enlace'}</button>
            <button type="button" className="boton-normal" onClick={() => { setCodigo(''); setEtiqueta('') }}>Hacer otra invitación</button>
          </div>
          {rol !== 'recolector' && createPortal(<Tarjeta enlace={enlace} codigo={codigo} etiqueta={etiqueta} vence={vence} />, document.body)}
        </div>
      ) : (
        <form onSubmit={enviar} className="mt-4 space-y-5">
          {roles.length > 1 && <Campo etiqueta="Qué hará">{(p) => <select {...p} value={rol} onChange={(e) => setRol(e.target.value as Rol)}>{roles.map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}</select>}</Campo>}
          <Campo etiqueta="Etiqueta" ayuda={rol === 'recolector' ? 'No use su nombre. Por ejemplo: Recolector 3, Zona norte 2.' : 'Por ejemplo: Coordinación de campo.'}>
            {(p) => <input {...p} required maxLength={60} value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} />}</Campo>
          {error && <Aviso tipo="error">{error}</Aviso>}
          <button className="boton-principal" disabled={ocupado}>Crear invitación</button>
        </form>
      )}
    </div>
  )
}

/** Solo existe en papel. No dice de qué organización es: si se pierde, no señala a nadie. */
const Tarjeta = ({ enlace, codigo, etiqueta, vence }: { enlace: string; codigo: string; etiqueta: string; vence: string }) => (
  <div className="tarjeta hidden w-[150mm] border-2 border-dashed border-suave p-6 print:block" data-testid="tarjeta">
    <p className="text-sm font-semibold text-suave">Observatorio Comunitario</p>
    <p className="text-xl font-bold">Invitación para {etiqueta}</p>
    <div className="mt-3 flex items-center gap-5">
      <Qr texto={enlace} alt="Código QR de la invitación" className="w-[56mm] shrink-0" />
      <ol className="list-decimal space-y-2 pl-5"><li>Apunte la cámara de su teléfono al código y abra la página que aparece.</li><li>Cree su cuenta con su correo y una contraseña que solo usted sepa.</li><li>Protéjala con los 6 números, como le indica la página.</li></ol>
    </div>
    <p className="mt-3 text-sm">Si la cámara no lo lee, entre a <strong>{location.host}/organizaciones</strong>, toque «Tengo un código» y escriba <strong>{codigo}</strong></p>
    <p className="mt-3 text-sm"><strong>Sirve una sola vez y vence el {fechaLarga(vence)}.</strong> No la preste ni le tome foto. Si la pierde, avise a quien se la dio para que la anule. Nadie del Observatorio le pedirá su contraseña ni los 6 números.</p>
  </div>
)

const ACCIONES: Record<string, string> = {
  ver_reporte: 'abrió un reporte', aprobar_reporte: 'aprobó un reporte', publicar: 'publicó', devuelve_reporte: 'devolvió un reporte', rechaza_reporte: 'rechazó un reporte',
  retirar_publicacion: 'retiró una publicación', agregar_gestion: 'agregó una gestión a', exportar_reportes: 'descargó todos los reportes', guardar_levantamiento: 'guardó un levantamiento',
  crear_invitacion: 'creó una invitación', revocar_invitacion: 'anuló una invitación', dar_de_baja: 'dio de baja a una persona', entrar_a_organizacion: 'entró a la organización',
  crear_organizacion: 'creó la organización', activar_organizacion: 'activó la organización', suspender_organizacion: 'suspendió la organización',
}
export function Bitacora({ c, organizacion }: { c: Cliente; organizacion: string }) {
  const { datos, error } = useCarga(() => llamar<{ fecha: string; persona: string; accion: string; objeto: string | null }[]>(c, 'bitacora', { p_organizacion: organizacion }), [organizacion])
  return (
    <section>
      <h2>Bitácora</h2>
      <p className="mt-1 text-suave">Lo que ha hecho el personal. Nadie puede editarla y no incluye a quienes recolectan.</p>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <ul className="mt-3">{datos?.map((b, i) => (
        <li key={i} className="border-b border-linea py-2"><strong>{b.persona}</strong> {ACCIONES[b.accion] ?? b.accion}{b.objeto?.startsWith('OBS-') && ` ${b.objeto}`}
          <span className="block text-sm text-suave">{new Date(b.fecha).toLocaleString('es-SV', { dateStyle: 'medium', timeStyle: 'short' })}</span></li>))}</ul>
    </section>
  )
}
