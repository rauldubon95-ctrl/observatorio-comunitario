declare module '*/scripts/respaldo.mjs' {
  export const TABLAS: Record<string, string>
  export function crear(url: string, clave: string): Promise<{ archivo: Buffer; filas: Record<string, number> }>
  export function abrir(archivo: Buffer, clave: string): { datos: Record<string, unknown[]> }
  export function restaurar(url: string, clave: string, archivo: Buffer): Promise<Record<string, number>>
}
declare module '*/scripts/series/construir.mjs' {
  export function construir(): import('./lib/series.ts').ArchivoSeries
  export function edades(): import('./lib/series.ts').ArchivoEdades
}
