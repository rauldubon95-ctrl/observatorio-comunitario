import { useMemo, useState } from 'react'
import { numero, type DatosMapa } from '../lib/capas.ts'
import { leerInternet } from '../lib/resumen.ts'
import { ruta, territorio } from '../lib/territorio.ts'

const W = 460, H = 348, PISO = 306, X = (v: number) => 14 + (v / 100) * (W - 28)
/** Se escriben solo unos cuantos, para reconocer la gráfica. Los demás salen al tocar su círculo. */
const ROTULOS = ['SV-SS-CENTRO-SAN-SALVADOR', 'SV-SA-CENTRO-SANTA-ANA', 'SV-LI-ESTE-ANTIGUO-CUSCATLAN', 'SV-SM-CENTRO-SAN-MIGUEL', 'SV-SS-ESTE-SOYAPANGO']
const nombreDe = (c: string) => `${territorio(c)!.nombre} (${ruta(c)[1]!.nombre})`

/** Un círculo por distrito: más a la derecha, más hogares con internet; más grande, más hogares. */
export function Brecha({ capas }: { capas: DatosMapa }) {
  const [sobre, setSobre] = useState('')
  const b = useMemo(() => leerInternet(capas), [capas])
  const puntos = useMemo(() => {
    const puestos: { codigo: string; tasa: number; hogares: number; x: number; y: number; r: number }[] = [], medio = (PISO + 34) / 2
    // Primero los grandes, al centro; los demás se acomodan sin encimarse.
    for (const l of [...(b?.lugares ?? [])].sort((p, q) => q.hogares - p.hogares)) {
      const r = Math.max(2.2, Math.sqrt(l.hogares) / 13), x = X(l.tasa), libre = (y: number) => puestos.every((p) => Math.hypot(p.x - x, p.y - y) >= p.r + r + 0.4)
      let y = medio
      for (let paso = 0; paso < 600 && !libre(y); paso++) y = medio + ((paso % 2 ? 1 : -1) * Math.ceil(paso / 2)) / 2
      puestos.push({ ...l, x, y, r })
    }
    return puestos
  }, [b])
  if (!b) return null
  const ver = puntos.find((p) => p.codigo === sobre)
  return (
    <>
      <ul className="texto mt-3 list-disc space-y-2 pl-5">{b.frases.map((f) => <li key={f}>{f}</li>)}</ul>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-6 w-full max-w-3xl" role="img" aria-label={`Un círculo por distrito, según sus hogares con internet. Promedio del país: ${numero(b.nacional, 1)} %. Distrito a la mitad: ${numero(b.mitad, 1)} %.`} onPointerLeave={() => setSobre('')}>
        {[0, 20, 40, 60, 80, 100].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1="30" y2={PISO} className="stroke-linea" strokeWidth="0.7" /><text x={X(v)} y={PISO + 14} textAnchor="middle" className="fill-suave text-[10.5px]">{v}{v === 100 ? ' %' : ''}</text></g>)}
        <text x={W / 2} y={PISO + 32} textAnchor="middle" className="fill-tinta text-[11.5px] font-semibold">Hogares con internet en la casa, de cada 100</text>
        {puntos.map((p) => <circle key={p.codigo} cx={p.x} cy={p.y} r={p.r} className={p.tasa < b.nacional ? 'fill-maiz stroke-white' : 'fill-anil-4 stroke-white'} strokeWidth="0.6" />)}
        {([[b.mitad, ['Distrito', `a la mitad: ${numero(b.mitad, 1)}`], 'end', -4], [b.nacional, ['Promedio', `del país: ${numero(b.nacional, 1)}`], 'start', 4]] as const).map(([v, [arriba, abajo], ancla, d]) => <g key={ancla}><line x1={X(v)} x2={X(v)} y1="2" y2={PISO} className="stroke-tinta" strokeWidth="1.2" strokeDasharray="4 3" /><text y="11" textAnchor={ancla} className="fill-tinta text-[11.5px] font-bold"><tspan x={X(v) + d}>{arriba}</tspan><tspan x={X(v) + d} dy="13">{abajo}</tspan></text></g>)}
        {puntos.filter((p) => ROTULOS.includes(p.codigo)).map((p) => <text key={p.codigo} x={p.x} y={p.y + (p.r > 12 ? 3.5 : -p.r - 3)} textAnchor="middle" paintOrder="stroke" strokeWidth="3" strokeLinejoin="round" className="fill-tinta stroke-white/90 text-[10px] font-bold">{territorio(p.codigo)!.nombre}</text>)}
        {ver && <circle cx={ver.x} cy={ver.y} r={ver.r + 2} className="fill-none stroke-tinta" strokeWidth="2" />}
        {puntos.map((p) => <circle key={p.codigo} cx={p.x} cy={p.y} r={Math.max(6, p.r)} className="fill-transparent" onPointerEnter={() => setSobre(p.codigo)} onClick={() => setSobre(p.codigo)} />)}
      </svg>
      <p className="mt-1 min-h-6" aria-live="polite">{ver ? <><strong>{nombreDe(ver.codigo)}</strong>: {numero(ver.tasa, 1)} de cada 100 hogares, entre {numero(ver.hogares)} hogares.</> : <span className="text-suave">Cada círculo es un distrito; más grande, más hogares. En amarillo, los que están debajo del promedio. Toque uno para ver su nombre.</span>}</p>
    </>
  )
}
