import { hijos, ruta } from '../lib/territorio.ts'
import { Campo } from './ui.tsx'
import { PAIS } from '../sitio.ts'

const NIVELES = ['Departamento', 'Municipio', 'Distrito']

/** Elige un territorio de mayor a menor. «valor» es el código de lo último que se eligió. */
export function Lugar({ valor, cambiar, hasta = 3, desde = 1 }: { valor: string; cambiar: (codigo: string) => void; hasta?: number; /** Nivel mínimo que hace falta elegir. */ desde?: number }) {
  const elegidos = ruta(valor)
  return NIVELES.slice(0, hasta).map((nombre, i) => {
    const padre = i ? elegidos[i]?.codigo : PAIS.codigo
    return (
      <Campo key={nombre} etiqueta={i < desde ? nombre : `${nombre} (opcional)`}>{(p) => (
        <select {...p} disabled={!padre} value={elegidos[i + 1]?.codigo ?? ''} onChange={(e) => cambiar(e.target.value || (i ? padre! : ''))}>
          <option value="">{i < desde ? 'Elija' : 'No indicar'}</option>
          {padre && hijos(padre).map((t) => <option key={t.codigo} value={t.codigo}>{t.nombre}</option>)}
        </select>)}</Campo>
    )
  })
}
