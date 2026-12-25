import type pg from 'pg'
export const LOCAL: string
export function esLocal(url: string): boolean
export function conectar(url?: string): Promise<pg.Client>
