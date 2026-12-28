import { useCallback, useEffect, useState } from 'react'
import { Aviso, mensajeDe } from '../../componentes/ui.tsx'
import { clientePersonal, ErrorServidor, llamar, salir as cerrarSesion } from '../../lib/clientes.ts'
import { leerCodigo } from '../../lib/folio.ts'
import type { Sesion } from '../../lib/tipos.ts'
import { Entrar, Factor, Invitacion } from './Acceso.tsx'
import { Bitacora, Equipo } from './Equipo.tsx'
import { Levantamientos } from './Levantamientos.tsx'
import { Datos } from './Datos.tsx'
import { Organizaciones, Solicitudes } from './Plataforma.tsx'
import { AmbienteAdmin } from './AmbienteAdmin.tsx'
import { EstudiosAdmin } from './EstudiosAdmin.tsx'
import { HistoriaAdmin } from './HistoriaAdmin.tsx'
import { Prensa } from './Prensa.tsx'
import { MiCuenta } from './MiCuenta.tsx'
import { Resumen } from './Resumen.tsx'
import { Revisar } from './Revisar.tsx'

type Vista = 'resumen' | 'cuenta' | 'recibido' | 'publicado' | 'levantamientos' | 'equipo' | 'bitacora' | 'prensa' | 'historia' | 'ambiente' | 'estudios' | 'datos' | 'organizaciones' | 'solicitudes'
const NOMBRES: Record<Vista, string> = {
  resumen: 'Resumen', cuenta: 'Mi cuenta', recibido: 'Por revisar', publicado: 'Publicados', levantamientos: 'Levantamientos', equipo: 'Equipo', bitacora: 'Bitácora', prensa: 'Noticias', historia: 'Historia', ambiente: 'Ambiente', estudios: 'Estudios', datos: 'Datos del mapa', organizaciones: 'Organizaciones', solicitudes: 'Solicitudes',
}

const hayCodigo = () => !!leerCodigo(location.hash)

export default function Panel() {
  const c = clientePersonal()
  const [sesion, setSesion] = useState<Sesion | null>()
  const [error, setError] = useState('')
  const [organizacion, setOrganizacion] = useState('')
  const [vista, setVista] = useState<Vista>()
  const [otra, setOtra] = useState(hayCodigo)
  useEffect(() => { const cambio = () => setOtra(hayCodigo()); addEventListener('hashchange', cambio); return () => removeEventListener('hashchange', cambio) }, [])

  const cargar = useCallback(async () => {
    setError('')
    if (!(await c.leer())) return setSesion(null)
    try {
      const s = await llamar<Sesion>(c, 'mi_sesion')
      setSesion(s)
      setOtra(hayCodigo())
      setOrganizacion((o) => o || s.membresias[0]?.organizacion || '')
    } catch (e) {
      // Sin señal se conserva la sesión; si el servidor ya no la reconoce, se olvida.
      if (e instanceof ErrorServidor && e.estado === 401) await c.guardar(null)
      setSesion(null)
      setError(mensajeDe(e))
    }
  }, [c])
  useEffect(() => void cargar(), [cargar])

  const salir = async () => { await cerrarSesion(c); setSesion(null); setVista(undefined); setOrganizacion('') }

  if (sesion === undefined) return null
  if (sesion === null) return <>{error && <div className="mx-auto max-w-md px-4 pt-6"><Aviso tipo="error">{error}</Aviso></div>}<Entrar c={c} listo={() => void cargar()} /></>
  if (!sesion.superadministrador && !sesion.membresias.length) return <Invitacion c={c} listo={() => void cargar()} salir={() => void salir()} />
  if (!sesion.segundo_factor) return <Factor c={c} listo={() => void cargar()} salir={() => void salir()} />
  // Quien ya trabaja aquí y abre otra invitación decide si la acepta. A la plataforma no se le ofrece: no debe ver reportes.
  if (otra && !sesion.superadministrador) return <Invitacion c={c} listo={() => { setOtra(false); void cargar() }} salir={() => void salir()} despues={() => { history.replaceState(null, '', '/organizaciones'); setOtra(false) }} />

  const m = sesion.membresias.find((x) => x.organizacion === organizacion)
  const vistas: Vista[] = [
    ...(m ? (['recibido', 'publicado', 'levantamientos'] as const) : []),
    ...(m?.rol === 'administrador' ? (['equipo', 'bitacora'] as const) : []),
    ...(sesion.superadministrador ? (['resumen', 'organizaciones', 'prensa', 'historia', 'ambiente', 'estudios', 'datos', 'solicitudes'] as const) : []),
    'cuenta',
  ]
  const v = vista && vistas.includes(vista) ? vista : vistas[0]!

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {sesion.membresias.length > 1 ? (
          <select aria-label="Organización" className="campo max-w-xs" value={organizacion} onChange={(e) => setOrganizacion(e.target.value)}>
            {sesion.membresias.map((x) => <option key={x.organizacion} value={x.organizacion}>{x.nombre}</option>)}
          </select>
        ) : <h1>{m?.nombre ?? 'Administración de la plataforma'}</h1>}
        <button type="button" className="boton-normal" onClick={() => void salir()}>Cerrar sesión</button>
      </div>
      <nav aria-label="Secciones" className="mt-4 mb-6 flex gap-1 overflow-x-auto border-b border-linea">
        {vistas.map((x) => (
          <button key={x} type="button" aria-current={x === v ? 'page' : undefined} onClick={() => setVista(x)}
            className={`min-h-11 border-b-4 px-3 whitespace-nowrap ${x === v ? 'border-anil-5 font-bold' : 'border-transparent text-suave hover:text-tinta'}`}>{NOMBRES[x]}</button>
        ))}
      </nav>
      {(v === 'recibido' || v === 'publicado') && <Revisar key={v + organizacion} c={c} organizacion={organizacion} estado={v} admin={m!.rol === 'administrador'} />}
      {v === 'levantamientos' && <Levantamientos key={organizacion} c={c} organizacion={organizacion} admin={m!.rol === 'administrador'} />}
      {v === 'equipo' && <Equipo key={organizacion} c={c} organizacion={organizacion} />}
      {v === 'bitacora' && <Bitacora key={organizacion} c={c} organizacion={organizacion} />}
      {v === 'resumen' && <Resumen c={c} />}
      {v === 'cuenta' && <MiCuenta c={c} />}
      {v === 'organizaciones' && <Organizaciones c={c} />}
      {v === 'prensa' && <Prensa c={c} />}
      {v === 'historia' && <HistoriaAdmin c={c} />}
      {v === 'ambiente' && <AmbienteAdmin c={c} />}
      {v === 'estudios' && <EstudiosAdmin c={c} />}
      {v === 'datos' && <Datos c={c} />}
      {v === 'solicitudes' && <Solicitudes c={c} />}
    </div>
  )
}
