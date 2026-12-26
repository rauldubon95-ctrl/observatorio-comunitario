import { useState, type FormEvent } from 'react'
import { Aviso, Campo, useAccion } from '../../componentes/ui.tsx'
import { borrarTodo, Boveda } from '../../lib/boveda.ts'

export function Abrir({ abrir, borrada }: { abrir: (b: Boveda) => void; borrada: () => void }) {
  const [clave, setClave] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const { ocupado, error, hacer } = useAccion()
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void hacer(async () => {
      const r = await Boveda.abrir(clave)
      setClave('')
      if (typeof r !== 'number') return abrir(r)
      if (r <= 0) { borrada(); return }
      throw new Error(`La clave no es correcta. Quedan ${r} ${r === 1 ? 'intento' : 'intentos'} antes de borrar todo.`)
    })
  }
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1>Abrir</h1>
      <form onSubmit={enviar} className="mt-6 space-y-5">
        <Campo etiqueta="Clave de este teléfono">{(p) => <input {...p} type="password" required value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="current-password" />}</Campo>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <button className="boton-principal w-full" disabled={ocupado}>{ocupado ? 'Abriendo…' : 'Abrir'}</button>
      </form>
      <div className="mt-12 border-t border-linea pt-5">
        {!confirmar ? <button type="button" className="boton-normal" onClick={() => setConfirmar(true)}>Borrar todo de este teléfono</button> : (
          <div className="space-y-3">
            <p>Se borrarán la sesión, los folios y los reportes que no haya enviado. Los ya enviados siguen con su organización.</p>
            <div className="flex gap-3">
              <button type="button" className="boton-peligro" onClick={() => void borrarTodo().then(borrada)}>Sí, borrar todo</button>
              <button type="button" className="boton-normal" onClick={() => setConfirmar(false)}>Cancelar</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
