import { useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Burbuja } from '../../componentes/Compartir.tsx'
import { Qr } from '../../componentes/Qr.tsx'
import { Aviso, Campo, fechaCorta, fechaLarga, useAccion, useCarga } from '../../componentes/ui.tsx'
import { llamar, type Cliente } from '../../lib/clientes.ts'
import type { Rol } from '../../lib/tipos.ts'
import { PAIS, SITIO } from '../../sitio.ts'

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

export const DIAS = 7
export const venceEn = () => new Date(Date.now() + DIAS * 864e5).toLocaleDateString('sv-SE')
export function Invitar({ c, organizacion, roles, listo }: { c: Cliente; organizacion: string; roles: Rol[]; listo?: () => void }) {
  const [rol, setRol] = useState<Rol>(roles[0]!)
  const [etiqueta, setEtiqueta] = useState('')
  const [lista, setLista] = useState<{ codigo: string; vence: string }>()
  const { ocupado, error, hacer } = useAccion()
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void hacer(async () => {
      setLista({ codigo: await llamar<string>(c, 'crear_invitacion', { p_organizacion: organizacion, p_rol: rol, p_etiqueta: etiqueta, p_dias: DIAS }), vence: venceEn() })
      listo?.()
    })
  }
  return (
    <div>
      <h2>Invitar</h2>
      {lista ? <InvitacionLista {...lista} rol={rol} etiqueta={etiqueta} otra={() => { setLista(undefined); setEtiqueta('') }} /> : (
        <form onSubmit={enviar} className="mt-4 space-y-5">
          {roles.length > 1 && <Campo etiqueta="Qué hará">{(p) => <select {...p} value={rol} onChange={(e) => setRol(e.target.value as Rol)}>{roles.map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}</select>}</Campo>}
          <Campo etiqueta="Para quién es" ayuda={rol === 'recolector' ? 'No use su nombre. Por ejemplo: Recolector 3, Zona norte 2.' : 'Su cargo, para que usted reconozca la invitación. Por ejemplo: Coordinación de campo.'}>
            {(p) => <input {...p} required maxLength={60} value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} />}</Campo>
          {error && <Aviso tipo="error">{error}</Aviso>}
          <button className="boton-principal" disabled={ocupado}>Generar código de invitación</button>
        </form>
      )}
    </div>
  )
}

/** Lo que se manda a la persona. Va escrito aquí para que quien invita no tenga que explicar los pasos. */
const mensajeDeInvitacion = (vence: string) => [
  `Le escribo para invitarle a entrar al ${SITIO.nombre}, un sitio con mapas, datos y casos de los territorios de ${PAIS.nombre}.\n\nDesde su teléfono:\n1. Abra este enlace: `,
  `\n2. Escriba su nombre, el correo que prefiera y una contraseña que solo usted sepa.\n3. Instale Google Authenticator, que es gratis, y siga los pasos de la página para proteger su cuenta.\n\nEl enlace es solo para usted: sirve una sola vez y vence el ${fechaLarga(vence)}. Nadie del Observatorio le pedirá su contraseña ni los 6 números. Si se traba en algún paso, escríbame.`,
] as const

