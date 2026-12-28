import { consultar } from './publico.ts'
import { nombreZona } from './territorio.ts'
import type { Cita, FuenteHistorica, Hecho } from './tipos.ts'
import { PAIS } from '../sitio.ts'

export type Historia = { fuentes: FuenteHistorica[]; hechos: Hecho[] }
let pedida: Promise<Historia> | undefined
/** Se pide una vez por visita: la usan la pestaña Historia y las fichas de cada territorio. */
export const cargarHistoria = () => (pedida ??= consultar<Historia>('historia').catch((e) => { pedida = undefined; throw e }))

export const RESPALDO = { 3: 'Investigación internacional', 2: 'Informe oficial o académico', 1: 'Recopilación de organizaciones y prensa' } as const
export const respaldoDe = (h: Hecho, fuentes: FuenteHistorica[]) => Math.max(...h.fuentes.map((c) => fuentes.find((f) => f.codigo === c.fuente)?.respaldo ?? 1)) as 1 | 2 | 3
/** Dentro de ese territorio. */
export const ocurrioEn = (h: Hecho, zona: string) => !!h.territorio && (h.territorio === zona || h.territorio.startsWith(`${zona}-`))

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export function fechaHecho({ desde, hasta }: Pick<Hecho, 'desde' | 'hasta'>): string {
  const [a, m, d] = desde.split('-').map(Number) as [number, number, number], [a2, m2, d2] = hasta.split('-').map(Number) as [number, number, number]
  if (desde === hasta) return `${d} de ${MESES[m - 1]} de ${a}`
  if (a === a2 && m === m2) return `${d} al ${d2} de ${MESES[m - 1]} de ${a}`
  return `${d} de ${MESES[m - 1]}${a === a2 ? '' : ` de ${a}`} al ${d2} de ${MESES[m2 - 1]} de ${a2}`
}
const numero = new Intl.NumberFormat(PAIS.idioma)
/** Lo que dice cada fuente, tal como lo dice. Sin cifra no se inventa una. */
export function victimas(h: Hecho): string {
  const v = h.fuentes.flatMap((c: Cita) => [c.minimo, c.maximo]).filter((n): n is number => n !== null)
  if (!v.length) return 'Sin cifra en las fuentes'
  const [a, b] = [Math.min(...v), Math.max(...v)], abierta = h.fuentes.some((c) => c.minimo !== null && c.maximo === null)
  return a !== b ? `De ${numero.format(a)} a ${numero.format(b)} víctimas, según la fuente` : `${abierta ? 'Al menos ' : ''}${numero.format(a)} víctimas`
}
export const donde = (h: Hecho) => [h.lugar, h.territorio && nombreZona(h.territorio)].filter(Boolean).join('. ')
export const PRECISION: Record<Hecho['precision'], string> = {
  lugar: 'Ubicado por el nombre del cantón, el caserío o la hacienda. No es el punto exacto.', distrito: 'Ubicado solo por distrito: el punto está en el centro del distrito.',
  municipio: 'Ubicado solo por municipio.', departamento: 'Las fuentes solo permiten ubicarlo por departamento. No aparece en el mapa.', sin_ubicar: 'Las fuentes no permiten ubicarlo en un territorio. No aparece en el mapa.',
}
/** La cita de una fuente en una frase: «Registro de Equipo Maíz: 17 víctimas». */
export function loQueDice(c: Cita): string {
  const t = c.detalle || 'la registra', cifra = c.minimo !== null && !/\d|sin cifra/.test(t) ? `: ${numero.format(c.minimo)}${c.maximo !== null && c.maximo !== c.minimo ? ` a ${numero.format(c.maximo)}` : ''} víctimas` : ''
  return `${t[0]!.toUpperCase()}${t.slice(1)}${cifra}.`
}
