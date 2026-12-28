import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { NIVELES } from '../lib/capas.ts'
import { ruta, territorio } from '../lib/territorio.ts'
import type { Nivel } from '../lib/tipos.ts'
import type { Caja } from '../lib/dibujo.ts'
import { ALTO, ANCHO } from '../lib/dibujo.ts'
import { encuadre, TODO, type Vista } from './acercar.ts'
import { PAIS } from '../sitio.ts'

/** «distrito de San Fernando, Morazán»: hay lugares que se llaman igual en dos departamentos. */
export const lugarDe = (codigo: string) => { const t = territorio(codigo); return t && t.nivel ? `${NIVELES[t.nivel as Nivel].uno} de ${t.nombre}${t.nivel > 1 ? `, ${ruta(codigo)[1]!.nombre}` : ''}` : undefined }

/** Recuerda a qué territorio se acercó el mapa y permite subir de nivel. */
export function useFoco(silueta: ((codigo: string) => { d: string; caja: Caja } | null) | undefined, viajar: (v: Vista) => void, vista: Vista, elegido = '') {
  const { k } = vista
  const [foco, setFoco] = useState(''), visto = useRef(''), recien = useRef(false)
  const zona = useMemo(() => (foco && silueta ? silueta(foco) : null), [foco, silueta])
  const enfocar = (codigo: string) => {
    const z = codigo ? silueta?.(codigo) : null
    recien.current = !!z
    setFoco(z ? codigo : '')
    viajar(z ? encuadre(z.caja) : TODO)
  }
  // Al alejar del todo se olvida el lugar, salvo que sea tan grande que ya ocupaba el mapa entero.
  // Tampoco si se acaba de elegir y el mapa todavía venía alejándose.
  useEffect(() => {
    if (k > 1) recien.current = false
    else if (zona && encuadre(zona.caja).k > 1 && !recien.current) setFoco('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k])
  // Lo que se elige en el mapa o en una lista también acerca. Si luego se mueve a mano, se respeta.
  useEffect(() => {
    if (!silueta) return
    if (elegido && elegido !== visto.current) {
      // Quien ya está viendo una calle de ese lugar y la toca no quiere que el mapa se aleje.
      const z = silueta(elegido), x = vista.x + ANCHO / k / 2, y = vista.y + ALTO / k / 2
      if (z && k > encuadre(z.caja).k * 1.5 && x > z.caja[0][0] && x < z.caja[1][0] && y > z.caja[0][1] && y < z.caja[1][1]) setFoco(elegido)
      else enfocar(elegido)
    }
    visto.current = elegido
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elegido, silueta])
  return { foco: zona ? foco : '', contorno: zona?.d, enfocar }
}

/** El camino del país al lugar. Cada nombre acerca el mapa a ese nivel. */
export function Camino({ departamento, foco, enfocar, ayuda, children }: { departamento: string; foco: string; enfocar: (codigo: string) => void; ayuda: string; children?: ReactNode }) {
  const lista = ruta(foco || departamento || PAIS.codigo).slice(departamento ? 1 : 0), fila = useRef<HTMLOListElement>(null)
  useEffect(() => { if (fila.current) fila.current.scrollLeft = fila.current.scrollWidth }, [foco, departamento])
  return (
    <div className="mb-2 flex items-center justify-between gap-3 print:hidden">
    <nav aria-label="Acercar el mapa por nivel" className="flex min-w-0 flex-wrap items-center gap-x-3 text-sm">
      <ol ref={fila} className="flex min-w-0 items-center overflow-x-auto whitespace-nowrap">
        {lista.map((t, n) => (
          <li key={t.codigo} className="flex items-center">
            {n > 0 && <span aria-hidden className="px-1 text-suave">›</span>}
            <button type="button" aria-current={n === lista.length - 1 ? 'location' : undefined} className={`min-h-11 px-1 sm:min-h-8 ${n === lista.length - 1 ? 'font-bold' : 'text-anil-4 underline underline-offset-3'}`} onClick={() => enfocar(n ? t.codigo : '')}>{territorio(t.codigo)!.nombre}</button>
          </li>
        ))}
      </ol>
      {lista.length === 1 && <span className="text-suave">{ayuda}</span>}
    </nav>
    {children}
    </div>
  )
}

export function Botones({ k, tope, paso, todo }: { k: number; tope: number; paso: (por: number) => void; todo: () => void }) {
  const boton = 'flex size-11 items-center justify-center rounded-md border border-suave bg-white text-xl font-bold text-tinta shadow-sm hover:bg-anil-0 disabled:text-suave/50 sm:size-9'
  return (
    <div className="absolute top-2 right-2 flex flex-col gap-1.5 print:hidden">
      <button type="button" className={boton} aria-label="Acercar" disabled={k >= tope} onClick={() => paso(2)}>+</button>
      <button type="button" className={boton} aria-label="Alejar" disabled={k <= 1} onClick={() => paso(1 / 2)}>−</button>
      {k > 1 && <button type="button" className={`${boton} text-sm!`} aria-label="Ver todo el mapa" onClick={todo}><svg viewBox="0 0 16 16" width="16" height="16" className="fill-none stroke-current" strokeWidth={2} aria-hidden><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" /></svg></button>}
    </div>
  )
}
export const Pista = () => <p role="status" className="pointer-events-none absolute top-2 left-2 z-10 mr-16 rounded-md bg-tinta px-3 py-2 text-sm text-white print:hidden">Para acercar, toque un lugar o use Ctrl y la rueda.</p>
