import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Aviso, Campo, useAccion } from '../../componentes/ui.tsx'
import { llamar, type Cliente } from '../../lib/clientes.ts'
import { leerCodigo } from '../../lib/folio.ts'

type P = { c: Cliente; listo: () => void }
const Caja = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => <div className="mx-auto max-w-md px-4 py-10"><h1>{titulo}</h1>{children}</div>

export function Entrar({ c, listo }: P) {
  const [nueva, setNueva] = useState(location.hash.length > 1)
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const { ocupado, error, hacer } = useAccion()
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void hacer(async () => {
      const datos = { email: correo.trim(), password: clave }
      const { error } = nueva ? await c.auth.signUp(datos) : await c.auth.signInWithPassword(datos)
      if (error) {
        if (error.status === 429) throw new Error('Demasiados intentos. Espere unos minutos.')
        if (error.code === 'weak_password') throw new Error('Use al menos 12 caracteres, con letras y números.')
        if (!error.status) throw new Error('No se pudo conectar. Revise su señal.')
        throw new Error(nueva ? 'No se pudo crear la cuenta. Si ya tiene una, elija «Ya tengo cuenta».' : 'El correo o la contraseña no son correctos.')
      }
      listo()
    })
  }
  return (
    <Caja titulo={nueva ? 'Crear cuenta de organización' : 'Entrada de organizaciones'}>
      <p className="mt-2 text-suave">{nueva ? 'Para quienes administran o revisan. Después le pediremos su invitación.' : 'Para quienes administran o revisan reportes. Si va a recolectar, use «Recolectar».'}</p>
      <form onSubmit={enviar} className="mt-6 space-y-5">
        <Campo etiqueta="Correo institucional">{(p) => <input {...p} type="email" required value={correo} onChange={(e) => setCorreo(e.target.value)} autoComplete="username" />}</Campo>
        <Campo etiqueta="Contraseña" ayuda={nueva ? 'Al menos 12 caracteres, con letras y números.' : undefined}>
          {(p) => <input {...p} type="password" required minLength={nueva ? 12 : undefined} value={clave} onChange={(e) => setClave(e.target.value)} autoComplete={nueva ? 'new-password' : 'current-password'} />}</Campo>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <button className="boton-principal w-full" disabled={ocupado}>{nueva ? 'Crear cuenta' : 'Entrar'}</button>
        <button type="button" className="boton-normal w-full" onClick={() => setNueva(!nueva)}>{nueva ? 'Ya tengo cuenta' : 'Tengo una invitación nueva'}</button>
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
      const codigo = leerCodigo(f.codigo)
      if (!codigo) throw new Error('El código tiene 20 letras y números. Revise que esté completo.')
      const r = await llamar<{ ok: boolean; motivo?: string }>(c, 'canjear_invitacion', { p_codigo: codigo, p_nombre: f.nombre, p_cargo: f.cargo })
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
  const [alta, setAlta] = useState<{ id: string; qr?: string; secreto?: string }>()
  const [codigo, setCodigo] = useState('')
  const { ocupado, error, hacer } = useAccion()
  const iniciado = useRef(false)

  useEffect(() => {
    if (iniciado.current) return
    iniciado.current = true
    void hacer(async () => {
      const { data, error } = await c.auth.mfa.listFactors()
      if (error) throw new Error('No se pudo conectar. Revise su señal.')
      const listoYa = data.totp[0]
      if (listoYa) return setAlta({ id: listoYa.id })
      for (const f of data.all) if (f.status === 'unverified') await c.auth.mfa.unenroll({ factorId: f.id })
      const nuevo = await c.auth.mfa.enroll({ factorType: 'totp', issuer: 'Observatorio Comunitario', friendlyName: 'Aplicación de códigos' })
      if (nuevo.error) throw new Error('No se pudo iniciar el segundo factor. Recargue la página.')
      setAlta({ id: nuevo.data.id, qr: nuevo.data.totp.qr_code, secreto: nuevo.data.totp.secret })
    })
  }, [c, hacer])

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void hacer(async () => {
      const { error } = await c.auth.mfa.challengeAndVerify({ factorId: alta!.id, code: codigo.replace(/\D/g, '') })
      if (error) throw new Error('El código no es correcto o ya cambió. Escriba el que aparece ahora.')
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
      <form onSubmit={enviar} className="mt-6 space-y-5">
        <Campo etiqueta="Código de 6 números">{(p) => <input {...p} required inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={codigo} onChange={(e) => setCodigo(e.target.value)} />}</Campo>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <button className="boton-principal w-full" disabled={ocupado || !alta}>Confirmar</button>
        <button type="button" className="boton-normal w-full" onClick={salir}>Cerrar sesión</button>
      </form>
    </Caja>
  )
}
