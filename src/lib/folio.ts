const LETRAS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** Folio secreto de 130 bits. Nace en el teléfono y el servidor solo guarda su huella. */
export function crearFolio(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(26)), (b) => LETRAS[b % 32]).join('')
}

/** Acepta lo que la persona pegue: el enlace completo o el código con espacios o guiones. */
export function leerCodigo(texto: string): string | null {
  const limpio = (texto.split('#').pop() ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '')
  return limpio.length === 20 ? limpio : null
}
