import type { EstadoReporte } from './tipos.ts'

export type DatosReporte = {
  levantamiento: string
  categoria: string
  territorio: string
  desde: string
  hogares: string
  gestion_previa: string
  descripcion: string
  respuestas: Record<string, unknown>
  latitud?: number
  longitud?: number
  foto?: string
  aviso: string
}

export type ReporteLocal = {
  folio: string
  titulo: string
  fecha: string
  correccion: boolean
  /** Solo existe mientras no se ha enviado. Al enviarse se borra del teléfono. */
  datos?: DatosReporte
  error?: string
  estado?: EstadoReporte
  nota?: string | null
  codigo?: string | null
}

export type ErrorApi = { message: string; hint?: string | null; code?: string }
export type Servidor = {
  enviar: (datos: DatosReporte & { folio: string }, correccion: boolean) => Promise<ErrorApi | null>
  consultar: (folios: string[]) => Promise<{ folio: string; estado: EstadoReporte; nota: string | null; codigo_publico: string | null }[] | null>
}

/** Un error con código del servidor es definitivo hasta que la persona corrija; sin código, es falta de señal. */
const esDefinitivo = (e: ErrorApi) => Boolean(e.hint) && e.hint !== 'limite' && e.hint !== 'sin_sesion'

export async function sincronizar(lista: ReporteLocal[], servidor: Servidor, guardar: (l: ReporteLocal[]) => Promise<void>): Promise<ReporteLocal[]> {
  let actual = lista
  for (const r of lista) {
    if (!r.datos || r.error) continue
    const error = await servidor.enviar({ ...r.datos, folio: r.folio }, r.correccion)
    if (error && !esDefinitivo(error)) break
    actual = actual.map((x) =>
      x.folio !== r.folio ? x : error ? { ...x, error: error.message } : { folio: x.folio, titulo: x.titulo, fecha: x.fecha, correccion: false, estado: 'recibido' })
    await guardar(actual)
  }
  const enviados = actual.filter((r) => !r.datos && r.estado !== 'rechazado' && r.estado !== 'retirado').map((r) => r.folio)
  if (enviados.length) {
    const estados = await servidor.consultar(enviados.slice(-100))
    if (estados) {
      const por = new Map(estados.map((e) => [e.folio, e]))
      actual = actual.map((r) => {
        const e = por.get(r.folio)
        return e && !r.datos ? { ...r, estado: e.estado, nota: e.nota, codigo: e.codigo_publico } : r
      })
      await guardar(actual)
    }
  }
  return actual
}
