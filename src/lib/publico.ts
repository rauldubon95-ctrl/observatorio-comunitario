// Lo que usa una visita sin cuenta. No carga la biblioteca de sesiones.
export const API: string = import.meta.env.VITE_SUPABASE_URL ?? ''
export const CLAVE: string = import.meta.env.VITE_SUPABASE_CLAVE_PUBLICA ?? ''

export async function consultar<T>(funcion: string, args: Record<string, unknown> = {}): Promise<T> {
  let r: Response
  try {
    r = await fetch(`${API}/rest/v1/rpc/${funcion}`, {
      method: 'POST',
      headers: { apikey: CLAVE, 'Content-Type': 'application/json', 'Content-Profile': 'api' },
      body: JSON.stringify(args),
    })
  } catch {
    throw new Error('No se pudo conectar. Revise su señal e intente de nuevo.')
  }
  const cuerpo = await r.json().catch(() => null)
  if (!r.ok) throw new Error(cuerpo?.hint ? cuerpo.message : 'El servicio no respondió. Intente más tarde.')
  return cuerpo as T
}
