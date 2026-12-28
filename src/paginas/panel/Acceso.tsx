import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Qr } from '../../componentes/Qr.tsx'
import { Aviso, Campo, useAccion } from '../../componentes/ui.tsx'
import { canjear, confirmarFactor, crearCuenta, entrar, iniciarFactor, revisarCodigo, type Cliente } from '../../lib/clientes.ts'
import { leerCodigo } from '../../lib/folio.ts'
import { SITIO } from '../../sitio.ts'

type P = { c: Cliente; listo: () => void }
const Caja = ({ titulo, antes, children }: { titulo: string; antes?: ReactNode; children: ReactNode }) => <div className="mx-auto max-w-md px-4 py-8">{antes}<h1>{titulo}</h1>{children}</div>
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

/** Contraseña que se puede ver mientras se escribe: así nadie se equivoca sin darse cuenta. */
function Contrasena({ valor, cambiar, nueva }: { valor: string; cambiar: (v: string) => void; nueva?: boolean }) {
  const [ver, setVer] = useState(false)
  return (
    <Campo etiqueta={nueva ? 'Invente una contraseña' : 'Contraseña'} ayuda={nueva ? 'Al menos 12 caracteres, con letras y números. Por ejemplo, tres palabras y un número. No use una que ya tenga en otro sitio.' : undefined}>
      {(p) => <div className="flex gap-2">
        <input {...p} type={ver ? 'text' : 'password'} required minLength={nueva ? 12 : undefined} maxLength={200} value={valor} onChange={(e) => cambiar(e.target.value)} autoComplete={nueva ? 'new-password' : 'current-password'} autoCapitalize="none" spellCheck={false} />
        <button type="button" className="boton-normal w-24 shrink-0" aria-label={ver ? 'Ocultar la contraseña' : 'Ver la contraseña'} onClick={() => setVer(!ver)}>{ver ? 'Ocultar' : 'Ver'}</button>
      </div>}</Campo>
  )
}
const Paso = ({ n }: { n: 1 | 2 }) => (
  <div className="mb-4"><p className="font-semibold text-suave">Paso {n} de 2</p>
    <div className="mt-1.5 grid grid-cols-2 gap-1.5" aria-hidden><span className="h-1.5 rounded-full bg-anil-5" /><span className={`h-1.5 rounded-full ${n === 2 ? 'bg-anil-5' : 'bg-anil-1'}`} /></div></div>
)

const NO_SIRVE = 'Este código ya se usó, venció o fue anulado. Si usted ya creó su cuenta, entre con su correo y su contraseña. Si no, pida otro a quien le invitó.'
type Pantalla = 'entrar' | 'codigo' | 'invitacion' | 'acceso'

/** La puerta del personal. Un código se revisa antes de pedir datos, para no hacer llenar un formulario que no va a servir. */
export function Entrar({ c, listo }: P) {
  const [pantalla, setPantalla] = useState<Pantalla>('entrar')
  const [codigo, setCodigo] = useState(location.hash.slice(1))
  const [aviso, setAviso] = useState('')
  const [f, setF] = useState({ correo: '', clave: '', nombre: '', cargo: '' })
  const { ocupado, error, hacer, setError } = useAccion()
  const ir = useNavigate(), poner = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))

  const revisar = useCallback((texto: string) => {
    setCodigo(texto); setAviso('')
    void hacer(async () => {
      try {
        const limpio = codigoValido(texto), tipo = await revisarCodigo(limpio)
        if (tipo === 'recolectar') return void ir(`/unirse#${limpio}`)
        // El código queda en la dirección mientras sirva: si la persona entra con una cuenta que ya tenía, no lo pierde.
        history.replaceState(null, '', tipo === 'invitacion' ? `/organizaciones#${limpio}` : '/organizaciones')
        if (!tipo) { setAviso(NO_SIRVE); return setPantalla('entrar') }
        setPantalla(tipo)
      } catch (e) { setPantalla('codigo'); throw e } // Mal escrito o sin señal: se queda aquí para corregir o intentar de nuevo.
    })
  }, [hacer, ir])
  useEffect(() => { if (location.hash.length > 1) revisar(location.hash.slice(1)) }, [revisar])
  useOtroCodigo(revisar)

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (pantalla === 'codigo') return revisar(codigo)
    void hacer(async () => {
      const correo = f.correo.trim()
      if (pantalla === 'entrar') await entrar(c, correo, f.clave)
      else {
        const limpio = codigoValido(codigo)
        await crearCuenta(c, correo, f.clave, limpio)
        // La cuenta ya existe. Si justo ahora se va la señal, la pantalla siguiente termina de usar la invitación.
        const hecho = pantalla === 'acceso' || (await canjear(c, limpio, f.nombre, f.cargo).catch(() => null))?.ok
        history.replaceState(null, '', hecho ? '/organizaciones' : `/organizaciones#${limpio}`)
      }
      listo()
    })
  }
  const pasar = (a: Pantalla) => { setError(null); setAviso(''); setPantalla(a) }
  const correo = <Campo etiqueta="Su correo" ayuda={pantalla === 'invitacion' ? 'El que usted prefiera. Solo sirve para entrar: no aparece en el sitio.' : undefined}>{(p) => <input {...p} type="email" required maxLength={160} value={f.correo} onChange={(e) => poner('correo')(e.target.value)} autoComplete="username" />}</Campo>
  return (
    <Caja titulo={{ entrar: 'Entrar', codigo: 'Escriba su código', invitacion: 'Cree su cuenta', acceso: 'Ponga una contraseña nueva' }[pantalla]} antes={pantalla === 'invitacion' && <Paso n={1} />}>
      <p className="mt-2 text-suave">{{
        entrar: 'Para quienes administran o revisan reportes. Si va a recolectar, use «Recolectar».',
        codigo: 'Es el que viene en su invitación: 20 letras y números. También puede pegar el enlace completo.',
        invitacion: 'Su invitación es válida. Usted elige con qué correo y contraseña va a entrar.',
        acceso: 'Su código es válido. Escriba el correo de su cuenta y la contraseña que usará desde ahora.',
      }[pantalla]}</p>
      {aviso && <div className="mt-4"><Aviso tipo="cuidado">{aviso}</Aviso></div>}
      <form onSubmit={enviar} className="mt-6 space-y-5">
        {pantalla === 'codigo' && <Campo etiqueta="Código">{(p) => <input {...p} required value={codigo} onChange={(e) => setCodigo(e.target.value)} autoCapitalize="characters" autoComplete="off" spellCheck={false} />}</Campo>}
        {pantalla === 'invitacion' && <Nombre nombre={f.nombre} cargo={f.cargo} poner={poner} />}
        {pantalla !== 'codigo' && <>{correo}<Contrasena key={pantalla} valor={f.clave} cambiar={poner('clave')} nueva={pantalla !== 'entrar'} /></>}
        {error && <Aviso tipo="error">{error}</Aviso>}
        <button className="boton-principal w-full" disabled={ocupado}>{{ entrar: 'Entrar', codigo: 'Seguir', invitacion: 'Crear mi cuenta', acceso: 'Guardar y seguir' }[pantalla]}</button>
        <button type="button" className="boton-normal w-full" onClick={() => pasar(pantalla === 'entrar' ? 'codigo' : 'entrar')}>{pantalla === 'entrar' ? 'Tengo un código' : 'Ya tengo cuenta'}</button>
      </form>
    </Caja>
  )
}

