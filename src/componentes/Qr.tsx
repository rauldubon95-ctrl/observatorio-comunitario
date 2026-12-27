import { useMemo } from 'react'
import { renderSVG } from 'uqr'

/** Código QR hecho en este navegador: lo que contiene no pasa por ningún otro servicio. */
export function Qr({ texto, alt, className = 'mx-auto w-52' }: { texto: string; alt: string; className?: string }) {
  const imagen = useMemo(() => `data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(texto, { border: 4, ecc: 'M' }))}`, [texto])
  return <img src={imagen} alt={alt} className={className} />
}
