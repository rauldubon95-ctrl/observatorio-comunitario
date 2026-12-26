// Misma regla que privado.dato_personal en la base de datos. Aquí avisa antes; allá impide guardar.
export function datoPersonal(texto: string): string | null {
  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(texto)) return 'un correo electrónico'
  if (/(?<!\d)\d{4}[- ]?\d{6}[- ]?\d{3}[- ]?\d(?!\d)/.test(texto)) return 'un NIT'
  if (/(?<!\d)\d{8}[- ]?\d(?!\d)/.test(texto)) return 'un número de DUI'
  if (/(?<!\d)(?!(?:19|20)\d\d[- ]?(?:19|20)\d\d(?!\d))[2-9]\d{3}[- .]?\d{4}(?!\d)/.test(texto)) return 'un número de teléfono'
  return null
}

// Señales de que se nombra a alguien. No bloquea: pide revisar.
export function posibleNombre(texto: string): string | null {
  const m = texto.match(
    /(?:^|[^\p{L}])((?:don|doña|señor|señora|sr\.|sra\.|licenciado|licenciada|lic\.|ingeniero|ing\.|alcalde|alcaldesa|agente|cabo|sargento|diputado|diputada|pastor|padre)\s+\p{Lu}[\p{Ll}]+)/iu,
  )
  return m && /\s\p{Lu}/u.test(m[1]!) ? m[1]! : null
}
