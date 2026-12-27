import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { Aviso, Campo, fechaCorta, useAccion } from '../componentes/ui.tsx'
import { consultar } from '../lib/publico.ts'

export function Solicitud() {
  const [params] = useSearchParams()
  const [f, setF] = useState({ tipo: params.get('tipo') === 'colaborar' ? 'colaborar' : 'retiro', codigo: params.get('codigo') ?? '', mensaje: '', contacto: '' })
  const [vence, setVence] = useState('')
  const { ocupado, error, hacer } = useAccion(), ofrece = f.tipo === 'colaborar'
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void hacer(async () => setVence((await consultar<{ vence: string }>('enviar_solicitud', {
      p_tipo: f.tipo, p_mensaje: f.mensaje, p_publicacion: (!ofrece && f.codigo.trim()) || null, p_contacto: f.contacto.trim() || null })).vence))
  }
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1>{ofrece ? 'Escribir al observatorio' : 'Solicitud sobre datos'}</h1>
      <p className="mt-2 text-suave">{ofrece ? 'Cuéntenos quién es, de qué lugar y en qué le gustaría ayudar.' : 'Úsela para pedir que se corrija o retire una publicación, o para saber qué datos suyos se guardan.'}</p>
      {vence ? <div className="mt-6"><Aviso tipo="bien">{ofrece ? 'Gracias. Su mensaje ya llegó.' : 'Solicitud recibida.'} Se responderá a más tardar el {fechaCorta(vence)}.</Aviso></div> : (
        <form onSubmit={enviar} className="mt-6 space-y-5">
          <Campo etiqueta="Qué necesita">{(p) => (
            <select {...p} value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
              <option value="retiro">Retirar una publicación</option><option value="correccion">Corregir una publicación</option>
              <option value="acceso">Saber qué datos míos se guardan</option><option value="otra">Otra solicitud</option><option value="colaborar">Quiero colaborar</option>
            </select>)}</Campo>
          {!ofrece && <Campo etiqueta="Código de la publicación (opcional)" ayuda="Aparece al final de cada publicación. Ejemplo: OBS-7K2M9QXA">{(p) => <input {...p} value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value })} maxLength={20} />}</Campo>}
          <Campo etiqueta={ofrece ? 'Su mensaje' : 'Explique su solicitud'}>{(p) => <textarea {...p} rows={5} required minLength={10} maxLength={1500} value={f.mensaje} onChange={(e) => setF({ ...f, mensaje: e.target.value })} />}</Campo>
          <Campo etiqueta={`Dónde responderle${ofrece ? '' : ' (opcional)'}`} ayuda={`Correo o teléfono. Se borra después de responder.${ofrece ? '' : ' Si no lo deja, igual se revisa su solicitud.'}`}>{(p) => <input {...p} required={ofrece} minLength={ofrece ? 5 : undefined} value={f.contacto} maxLength={160} onChange={(e) => setF({ ...f, contacto: e.target.value })} />}</Campo>
          {error && <Aviso tipo="error">{error}</Aviso>}
          <button className="boton-principal" disabled={ocupado}>{ocupado ? 'Enviando…' : ofrece ? 'Enviar mensaje' : 'Enviar solicitud'}</button>
        </form>
      )}
    </div>
  )
}
