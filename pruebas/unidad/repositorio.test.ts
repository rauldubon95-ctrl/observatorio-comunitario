// El orden del repositorio también se prueba: que lo que cambia de una instalación a otra viva en un solo archivo,
// que los enlaces de la documentación lleven a algo que existe y que lo publicado no traiga claves.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { territorio } from '../../src/lib/territorio.ts'
import { PAIS, RAIZ, SITIO } from '../../src/sitio.ts'

const archivos = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).trim().split('\n').filter((a) => existsSync(a))
const leer = (a: string) => readFileSync(a, 'utf8')

describe('configuración', () => {
  it('sitio.json está completo y sus territorios existen', () => {
    expect(PAIS.codigo).toMatch(/^[A-Z]{2}$/)
    expect(PAIS.idioma).toMatch(/^[a-z]{2}-[A-Z]{2}$/)
    expect(Math.abs(PAIS.latitud)).toBeLessThan(60)
    expect(SITIO.codigo).toMatch(/^https:\/\/[^/]+\/[^/]+\/[^/]+$/)
    expect(SITIO.sitioPropio).toMatch(/^[a-z0-9.-]+$/)
    expect([SITIO.nombre, SITIO.dirige.nombre, SITIO.dirige.oficio, SITIO.rama, PAIS.nombre, PAIS.region].every(Boolean)).toBe(true)
    expect(territorio(PAIS.codigo)?.nombre).toBe(PAIS.nombre)
    for (const c of [...PAIS.ciudades, ...PAIS.ejemplos]) { expect(c.startsWith(RAIZ), c).toBe(true); expect(territorio(c), c).toBeDefined() }
    expect(PAIS.vecinos).not.toContain(PAIS.codigo)
  })

  it('esos valores no se repiten en el programa', () => {
    const prohibidos = [SITIO.nombre, SITIO.dirige.nombre, SITIO.codigo, SITIO.sitioPropio, PAIS.nombre, `'${PAIS.codigo}'`, `'${RAIZ}`, `'${PAIS.idioma}'`, String(PAIS.latitud), '.workers.dev', '.neon.tech']
    const programa = archivos.filter((a) => (/^(src|servidor)\/.*\.tsx?$/.test(a) || ['index.html', 'public/robots.txt', 'vite.config.ts'].includes(a)) && a !== 'src/sitio.ts')
    expect(programa.length).toBeGreaterThan(50)
    const repetidos = programa.flatMap((a) => leer(a).split('\n').flatMap((linea, i) => prohibidos.filter((p) => linea.includes(p)).map((p) => `${a}:${i + 1} repite «${p}»`)))
    expect(repetidos).toEqual([])
  })

  it('lo que GitHub y npm leen aparte dice lo mismo', () => {
    const corto = SITIO.codigo.replace('https://github.com/', '')
    expect(JSON.parse(leer('package.json')).repository).toBe(`github:${corto}`)
    expect(leer('CITATION.cff')).toContain(`repository-code: "${SITIO.codigo}"`)
    expect(leer('NOTICE')).toContain(SITIO.dirige.nombre)
    expect(leer('.github/ISSUE_TEMPLATE/config.yml')).toContain(`${SITIO.codigo}/`)
  })
})

describe('orden del repositorio', () => {
  it('cada enlace de la documentación lleva a un archivo y a un título que existen', () => {
    // Igual que GitHub: minúsculas, sin puntuación y con guiones.
    const ancla = (t: string) => t.toLowerCase().replace(/[`*]/g, '').replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-')
    const titulos = (a: string) => leer(a).replace(/```[\s\S]*?```/g, '').split('\n').filter((l) => /^#+ /.test(l)).map((l) => ancla(l.replace(/^#+ /, '')))
    const rotos: string[] = []
    for (const a of archivos.filter((x) => x.endsWith('.md'))) for (const [, destino] of leer(a).replace(/```[\s\S]*?```/g, '').matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(https?:|mailto:)/.test(destino!) || destino!.startsWith('../../')) continue
      const [ruta, titulo] = destino!.split('#'), donde = ruta ? join(dirname(a), ruta) : a
      if (!existsSync(donde)) rotos.push(`${a}: ${destino}`)
      else if (titulo && !titulos(donde).includes(decodeURIComponent(titulo))) rotos.push(`${a}: ${destino} (ese título no existe)`)
    }
    expect(rotos).toEqual([])
  })

  it('ningún archivo publicado trae una clave', () => {
    const claves = [/postgres(?:ql)?:\/\/[^\s:'"`]+:(?!local\b|\.\.\.)[^\s@'"`$]{6,}@(?!127\.0\.0\.1|localhost)/, /\b(?:ghp|gho|github_pat)_[A-Za-z0-9_]{20,}/, /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}/, /\bAKIA[0-9A-Z]{16}\b/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /^(?:PIMIENTA|LLAVE)=["']?[0-9a-f]{32,}/m]
    const texto = archivos.filter((a) => /\.(tsx?|mjs|mts|py|sql|json|jsonc|ya?ml|md|cff|txt|css|html|example)$/.test(a) && !a.startsWith('public/teselas/') && a !== 'package-lock.json')
    expect(texto.filter((a) => claves.some((c) => c.test(leer(a))))).toEqual([])
    expect(archivos.filter((a) => /(^|\/)\.(env|dev\.vars)(\.|$)/.test(a) && a !== '.env.example')).toEqual([])
  })
})
