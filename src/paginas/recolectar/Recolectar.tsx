import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { Boveda } from '../../lib/boveda.ts'
import { clienteRecolector, type Cliente } from '../../lib/clientes.ts'
import { Abrir } from './Abrir.tsx'
import { Principal } from './Principal.tsx'
import { Unirse } from './Unirse.tsx'

export type Abierta = { boveda: Boveda; cliente: Cliente }
const FUERA_DE_VISTA = 2 * 60_000
const SIN_TOCAR = 10 * 60_000

/** Decide qué ve la persona: unirse, abrir con su clave o trabajar. Se cierra sola si deja el teléfono. */
export default function Recolectar() {
  const { hash } = useLocation()
  const [existe, setExiste] = useState<boolean>()
  const [abierta, setAbierta] = useState<Abierta>()
  const actual = useRef<Abierta>(undefined)
  actual.current = abierta

  const revisar = useCallback(() => void Boveda.existe().then(setExiste), [])
  useEffect(revisar, [revisar])

  const cerrar = useCallback(() => {
    void actual.current?.cliente.auth.stopAutoRefresh()
    actual.current?.boveda.cerrar()
    setAbierta(undefined)
    revisar()
  }, [revisar])

  useEffect(() => {
    if (!abierta) return
    let reloj = window.setTimeout(cerrar, SIN_TOCAR)
    const tocar = () => { clearTimeout(reloj); reloj = window.setTimeout(cerrar, document.hidden ? FUERA_DE_VISTA : SIN_TOCAR) }
    const eventos = ['pointerdown', 'keydown', 'visibilitychange'] as const
    eventos.forEach((e) => document.addEventListener(e, tocar))
    return () => { clearTimeout(reloj); eventos.forEach((e) => document.removeEventListener(e, tocar)) }
  }, [abierta, cerrar])

  const abrir = (boveda: Boveda) => { setExiste(true); setAbierta({ boveda, cliente: clienteRecolector(boveda) }) }

  if (existe === undefined) return null
  if (abierta) return <Principal {...abierta} cerrar={cerrar} />
  return existe ? <Abrir abrir={abrir} borrada={revisar} /> : <Unirse codigoInicial={hash.slice(1)} listo={abrir} />
}
