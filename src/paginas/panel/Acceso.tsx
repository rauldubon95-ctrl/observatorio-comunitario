import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Qr } from '../../componentes/Qr.tsx'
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

/** Con la página ya abierta, abrir otra invitación solo cambia el final de la dirección: hay que leerlo de nuevo. */
function useOtroCodigo(leer: (codigo: string) => void) {
  useEffect(() => {
    const cambio = () => { if (location.hash.length > 1) leer(location.hash.slice(1)) }
    addEventListener('hashchange', cambio)
    return () => removeEventListener('hashchange', cambio)
  })
}

export function Entrar({ c, listo }: P) {
  const [nueva, setNueva] = useState(location.hash.length > 1)
  const [codigo, setCodigo] = useState(location.hash.slice(1))
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  useOtroCodigo((x) => { setCodigo(x); setNueva(true) })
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
  useOtroCodigo((codigo) => setF((x) => ({ ...x, codigo })))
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
  const [alta, setAlta] = useState<{ enlace?: string; secreto?: string }>()
  // Un teléfono no puede escanear su propia pantalla: ahí se ofrece un botón.
  const [aqui, setAqui] = useState(() => matchMedia('(pointer: coarse)').matches), [copiada, setCopiada] = useState(false)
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
      setAlta({ enlace, secreto: f.secreto })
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
    <Caja titulo={alta?.enlace ? 'Proteja su cuenta' : 'Código de seguridad'}>
      {alta?.enlace && (
        <div className="mt-3 space-y-4">
          <p className="text-suave">Si alguien averigua su contraseña, sin su teléfono no podrá entrar.</p>
          <p><strong>1.</strong> Instale en su teléfono una aplicación de códigos, por ejemplo Google Authenticator o Aegis. Son gratis. Si ya tiene una, siga.</p>
          {aqui ? <>
            <p><strong>2.</strong> Agregue el Observatorio a esa aplicación.</p>
            <a href={alta.enlace} className="boton-principal w-full">Agregar a mi aplicación</a>
            <p className="text-sm">Si no se abre nada, copie la clave de abajo y péguela en la aplicación, donde permite escribirla a mano.</p>
            <button type="button" className="boton-normal w-full" onClick={() => void navigator.clipboard.writeText(alta.secreto!).then(() => setCopiada(true))}>{copiada ? 'Clave copiada' : 'Copiar la clave'}</button>
          </> : <>
            <p><strong>2.</strong> Desde esa aplicación, apunte la cámara a este código.</p>
            <Qr texto={alta.enlace} alt="Código QR para la aplicación de códigos" />
          </>}
          <button type="button" className="min-h-11 font-semibold text-anil-4 underline underline-offset-3" onClick={() => setAqui(!aqui)}>{aqui ? 'Estoy en una computadora' : 'Estoy en el teléfono'}</button>
          <p className="text-sm text-suave">Su clave: <span className="font-semibold break-all text-tinta" data-testid="secreto">{alta.secreto}</span>. Guárdela en un lugar seguro, fuera de este teléfono: sirve para recuperar el acceso si lo pierde. No se la dé a nadie.</p>
          <p><strong>3.</strong> Escriba los 6 números que muestra la aplicación. Cambian cada 30 segundos.</p>
        </div>
      )}
      {alta && !alta.enlace && <p className="mt-3">Su contraseña es correcta. Ahora abra en su teléfono la aplicación de códigos que usó al crear la cuenta, por ejemplo Google Authenticator o Aegis, y busque «Observatorio Comunitario». Escriba los 6 números que muestra: cambian cada 30 segundos.</p>}
      <form onSubmit={enviar} className="mt-6 space-y-5">
        <Campo etiqueta="Código de 6 números">{(p) => <input {...p} required inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={codigo} onChange={(e) => setCodigo(e.target.value)} />}</Campo>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <button className="boton-principal w-full" disabled={ocupado || !alta}>Confirmar</button>
        <button type="button" className="boton-normal w-full" onClick={salir}>Cerrar sesión</button>
      </form>
      {alta && !alta.enlace && <p className="mt-6 text-sm text-suave">Si perdió el teléfono o borró la aplicación, pida a quien administra la plataforma un código para entrar de nuevo.</p>}
    </Caja>
  )
}