const Nombre = ({ nombre, cargo, poner }: { nombre: string; cargo: string; poner: (k: 'nombre' | 'cargo') => (v: string) => void }) => <>
  <Campo etiqueta="Su nombre" ayuda="Queda en la bitácora de su espacio, porque usted responde por lo que se publica.">{(p) => <input {...p} required minLength={3} maxLength={120} value={nombre} onChange={(e) => poner('nombre')(e.target.value)} autoComplete="name" />}</Campo>
  <Campo etiqueta="Cargo (opcional)">{(p) => <input {...p} maxLength={120} value={cargo} onChange={(e) => poner('cargo')(e.target.value)} />}</Campo>
</>

/** Para quien ya tiene cuenta y abre una invitación, o la dejó a medias. «despues»: seguir sin usarla. */
export function Invitacion({ c, listo, salir, despues }: P & { salir: () => void; despues?: () => void }) {
  const [codigo, setCodigo] = useState(location.hash.slice(1)), [f, setF] = useState({ nombre: '', cargo: '' })
  useOtroCodigo(setCodigo)
  const { ocupado, error, hacer } = useAccion()
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void hacer(async () => {
      const r = await canjear(c, codigoValido(codigo), f.nombre, f.cargo)
      if (!r.ok) throw new Error(r.motivo)
      history.replaceState(null, '', '/organizaciones')
      listo()
    })
  }
  return (
    <Caja titulo="Use su invitación">
      <p className="mt-2 text-suave">Su cuenta ya existe. Falta unirla al espacio al que le invitaron.</p>
      <form onSubmit={enviar} className="mt-6 space-y-5">
        <Campo etiqueta="Código de invitación">{(p) => <input {...p} required value={codigo} onChange={(e) => setCodigo(e.target.value)} autoComplete="off" />}</Campo>
        <Nombre nombre={f.nombre} cargo={f.cargo} poner={(k) => (v) => setF((x) => ({ ...x, [k]: v }))} />
        {error && <Aviso tipo="error">{error}</Aviso>}
        <button className="boton-principal w-full" disabled={ocupado}>Aceptar la invitación</button>
        <button type="button" className="boton-normal w-full" onClick={despues ?? salir}>{despues ? 'Ahora no' : 'Cerrar sesión'}</button>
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
      const enlace = `otpauth://totp/${encodeURIComponent(`${SITIO.nombre}:${f.correo}`)}?secret=${f.secreto}&issuer=${encodeURIComponent(SITIO.nombre)}`
      setAlta({ enlace, secreto: f.secreto })
    })
  }, [c, hacer])

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void hacer(async () => {
      await confirmarFactor(c, codigo)
      listo()
    })
  }
  return (
    <Caja titulo={alta?.enlace ? 'Proteja su cuenta' : 'Código de seguridad'} antes={alta?.enlace && <Paso n={2} />}>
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
      {alta && !alta.enlace && <p className="mt-3">Su contraseña es correcta. Ahora abra en su teléfono la aplicación de códigos que usó al crear la cuenta, por ejemplo Google Authenticator o Aegis, y busque «{SITIO.nombre}». Escriba los 6 números que muestra: cambian cada 30 segundos.</p>}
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
