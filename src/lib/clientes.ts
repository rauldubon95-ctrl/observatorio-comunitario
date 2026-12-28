import type { Boveda } from './boveda.ts'
import { ErrorServidor, pedir } from './publico.ts'
export { ErrorServidor } from './publico.ts'

/** La ficha de sesión: un número al azar que el servidor entrega y que aquí solo se guarda. */
export type Cliente = { leer: () => Promise<string | null>; guardar: (ficha: string | null) => Promise<void> }

/** Personal de organizaciones: la sesión termina al cerrar la pestaña. */
const personal: Cliente = {
  leer: async () => sessionStorage.getItem('ficha'),
  guardar: async (f) => (f ? sessionStorage.setItem('ficha', f) : sessionStorage.removeItem('ficha')),
}
export const clientePersonal = (): Cliente => personal

/** Quien recolecta: la ficha vive cifrada dentro de la bóveda del teléfono. */
export const clienteRecolector = (boveda: Boveda): Cliente => ({
  leer: async () => (await boveda.leer<string>('sesion')) ?? null,
  guardar: async (f) => { await (f ? boveda.escribir('sesion', f) : boveda.quitar('sesion')) },
})

export const llamar = async <T = unknown>(c: Cliente, funcion: string, args: Record<string, unknown> = {}): Promise<T> =>
  pedir<T>(funcion, args, await c.leer())

type Acceso = { ficha: string }
const abrir = async (c: Cliente, accion: string, datos: Record<string, unknown>) => {
  const { ficha } = await pedir<Acceso>(`cuenta/${accion}`, datos, await c.leer())
  await c.guardar(ficha)
}
export const crearCuenta = (c: Cliente, correo: string, clave: string, codigo: string) => abrir(c, 'crear', { correo, clave, codigo })
/** Para qué sirve un código, antes de pedir datos. «null»: no existe, ya se usó, venció o fue anulado. */
export const revisarCodigo = async (codigo: string) => (await pedir<{ tipo: 'invitacion' | 'acceso' | 'recolectar' | null }>('revisar_codigo', { p_codigo: codigo })).tipo
export const canjear = (c: Cliente, codigo: string, nombre: string, cargo: string) => llamar<{ ok: boolean; motivo?: string }>(c, 'canjear_invitacion', { p_codigo: codigo, p_nombre: nombre, p_cargo: cargo })
export const entrar = (c: Cliente, correo: string, clave: string) => abrir(c, 'entrar', { correo, clave })
export const unirse = (c: Cliente, codigo: string) => abrir(c, 'unirse', { codigo })
export const confirmarFactor = (c: Cliente, codigo: string) => abrir(c, 'confirmar', { codigo })
export const cambiarClave = (c: Cliente, actual: string, nueva: string, codigo: string) => abrir(c, 'cambiar', { actual, nueva, codigo })
export const iniciarFactor = (c: Cliente) => llamar<{ activo: true } | { activo: false; secreto: string; correo: string }>(c, 'cuenta/factor')

/** Cierra la sesión en el servidor y la olvida aquí, haya señal o no. */
export async function salir(c: Cliente): Promise<void> {
  await llamar(c, 'cuenta/salir').catch((e) => { if (!(e instanceof ErrorServidor)) throw e })
  await c.guardar(null)
}
