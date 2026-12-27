import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router'
import { contarPagina } from './lib/contar.ts'
import { Inicio } from './paginas/Inicio.tsx'
import { Publicacion } from './paginas/Publicacion.tsx'
import { Solicitud } from './paginas/Solicitud.tsx'
import { Acerca, Privacidad } from './paginas/Textos.tsx'

const Analisis = lazy(() => import('./paginas/Analisis.tsx'))
const Ambiente = lazy(() => import('./paginas/Ambiente.tsx'))
const Transporte = lazy(() => import('./paginas/Transporte.tsx'))
const Historia = lazy(() => import('./paginas/Historia.tsx'))
const Colaborar = lazy(() => import('./paginas/Colaborar.tsx'))
const Recolectar = lazy(() => import('./paginas/recolectar/Recolectar.tsx'))
const Panel = lazy(() => import('./paginas/panel/Panel.tsx'))

class Red extends Component<{ children: ReactNode }, { fallo: boolean }> {
  override state = { fallo: false }
  static getDerivedStateFromError() { return { fallo: true } }
  override render() {
    if (!this.state.fallo) return this.props.children
    return <div className="mx-auto max-w-xl px-4 py-12"><h1>Algo falló en esta pantalla</h1><p className="mt-3">Lo que ya guardó sigue en su lugar. Recargue la página para continuar.</p><button type="button" className="boton-principal mt-5" onClick={() => location.reload()}>Recargar</button></div>
  }
}

function Marco() {
  const { pathname } = useLocation()
  useEffect(() => contarPagina(pathname), [pathname])
  const recolectando = pathname === '/recolectar' || pathname === '/unirse'
  const enlace = ({ isActive }: { isActive: boolean }) => `flex min-h-11 items-center px-1.5 text-sm no-underline sm:px-2 sm:text-base ${isActive ? 'font-bold text-white underline decoration-maiz decoration-3 underline-offset-8' : 'text-anil-1 hover:text-white'}`
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-white focus:p-3">Ir al contenido</a>
      <header className="bg-anil-5 text-white print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 px-4 py-1.5">
          <Link to="/" className="py-2 text-lg font-bold text-white no-underline">{recolectando ? 'Comunidad' : 'Observatorio Comunitario'}</Link>
          {!recolectando && (
            <nav aria-label="Principal" className="-mx-1.5 flex flex-wrap sm:-mx-2">
              <NavLink to="/" end className={enlace}>Mapa</NavLink><NavLink to="/ambiente" className={enlace}>Ambiente</NavLink><NavLink to="/transporte" className={enlace}>Transporte</NavLink><NavLink to="/historia" className={enlace}>Historia</NavLink><NavLink to="/analisis" className={enlace}>Análisis</NavLink>
              <NavLink to="/recolectar" className={enlace}>Recolectar</NavLink><NavLink to="/organizaciones" className={enlace}>Organizaciones</NavLink>
            </nav>
          )}
        </div>
      </header>
      <main id="contenido" className="flex-1">
        <Red key={pathname}>
          <Suspense fallback={<p className="p-8 text-center text-suave">Cargando…</p>}>
            <Routes>
              <Route path="/" element={<Inicio />} />
              <Route path="/publicacion/:codigo" element={<Publicacion />} />
              <Route path="/analisis" element={<Analisis />} />
              <Route path="/ambiente" element={<Ambiente />} />
              <Route path="/transporte" element={<Transporte />} />
              <Route path="/historia" element={<Historia />} />
              <Route path="/solicitud" element={<Solicitud />} />
              <Route path="/colaborar" element={<Colaborar />} />
              <Route path="/acerca" element={<Acerca />} />
              <Route path="/privacidad" element={<Privacidad />} />
              <Route path="/recolectar" element={<Recolectar />} />
              <Route path="/unirse" element={<Recolectar />} />
              <Route path="/organizaciones" element={<Panel />} />
              <Route path="*" element={<div className="mx-auto max-w-xl px-4 py-12"><h1>Esta página no existe</h1><p className="mt-3"><Link to="/">Ir al mapa</Link></p></div>} />
            </Routes>
          </Suspense>
        </Red>
      </main>
      {!recolectando && (
        <footer className="mt-10 print:hidden border-t border-linea bg-fondo">
          <div className="mx-auto flex max-w-7xl flex-wrap gap-x-6 gap-y-2 px-4 py-6 text-sm">
            <Link to="/acerca">Cómo funciona</Link><Link to="/colaborar">Cómo colaborar</Link><Link to="/privacidad">Aviso de privacidad</Link><Link to="/solicitud">Solicitud sobre datos</Link><a href="/texto">Versión en texto</a>
            <a href="https://github.com/rauldubon95-ctrl/observatorio-comunitario" rel="noreferrer">Código abierto, AGPL-3.0</a>
            <span className="text-suave">No atiende emergencias.</span>
          </div>
        </footer>
      )}
    </div>
  )
}

export const App = () => <BrowserRouter><Marco /></BrowserRouter>
