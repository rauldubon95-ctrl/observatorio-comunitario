import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Aviso, Campo, useAccion } from '../../componentes/ui.tsx'
import { borrarTodo, Boveda, LARGO_MINIMO } from '../../lib/boveda.ts'
import { clienteRecolector, llamar } from '../../lib/clientes.ts'
import { leerCodigo } from '../../lib/folio.ts'

export function Unirse({ codigoInicial, listo }: { codigoInicial: string; listo: (b: Boveda) => void }) {
  const [codigo, setCodigo] = useState(codigoInicial)
  const [clave, setClave] = useState('')
  const [otra, setOtra] = useState('')
  const [acepta, setAcepta] = useState(false)
  const { ocupado, error, hacer } = useAccion()

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void hacer(async () => {
      const limpio = leerCodigo(codigo)
      if (!limpio) throw new Error('El código tiene 20 letras y números. Revise que esté completo.')
      if (clave !== otra) throw new Error('Las dos claves no son iguales.')
      const boveda = await Boveda.crear(clave)
      try {
        const c = clienteRecolector(boveda)
        const { error } = await c.auth.signInAnonymously()
        if (error) throw new Error(error.status === 429 ? 'Se unieron muchas personas desde esta conexión. Espere una hora o use otra red.' : 'No se pudo conectar. Para unirse necesita señal; después podrá trabajar sin ella.')
        const r = await llamar<{ ok: boolean; motivo?: string }>(c, 'canjear_invitacion', { p_codigo: limpio })
        if (!r.ok) throw new Error(r.motivo)
        void c.auth.stopAutoRefresh()
        history.replaceState(null, '', '/recolectar')
        listo(boveda)
      } catch (x) {
        boveda.cerrar()
        await borrarTodo()
        throw x
      }
    })
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <h1>Unirse para recolectar</h1>
      <p className="mt-2 text-suave">Use la invitación que le dio su organización. No le pediremos nombre, teléfono ni correo.</p>
      <form onSubmit={enviar} className="mt-6 space-y-5">
        <Campo etiqueta="Código de invitación">{(p) => <input {...p} required value={codigo} onChange={(e) => setCodigo(e.target.value)} autoCapitalize="characters" autoComplete="off" spellCheck={false} />}</Campo>
        <Campo etiqueta="Cree una clave para este teléfono" ayuda={`Al menos ${LARGO_MINIMO} letras. Mejor tres o cuatro palabras que recuerde. No use su fecha de nacimiento. Si la olvida, necesitará otra invitación.`}>
          {(p) => <input {...p} type="password" required minLength={LARGO_MINIMO} value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="new-password" />}</Campo>
        <Campo etiqueta="Escriba la clave otra vez">{(p) => <input {...p} type="password" required value={otra} onChange={(e) => setOtra(e.target.value)} autoComplete="new-password" />}</Campo>
        <label className="flex gap-3">
          <input type="checkbox" required checked={acepta} onChange={(e) => setAcepta(e.target.checked)} className="mt-1.5 size-5 shrink-0 accent-anil-5" />
          <span>Leí el <Link to="/privacidad" target="_blank">aviso de privacidad</Link>. Entiendo que no debo escribir nombres ni datos de personas, y que esto no es anonimato total.</span>
        </label>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <button className="boton-principal w-full" disabled={ocupado}>{ocupado ? 'Uniéndose…' : 'Unirme'}</button>
      </form>
    </div>
  )
}
