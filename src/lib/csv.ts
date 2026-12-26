/** Excel ejecuta como fórmula las celdas que empiezan con = + - @. Se neutralizan. */
export function aCsv(filas: Record<string, unknown>[]): string {
  if (!filas.length) return ''
  const columnas = [...new Set(filas.flatMap((f) => Object.keys(f)))]
  const celda = (v: unknown) => {
    let s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
    return `"${s.replaceAll('"', '""')}"`
  }
  return [columnas.map(celda).join(','), ...filas.map((f) => columnas.map((c) => celda(f[c])).join(','))].join('\r\n')
}

export function descargar(nombre: string, texto: string, tipo = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([tipo.startsWith('text/csv') ? '\ufeff' : '', texto], { type: tipo }))
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
