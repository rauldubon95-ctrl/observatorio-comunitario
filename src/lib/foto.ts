const LADO_MAXIMO = 1280
const PESO_MAXIMO = 330_000

/**
 * Quita de un JPEG todo segmento que pueda llevar ubicación, fecha o modelo del teléfono.
 * Conserva solo lo necesario para dibujar la imagen.
 */
export function limpiarJpeg(datos: Uint8Array): Uint8Array {
  if (datos[0] !== 0xff || datos[1] !== 0xd8) throw new Error('No es un JPEG')
  const partes: Uint8Array[] = [datos.subarray(0, 2)]
  let i = 2
  while (i + 3 < datos.length) {
    if (datos[i] !== 0xff) throw new Error('JPEG dañado')
    const marca = datos[i + 1]!
    if (marca === 0xda) {
      partes.push(datos.subarray(i))
      return unir(partes)
    }
    const fin = i + 2 + datos[i + 2]! * 256 + datos[i + 3]!
    const oculto = (marca >= 0xe1 && marca <= 0xef) || marca === 0xfe
    if (!oculto) partes.push(datos.subarray(i, fin))
    i = fin
  }
  throw new Error('JPEG dañado')
}

function unir(partes: Uint8Array[]): Uint8Array {
  const r = new Uint8Array(partes.reduce((n, p) => n + p.length, 0))
  let i = 0
  for (const p of partes) {
    r.set(p, i)
    i += p.length
  }
  return r
}

export function aBase64(datos: Uint8Array): string {
  let s = ''
  for (let i = 0; i < datos.length; i += 0x8000) s += String.fromCharCode(...datos.subarray(i, i + 0x8000))
  return btoa(s)
}

/** Redibuja la foto más pequeña y devuelve el JPEG limpio en base64. */
export async function prepararFoto(archivo: Blob): Promise<string> {
  const imagen = await createImageBitmap(archivo)
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.max(1, Math.round(imagen.width * escala))
  lienzo.height = Math.max(1, Math.round(imagen.height * escala))
  lienzo.getContext('2d')!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height)
  imagen.close()
  for (const calidad of [0.75, 0.6, 0.45, 0.3]) {
    const blob = await new Promise<Blob | null>((r) => lienzo.toBlob(r, 'image/jpeg', calidad))
    if (!blob) break
    const limpio = limpiarJpeg(new Uint8Array(await blob.arrayBuffer()))
    if (limpio.length <= PESO_MAXIMO) return aBase64(limpio)
  }
  throw new Error('No se pudo reducir la foto. Pruebe con otra.')
}
