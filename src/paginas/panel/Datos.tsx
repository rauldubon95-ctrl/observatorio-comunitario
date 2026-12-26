import { useState, type FormEvent } from 'react'
import { Lugar } from '../../componentes/Lugar.tsx'
import { Aviso, Campo, useAccion, useCarga } from '../../componentes/ui.tsx'
import { conUnidad } from '../../lib/capas.ts'
import { llamar, type Cliente } from '../../lib/clientes.ts'
import { nombreZona, territorio } from '../../lib/territorio.ts'
import type { Indicador } from '../../lib/tipos.ts'

/** Corrige un dato de las capas. El mapa, las comparaciones y los cálculos lo toman de la misma tabla. */
export function Datos({ c }: { c: Cliente }) {
  const { datos: todos, error } = useCarga(() => llamar<Indicador[]>(c, 'indicadores'), [])
  const [codigo, setCodigo] = useState('')
  const [zona, setZona] = useState('')
  const [valor, setValor] = useState('')
  const [motivo, setMotivo] = useState('')
  const [mensaje, setMensaje] = useState('')
  const accion = useAccion()
  const i = todos?.find((x) => x.codigo === codigo)
  const { datos: valores, recargar } = useCarga(async () => new Map(codigo ? (await llamar<{ territorio: string; valor: number }[]>(c, 'valores_indicador', { p_indicador: codigo })).map((v) => [v.territorio, v.valor]) : []), [codigo])
  const listo = i && territorio(zona)?.nivel === i.nivel
  const actual = valores?.get(zona)
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    setMensaje('')
    void accion.hacer(async () => {
      await llamar(c, 'corregir_valor', { p_indicador: codigo, p_territorio: zona, p_valor: Number(valor), p_motivo: motivo })
      setMensaje(`Guardado: ${i!.nombre.toLowerCase()} en ${nombreZona(zona)}. En un par de minutos cambia en el mapa público.`)
      setValor(''); setMotivo('')
      recargar()
    })
  }
  return (
    <form onSubmit={enviar} className="max-w-3xl space-y-5">
      <h2>Corregir un dato del mapa</h2>
      <p className="texto text-suave">Use esta pantalla si la institución publicó un valor nuevo o si encuentra un error. Los datos que se calculan, como la densidad, cambian solos. Cada cambio queda en la bitácora con el valor anterior.</p>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Campo etiqueta="Dato">{(p) => (
        <select {...p} required value={codigo} onChange={(e) => { setCodigo(e.target.value); setZona(''); setMensaje('') }}>
          <option value="">Elija</option>{todos?.filter((x) => !x.calculado).map((x) => <option key={x.codigo} value={x.codigo}>{x.nombre}, {x.periodo}</option>)}
        </select>)}</Campo>
      {i && <div className="grid gap-4 sm:grid-cols-3"><Lugar valor={zona} cambiar={(z) => { setZona(z); setMensaje('') }} hasta={i.nivel} desde={i.nivel} /></div>}
      {listo && (
        <>
          <Aviso>Valor actual en {nombreZona(zona)}: <strong>{actual === undefined ? 'sin dato' : conUnidad(actual, i)}</strong>. Fuente: {i.fuente}, {i.periodo}.</Aviso>
          <Campo etiqueta={`Valor correcto (${i.unidad})`} ayuda="Solo el número. Use punto para los decimales.">{(p) => <input {...p} type="number" required min={0} max={i.unidad.startsWith('%') ? 100 : undefined} step="any" value={valor} onChange={(e) => setValor(e.target.value)} />}</Campo>
          <Campo etiqueta="De dónde sale el dato correcto">{(p) => <input {...p} required minLength={10} maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
          <button className="boton-principal" disabled={accion.ocupado}>Guardar dato</button>
        </>
      )}
      {accion.error && <Aviso tipo="error">{accion.error}</Aviso>}
      {mensaje && <Aviso tipo="bien">{mensaje}</Aviso>}
    </form>
  )
}
