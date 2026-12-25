import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Boveda } from './boveda.ts'
import { API, CLAVE } from './publico.ts'

export type Cliente = SupabaseClient<any, 'api', 'api'>

/** Personal de organizaciones: la sesión termina al cerrar la pestaña. */
let personal: Cliente | undefined
export const clientePersonal = (): Cliente =>
  (personal ??= createClient(API, CLAVE, { db: { schema: 'api' }, auth: { storage: sessionStorage, storageKey: 'personal', detectSessionInUrl: false } }))

/** Quien recolecta: la sesión vive cifrada dentro de la bóveda del teléfono. */
export const clienteRecolector = (boveda: Boveda): Cliente =>
  createClient(API, CLAVE, {
    db: { schema: 'api' },
    auth: {
      storageKey: 'sesion', detectSessionInUrl: false,
      storage: {
        getItem: async (k) => (await boveda.leer<string>(k)) ?? null,
        setItem: (k, v) => boveda.escribir(k, v),
        removeItem: (k) => boveda.quitar(k),
      },
    },
  })

export class ErrorServidor extends Error {
  constructor(mensaje: string, readonly pista: string | null) { super(mensaje) }
}

export async function llamar<T = unknown>(c: Cliente, funcion: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await c.rpc(funcion, args)
  if (error) throw error.hint ? new ErrorServidor(error.message, error.hint) : new ErrorServidor('No se pudo conectar. Revise su señal e intente de nuevo.', null)
  return data as T
}
