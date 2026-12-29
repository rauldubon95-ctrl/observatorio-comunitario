import { useCallback, useRef, useState, type ReactNode } from 'react'
import type { Dibujo } from '../lib/graficas.ts'

const FUERTE = { medio: 'middle', fin: 'end' } as const
/** Pone en la página una gráfica de `graficas.ts`, al ancho que haya, con la letra siempre del mismo tamaño.
 *  Si tiene años, al pasar el dedo o el cursor (o con las flechas del teclado) se lee el valor de cada uno. */
export function Grafica({ describe, dibujar, leer }: { describe: string; dibujar: (ancho: number) => Dibujo; leer?: (i: number) => ReactNode }) {
  const [ancho, setAncho] = useState(0), [i, setI] = useState(-1), ojo = useRef<ResizeObserver>(undefined)
  const medir = useCallback((e: HTMLDivElement | null) => { ojo.current?.disconnect(); if (!e) return; ojo.current = new ResizeObserver(([x]) => setAncho(Math.round(x!.contentRect.width))); ojo.current.observe(e) }, [])
  const g = ancho ? dibujar(ancho) : undefined, xs = g?.xs ?? [], vivo = Boolean(leer && xs.length), n = Math.min(i, xs.length - 1)
  const cercano = (x: number) => xs.reduce((mejor, v, k) => (Math.abs(v - x) < Math.abs(xs[mejor]! - x) ? k : mejor), 0)
  return (
    <div ref={medir}>
      {g && <svg viewBox={`0 0 ${g.ancho} ${g.alto}`} width={g.ancho} height={g.alto} className="block max-w-full touch-pan-y" role="img" aria-label={describe} tabIndex={vivo ? 0 : undefined}
        onPointerMove={vivo ? (e) => setI(cercano(e.clientX - e.currentTarget.getBoundingClientRect().left)) : undefined} onPointerDown={vivo ? (e) => setI(cercano(e.clientX - e.currentTarget.getBoundingClientRect().left)) : undefined}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setI(-1) }}
        onKeyDown={vivo ? (e) => { const paso = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (paso) { e.preventDefault(); setI(n < 0 ? (paso > 0 ? 0 : xs.length - 1) : Math.max(0, Math.min(xs.length - 1, n + paso))) } } : undefined}>
        {vivo && n >= 0 && <line x1={xs[n]} x2={xs[n]} y1="0" y2={g.alto - 24} className="stroke-suave" strokeWidth="1" strokeDasharray="3 3" />}
        {g.trazos.map((t, k) => t.tipo === 'ruta' ? <path key={k} d={t.d} fill={t.grosor ? 'none' : t.color} stroke={t.grosor ? t.color : 'none'} strokeWidth={t.grosor} strokeLinejoin="round" strokeLinecap="round" />
          : t.tipo === 'rect' ? <rect key={k} x={t.x} y={t.y} width={t.ancho} height={t.alto} fill={t.color} />
          : t.tipo === 'circulo' ? <circle key={k} cx={t.x} cy={t.y} r={t.r} fill={t.color} stroke={t.borde ?? '#fff'} strokeWidth={t.borde ? 2 : 1.5} />
          : <text key={k} x={t.x} y={t.y} fontSize={t.tam} fill={t.color} fontWeight={t.negrita ? 700 : 400} textAnchor={t.ancla && FUERTE[t.ancla]} paintOrder="stroke" stroke="#fff" strokeWidth={t.negrita ? 4 : 0} strokeLinejoin="round">{t.texto}</text>)}
      </svg>}
      {vivo && <p className="mt-1 min-h-10 text-sm sm:min-h-6" aria-live="polite">{n >= 0 && leer!(n)}</p>}
    </div>
  )
}
export const Llave = ({ partes }: { partes: { color: string; texto: string; forma?: 'hueco' | 'triangulo' }[] }) => (
  <ul className="mt-2 mb-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">{partes.map((p) => <li key={p.texto} className="flex items-center gap-1.5"><svg viewBox="0 0 12 12" className="size-3" aria-hidden>{p.forma === 'triangulo' ? <path d="M6 1 11 11H1Z" fill={p.color} /> : <circle cx="6" cy="6" r="5" fill={p.forma ? '#fff' : p.color} stroke={p.color} strokeWidth="2" />}</svg>{p.texto}</li>)}</ul>
)
