import { useState, type ReactNode } from 'react'

const Icono = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" className="mr-2 size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>
/** Dibujos propios: ningún logotipo ni programa de otra empresa. */
export const Burbuja = () => <Icono><path d="M4 5h16v11H11l-5 4v-4H4z" /><path d="M8 9h8M8 12.5h5" /></Icono>
const Red = () => <Icono><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="m8.3 10.9 7.4-3.8M8.3 13.1l7.4 3.8" /></Icono>
const Cadena = () => <Icono><path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.3 1.3" /><path d="M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.3-1.3" /></Icono>

/** Enlaces sencillos: no cargan nada de WhatsApp ni de Facebook, y solo salen del sitio si la persona los toca.
 *  «camino» es la dirección dentro del sitio, para que quien la reciba vea lo mismo. */
export function Compartir({ que, texto, camino }: { que: string; texto: string; camino: string }) {
  const enlace = `${location.origin}${camino}`, [copiado, setCopiado] = useState('')
  const fuera = { target: '_blank', rel: 'noopener noreferrer', className: 'boton-normal' }
  return (
    <div className="print:hidden">
      <p className="font-semibold">Compartir {que}</p>
      <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label={`Compartir ${que}`}>
        <a {...fuera} href={`https://wa.me/?text=${encodeURIComponent(`${texto}\n${enlace}`)}`}><Burbuja />WhatsApp</a>
        <a {...fuera} href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(enlace)}`}><Red />Facebook</a>
        <button type="button" className="boton-normal" onClick={() => void navigator.clipboard.writeText(enlace).then(() => setCopiado(enlace))}><Cadena />{copiado === enlace ? 'Enlace copiado' : 'Copiar enlace'}</button>
      </div>
    </div>
  )
}
