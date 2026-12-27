import { useEffect, useRef, useState, type FormEvent } from 'react'
import { renderSVG } from 'uqr'
import { Aviso, Campo, useAccion } from '../../componentes/ui.tsx'
import { confirmarFactor, crearCuenta, entrar, iniciarFactor, llamar, type Cliente } from '../../lib/clientes.ts'
import { leerCodigo } from '../../lib/folio.ts'

type P = { c: Cliente; listo: () => void }
const Caja = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => <div className="mx-auto max-w-md px-4 py-10"><h1>{titulo}</h1>{children}</div>
const codigoValido = (texto: string) => {
  const codigo = leerCodigo(texto)
  if (!codigo) throw new Error('El código tiene 20 letras y números. Revise que esté completo.')
  return codigo
}

export function Entrar({ c, listo }: P) {
  const [nueva, setNueva] = useState(location.hash.length > 1)
  const [codigo, setCodigo] = useState(location.hash.slice(1))
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const { ocupado, error, hacer } = useAccion()
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void hacer(async () => {
      if (nueva) {
        await crearCuenta(c, correo.trim(), clave, codigoValido(codigo))
        // El paso siguiente usa el mismo código.
        history.replaceState(null, '', `/organizaciones#${codigo}`)
      } else await entrar(c, correo.trim(), clave)
      listo()
    })
  }
  return (
    <Caja titulo={nueva ? 'Crear cuenta de organización' : 'Entrada de organizaciones'}>
      <p className="mt-2 text-suave">{nueva ? 'Para quienes administran o revisan. Si recibió un código para cambiar su contraseña, también se usa aquí.' : 'Para quienes administran o revisan reportes. Si va a recolectar, use «Recolectar».'}</p>
      <form onSubmit={enviar} className="mt-6 space-y-5">
        {nueva && <Campo etiqueta="Código">{(p) => <input {...p} required value={codigo} onChange={(e) => setCodigo(e.target.value)} autoCapitalize="characters" autoComplete="off" spellCheck={false} />}</Campo>}
        <Campo etiqueta="Correo institucional">{(p) => <input {...p} type="email" required value={correo} onChange={(e) => setCorreo(e.target.value)} autoComplete="username" />}</Campo>
        <Campo etiqueta="Contraseña" ayuda={nueva ? 'Al menos 12 caracteres, con letras y números.' : undefined}>
          {(p) => <input {...p} type="password" required minLength={nueva ? 12 : undefined} value={clave} onChange={(e) => setClave(e.target.value)} autoComplete={nueva ? 'new-password' : 'current-password'} />}</Campo>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <button className="boton-principal w-full" disabled={ocupado}>{nueva ? 'Crear cuenta' : 'Entrar'}</button>
        <button type="button" className="boton-normal w-full" onClick={() => setNueva(!nueva)}>{nueva ? 'Ya tengo cuenta' : 'Tengo un código'}</button>
      </form>
    </Caja>
  )
}

export function Invitacion({ c, listo, salir }: P & { salir: () => void }) {
  const [f, setF] = useState({ codigo: location.hash.slice(1), nombre: '', cargo: '' })
  const { ocupado, error, hacer } = useAccion()
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void hacer(async () => {
      const r = await llamar<{ ok: boolean; motivo?: string }>(c, 'canjear_invitacion', { p_codigo: codigoValido(f.codigo), p_nombre: f.nombre, p_cargo: f.cargo })
      if (!r.ok) throw new Error(r.motivo)
      history.replaceState(null, '', '/organizaciones')
      listo()
    })
  }
  return (
    <Caja titulo="Usar invitación">
      <p className="mt-2 text-suave">Su nombre queda en la bitácora de la organización, porque usted responde por lo que se publica.</p>
      <form onSubmit={enviar} className="mt-6 space-y-5">
        <Campo etiqueta="Código de invitación">{(p) => <input {...p} required value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value })} autoComplete="off" />}</Campo>
        <Campo etiqueta="Su nombre">{(p) => <input {...p} required minLength={3} maxLength={120} value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} autoComplete="name" />}</Campo>
        <Campo etiqueta="Cargo (opcional)">{(p) => <input {...p} maxLength={120} value={f.cargo} onChange={(e) => setF({ ...f, cargo: e.target.value })} />}</Campo>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <button className="boton-principal w-full" disabled={ocupado}>Unirme a la organización</button>
        <button type="button" className="boton-normal w-full" onClick={salir}>Cerrar sesión</button>
      </form>
    </Caja>
  )
}

/** Alta del segundo factor la primera vez; después, solo pide el código. */
export function Factor({ c, listo, salir }: P & { salir: () => void }) {
  const [alta, setAlta] = useState<{ qr?: string; secreto?: string }>()
  const [codigo, setCodigo] = useState('')
  const { ocupado, error, hacer } = useAccion()
  const iniciado = useRef(false)

  useEffect(() => {
    if (iniciado.current) return
    iniciado.current = true
    void hacer(async () => {
      const f = await iniciarFactor(c)
      if (f.activo) return setAlta({})
      const enlace = `otpauth://totp/${encodeURIComponent(`Observatorio Comunitario:${f.correo}`)}?secret=${f.secreto}&issuer=${encodeURIComponent('Observatorio Comunitario')}`
      setAlta({ qr: `data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(enlace, { border: 2 }))}`, secreto: f.secreto })
    })
  }, [c, hacer])

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void hacer(async () => {
      await confirmarFactor(c, codigo)
      history.replaceState(null, '', '/organizaciones')
      listo()
    })
  }
  return (
    <Caja titulo={alta?.qr ? 'Proteja su cuenta' : 'Código de seguridad'}>
      {alta?.qr && (
        <div className="mt-3 space-y-3">
          <p>Instale una aplicación de códigos, por ejemplo Aegis o Google Authenticator, y escanee esta imagen.</p>
          <img src={alta.qr} alt="Código QR para la aplicación de códigos" className="mx-auto w-52" />
          <p className="text-sm text-suave">Si no puede escanear, escriba esta clave: <span className="font-semibold break-all text-tinta" data-testid="secreto">{alta.secreto}</span>. Guárdela en un lugar seguro: sirve para recuperar el acceso si pierde el teléfono.</p>
        </div>
      )}
      {alta && !alta.qr && <p className="mt-3">Su contraseña es correcta. Ahora abra en su teléfono la aplicación de códigos que usó al crear la cuenta, por ejemplo Google Authenticator o Aegis, y busque «Observatorio Comunitario». Escriba los 6 números que muestra: cambian cada 30 segundos.</p>}
      <form onSubmit={enviar} className="mt-6 space-y-5">
        <Campo etiqueta="Código de 6 números">{(p) => <input {...p} required inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={codigo} onChange={(e) => setCodigo(e.target.value)} />}</Campo>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <button className="boton-principal w-full" disabled={ocupado || !alta}>Confirmar</button>
        <button type="button" className="boton-normal w-full" onClick={salir}>Cerrar sesión</button>
      </form>
      {alta && !alta.qr && <p className="mt-6 text-sm text-suave">Si perdió el teléfono o borró la aplicación, pida a quien administra la plataforma un código para entrar de nuevo.</p>}
    </Caja>
  )
}
