import datos from '../datos/territorio-sv.json'

export type Territorio = { codigo: string; nombre: string; nivel: number; padre: string | null }

export const TERRITORIOS: Territorio[] = (datos as [string, string, number, string | null][]).map(([codigo, nombre, nivel, padre]) => ({ codigo, nombre, nivel, padre }))
const indice = new Map(TERRITORIOS.map((t) => [t.codigo, t]))

export const territorio = (codigo: string) => indice.get(codigo)
export const hijos = (codigo: string) => TERRITORIOS.filter((t) => t.padre === codigo)

/** Del país al lugar. */
export function ruta(codigo: string): Territorio[] {
  const r: Territorio[] = []
  for (let t = indice.get(codigo); t; t = t.padre ? indice.get(t.padre) : undefined) r.unshift(t)
  return r
}

/** El lugar que trae un enlace compartido. Lo que no esté en la lista de territorios se ignora. */
export function lugarDelEnlace(p: URLSearchParams) {
  const t = indice.get(p.get('lugar') ?? ''), d = indice.get(p.get('departamento') ?? '')
  return {
    elegido: t?.nivel ? t.codigo : '', escala: (t?.nivel || 3) as 1 | 2 | 3,
    departamento: d?.nivel === 1 ? d.codigo : t && t.nivel > 1 ? ruta(t.codigo)[1]!.codigo : '',
  }
}
export const enlaceLugar = (camino: string, elegido: string, departamento: string) => (elegido ? `${camino}?lugar=${elegido}` : departamento ? `${camino}?departamento=${departamento}` : camino)

export function nombreZona(codigo: string): string {
  const t = indice.get(codigo)
  if (!t) return codigo
  if (t.nivel === 1) return `Departamento de ${t.nombre}`
  if (t.nivel === 2) return `Municipio de ${t.nombre}`
  if (t.nivel === 3) return `${t.nombre}, ${indice.get(t.padre!)?.nombre}`
  return t.nombre
}
