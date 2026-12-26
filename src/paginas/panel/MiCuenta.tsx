import { useState, type FormEvent } from 'react'
import { Aviso, Campo, useAccion } from '../../componentes/ui.tsx'
import { cambiarClave, type Cliente } from '../../lib/clientes.ts'

const VACIO = { actual: '', nueva: '', otra: '', codigo: '' }
/** Cambiar la contraseña. Pide la actual y un código del teléfono, aunque la sesión esté abierta. */
export function MiCuenta({ c }: { c: Cliente }) {
  const [f, setF] = useState(VACIO), [listo, setListo] = useState(false), { ocupado, error, hacer } = useAccion()
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    setListo(false)
    void hacer(async () => {
      if (f.nueva !== f.otra) throw new Error('Las dos contraseñas nuevas no son iguales. Escríbalas otra vez.')
      await cambiarClave(c, f.actual, f.nueva, f.codigo)
      setF(VACIO); setListo(true)
    })
  }
  const campo = (k: keyof typeof VACIO) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) })
  return (
    <section className="max-w-md">
      <h2>Cambiar mi contraseña</h2>
      <p className="mt-2 text-suave">Al cambiarla se cierran sus sesiones en otros equipos.</p>
      <form onSubmit={enviar} className="mt-5 space-y-5">
        <Campo etiqueta="Contraseña actual">{(p) => <input {...p} type="password" required autoComplete="current-password" {...campo('actual')} />}</Campo>
        <Campo etiqueta="Contraseña nueva" ayuda="Al menos 12 caracteres, con letras y números. No use una que ya tenga en otro sitio.">{(p) => <input {...p} type="password" required minLength={12} maxLength={200} autoComplete="new-password" {...campo('nueva')} />}</Campo>
        <Campo etiqueta="Escriba la nueva otra vez">{(p) => <input {...p} type="password" required minLength={12} maxLength={200} autoComplete="new-password" {...campo('otra')} />}</Campo>
        <Campo etiqueta="Código de 6 números" ayuda="El que muestra ahora su aplicación. Si acaba de usar uno para entrar, espere el siguiente.">{(p) => <input {...p} required inputMode="numeric" autoComplete="one-time-code" maxLength={7} {...campo('codigo')} />}</Campo>
        {error && <Aviso tipo="error">{error}</Aviso>}
        {listo && <Aviso tipo="bien">Contraseña cambiada. Úsela la próxima vez que entre.</Aviso>}
        <button className="boton-principal" disabled={ocupado}>Cambiar contraseña</button>
      </form>
      <h2 className="mt-10">Si pierde el teléfono</h2>
      <p className="mt-2">Escriba en otra aplicación de códigos la clave que guardó cuando activó la suya. Si no la guardó, pida a quien administra la plataforma un código para empezar de nuevo.</p>
    </section>
  )
}
