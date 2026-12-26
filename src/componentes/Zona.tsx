import { hijos } from '../lib/territorio.ts'
import type { Muestra } from '../lib/fondos.ts'
import { Campo } from './ui.tsx'

export const ElegirDepartamento = ({ valor, cambiar, etiqueta = 'Departamento' }: { valor: string; cambiar: (d: string) => void; etiqueta?: string }) => (
  <Campo etiqueta={etiqueta}>{(p) => <select {...p} value={valor} onChange={(e) => cambiar(e.target.value)}><option value="">Todo El Salvador</option>{hijos('SV').map((t) => <option key={t.codigo} value={t.codigo}>{t.nombre}</option>)}</select>}</Campo>
)
export const Marcar = ({ texto, valor, cambiar, muestra }: { texto: string; valor: boolean; cambiar: (v: boolean) => void; muestra?: Muestra['color'] }) => (
  <label className="flex min-h-11 items-center gap-2 text-sm sm:min-h-8"><input type="checkbox" className="size-5 accent-anil-5" checked={valor} onChange={(e) => cambiar(e.target.checked)} />{muestra && <span className="size-3 rounded-full" style={{ backgroundColor: muestra }} aria-hidden />}{texto}</label>
)
/** Barras acostadas con su número. Si se pasa «elegir», cada una filtra. */
export function Barras({ titulo, datos, elegir }: { titulo: string; datos: { clave: string; nombre: string; n: number; color?: string }[]; elegir?: (clave: string) => void }) {
  const mayor = Math.max(1, ...datos.map((d) => d.n))
  return (
    <div>
      <h3 className="text-base">{titulo}</h3>
      <ul className="mt-2 space-y-1 text-sm">
        {datos.map((d) => {
          const fila = <><span className="w-40 shrink-0 text-left sm:w-48">{d.nombre}</span><span className="flex flex-1 items-center gap-2"><span className="h-3.5 min-w-0.5 rounded-r-sm" style={{ width: `${(d.n / mayor) * 82}%`, backgroundColor: d.color ?? 'var(--color-anil-4)' }} aria-hidden /><strong>{d.n}</strong></span></>
          return <li key={d.clave}>{elegir ? <button type="button" className="flex min-h-7 w-full items-center gap-2 rounded-sm hover:bg-anil-0" onClick={() => elegir(d.clave)}>{fila}</button> : <span className="flex min-h-7 items-center gap-2">{fila}</span>}</li>
        })}
      </ul>
    </div>
  )
}
export const Hallazgos = ({ frases, titulo = 'Qué muestra el registro' }: { frases: string[]; titulo?: string }) => (frases.length ? (
  <div><h2 className="border-b-2 border-tinta pb-2">{titulo}</h2><ul className="mt-3 list-disc space-y-2.5 pl-5">{frases.map((f) => <li key={f}>{f}</li>)}</ul></div>
) : null)