/** El código recién generado y las formas de entregarlo. Solo se ve aquí: en la base queda su huella, no el código. */
export function InvitacionLista({ rol, etiqueta, espacio, codigo, vence, otra }: { rol: Rol; etiqueta: string; /** Solo se ve en pantalla: la tarjeta impresa no lo lleva. */ espacio?: string; codigo: string; vence: string; otra: () => void }) {
  const [copiado, setCopiado] = useState(false), [tactil] = useState(() => matchMedia('(pointer: coarse)').matches)
  const recolecta = rol === 'recolector', enlace = `${location.origin}/${recolecta ? 'unirse' : 'organizaciones'}#${codigo}`
  const [antes, despues] = mensajeDeInvitacion(vence), mensaje = `${antes}${enlace}${despues}`
  const copiar = () => void navigator.clipboard.writeText(recolecta ? enlace : mensaje).then(() => setCopiado(true))
  const visible = <span className="break-all" data-testid="enlace">{enlace}</span>
  const enPersona = (
    <div className="border border-linea bg-white p-3 text-center">
      <p className="font-semibold">Si la tiene enfrente, que apunte aquí la cámara de su teléfono</p>
      <Qr texto={enlace} alt={`Código QR de la invitación para ${etiqueta}`} className="mx-auto w-56" />
    </div>
  )
  return (
    <div className="mt-4 space-y-4 border border-linea bg-fondo p-5">
      <p>Invitación para <strong>{espacio ?? etiqueta}</strong>. Sirve una sola vez, vence el {fechaLarga(vence)} y no se volverá a mostrar.</p>
      <p>Código: <strong className="text-lg tracking-wide whitespace-nowrap" data-testid="codigo">{codigo}</strong></p>
      {recolecta ? <>
        {enPersona}
        <p className="text-sm text-suave">Quien tenga este código puede usarlo: muéstrelo solo a esa persona y no le tome foto. Si no la tiene enfrente, mándele el enlace por una aplicación con mensajes que se borran, como Signal.</p>
        <p className="border border-linea bg-white p-3 text-sm">{visible}</p>
        <p className="text-sm text-suave">Esta invitación no se imprime: un papel guardado podría mostrar quién recolecta.</p>
      </> : <div>
        <p className="font-semibold">Mándele este mensaje</p>
        <p className="mt-1.5 border border-linea bg-white p-3 text-sm whitespace-pre-line">{antes}{visible}{despues}</p>
        <p className="mt-1.5 text-sm text-suave">Quien tenga el enlace puede usarlo. Si se equivoca de persona, anúlela: {espacio ? 'toque «Accesos» en la lista de organizaciones y colaboradores' : 'está en «Invitaciones sin usar»'}.</p>
      </div>}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="boton-principal" onClick={copiar}>{copiado ? (recolecta ? 'Enlace copiado' : 'Mensaje copiado') : recolecta ? 'Copiar enlace' : 'Copiar mensaje'}</button>
        {!recolecta && <>
          {/* Abre la aplicación del teléfono sin pasar por ninguna página: el código no viaja en una dirección web. */}
          {tactil && <a className="boton-normal" href={`whatsapp://send?text=${encodeURIComponent(mensaje)}`}><Burbuja />WhatsApp</a>}
          <a className="boton-normal" href={`mailto:?subject=${encodeURIComponent(`Invitación al ${SITIO.nombre}`)}&body=${encodeURIComponent(mensaje.replaceAll('\n', '\r\n'))}`}>Por correo</a>
        </>}
      </div>
      {!recolecta && enPersona}
      <div className="flex flex-wrap gap-3">
        {!recolecta && <button type="button" className="boton-normal" onClick={() => window.print()}>Imprimir tarjeta</button>}
        <button type="button" className="boton-normal" onClick={otra}>Hacer otra invitación</button>
      </div>
      {!recolecta && createPortal(<Tarjeta enlace={enlace} codigo={codigo} etiqueta={etiqueta} vence={vence} />, document.body)}
    </div>
  )
}

/** Solo existe en papel. No dice de qué organización es: si se pierde, no señala a nadie. */
const Tarjeta = ({ enlace, codigo, etiqueta, vence }: { enlace: string; codigo: string; etiqueta: string; vence: string }) => (
  <div className="tarjeta hidden w-[150mm] border-2 border-dashed border-suave p-6 print:block" data-testid="tarjeta">
    <p className="text-sm font-semibold text-suave">{SITIO.nombre}</p>
    <p className="text-xl font-bold">Invitación para {etiqueta}</p>
    <div className="mt-3 flex items-center gap-5">
      <Qr texto={enlace} alt="Código QR de la invitación" className="w-[56mm] shrink-0" />
      <ol className="list-decimal space-y-2 pl-5"><li>Apunte la cámara de su teléfono al código y abra la página que aparece.</li><li>Escriba su nombre, el correo que prefiera y una contraseña que solo usted sepa.</li><li>Protéjala con los 6 números, como le indica la página.</li></ol>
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
          <span className="block text-sm text-suave">{new Date(b.fecha).toLocaleString(PAIS.idioma, { dateStyle: 'medium', timeStyle: 'short' })}</span></li>))}</ul>
    </section>
  )
}
