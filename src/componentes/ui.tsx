import { contarDescarga, type Descargado } from '../lib/contar.ts'
import { useCallback, useEffect, useId, useState, type ReactNode } from 'react'
import { PAIS } from '../sitio.ts'

export function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: ReactNode; children: (p: { id: string; 'aria-describedby'?: string; className: string }) => ReactNode }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">{etiqueta}</label>
      {ayuda && <p id={`${id}-a`} className="mb-1.5 text-sm text-suave">{ayuda}</p>}
      {children({ id, 'aria-describedby': ayuda ? `${id}-a` : undefined, className: 'campo' })}
    </div>
  )
}

export function Aviso({ tipo = 'dato', children }: { tipo?: 'dato' | 'error' | 'bien' | 'cuidado'; children: ReactNode }) {
  const c = { dato: 'border-anil-3 bg-anil-0', error: 'border-alerta bg-red-50 text-alerta', bien: 'border-izote bg-green-50', cuidado: 'border-maiz bg-amber-50' }[tipo]
  return <div role={tipo === 'error' ? 'alert' : 'status'} className={`border-l-4 px-4 py-3 ${c}`}>{children}</div>
}

/** Tabla que se desliza de lado cuando no cabe, también con el teclado. */
export const Tabla = ({ nombre, children }: { nombre: string; children: ReactNode }) => (
  <div role="region" aria-label={nombre} tabIndex={0} className="mt-4 overflow-x-auto"><table className="w-full text-left">{children}</table></div>
)

export function Opciones({ nombre, leyenda, valores, valor, cambiar }: { nombre: string; leyenda: string; valores: Record<string, string>; valor: string; cambiar: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-semibold">{leyenda}</legend>
      <div className="flex flex-wrap gap-1.5 sm:gap-2">
        {Object.entries(valores).map(([k, texto]) => (
          <label key={k} className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-suave px-2 sm:gap-2 sm:px-3 has-checked:border-anil-5 has-checked:bg-anil-0 has-focus-visible:outline-3 has-focus-visible:outline-maiz">
            <input type="radio" name={nombre} checked={valor === k} onChange={() => cambiar(k)} className="accent-anil-5" />{texto}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Botones para bajar algo en PDF, PNG o JPG. El archivo se arma en el navegador. */
export function Descarga({ que, tipo, crear, ayuda }: { que: string; tipo: Descargado; crear: (f: 'pdf' | 'png' | 'jpg') => Promise<void>; ayuda?: string }) {
  const { ocupado, error, hacer } = useAccion()
  return (
    <div className="print:hidden">
      <p className="font-semibold">Descargar {que}</p>
      <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label={`Descargar ${que}`}>
        {(['pdf', 'png', 'jpg'] as const).map((f) => <button key={f} type="button" className="boton-normal" disabled={ocupado} onClick={() => void hacer(async () => { await crear(f); contarDescarga(`${tipo}_${f}`) })}>{f.toUpperCase()}</button>)}
      </div>
      {ayuda && <p className="mt-1.5 text-sm text-suave">{ayuda}</p>}
      {error && <div className="mt-2"><Aviso tipo="error">{error}</Aviso></div>}
    </div>
  )
}

export const mensajeDe = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un problema. Intente de nuevo.')

/** Ejecuta una acción mostrando que trabaja y, si falla, por qué. */
export function useAccion() {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hacer = useCallback(async (f: () => Promise<unknown>) => {
    setOcupado(true)
    setError(null)
    try {
      await f()
      return true
    } catch (e) {
      setError(mensajeDe(e))
      return false
    } finally {
      setOcupado(false)
    }
  }, [])
  return { ocupado, error, hacer, setError }
}

export function useCarga<T>(f: () => Promise<T>, dependencias: unknown[]) {
  const [estado, setEstado] = useState<{ datos?: T; error?: string }>({})
  const [vuelta, setVuelta] = useState(0)
  useEffect(() => {
    let vigente = true
    f().then((datos) => vigente && setEstado({ datos }), (e) => vigente && setEstado({ error: mensajeDe(e) }))
    return () => { vigente = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dependencias, vuelta])
  return { ...estado, recargar: useCallback(() => setVuelta((v) => v + 1), []) }
}

export const fechaCorta = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(PAIS.idioma, { day: 'numeric', month: 'short', year: 'numeric' })
export const fechaLarga = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(PAIS.idioma, { day: 'numeric', month: 'long', year: 'numeric' })
export const mes = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(PAIS.idioma, { month: 'long', year: 'numeric' })
