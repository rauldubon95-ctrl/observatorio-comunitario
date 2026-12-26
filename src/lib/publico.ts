// Toda petición al servidor pasa por aquí. Es el mismo sitio de la página: no intervienen terceros.
export class ErrorServidor extends Error {
  constructor(mensaje: string, readonly pista: string | null, readonly estado = 0) { super(mensaje) }
}
const SIN_SENAL = 'No se pudo conectar. Revise su señal e intente de nuevo.'

export async function pedir<T>(accion: string, datos: Record<string, unknown> = {}, ficha?: string | null): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api/${accion}`, {
      method: 'POST', credentials: 'omit', cache: 'no-store', body: JSON.stringify(datos),
      headers: { 'Content-Type': 'application/json', ...(ficha ? { Authorization: `Bearer ${ficha}` } : {}) },
    } as RequestInit)
  } catch {
    throw new ErrorServidor(SIN_SENAL, null)
  }
  const cuerpo = (await r.json().catch(() => null)) as { mensaje?: string; pista?: string } | null
  if (!r.ok) throw new ErrorServidor(cuerpo?.mensaje ?? 'El servicio no respondió. Intente más tarde.', cuerpo?.pista ?? null, r.status)
  return cuerpo as T
}

/** Lo que usa una visita sin cuenta. */
export const consultar = pedir
