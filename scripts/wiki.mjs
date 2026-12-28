// Prepara la guía de docs/wiki para la pestaña Wiki de GitHub.
//   node scripts/wiki.mjs CARPETA
// En el repositorio, los enlaces entre páginas llevan «.md» y las imágenes son relativas, para poder probarlos y leerlos ahí.
// La wiki es otro repositorio y los pide distintos: se cambian aquí. Una página de la wiki que no esté en docs/wiki no se toca.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [carpeta] = process.argv.slice(2)
if (!carpeta) { console.error('Uso: node scripts/wiki.mjs CARPETA'); process.exit(1) }
const { sitio } = JSON.parse(readFileSync('sitio.json', 'utf8'))
const imagenes = `${sitio.codigo.replace('//github.com/', '//raw.githubusercontent.com/')}/${sitio.rama}/docs/imagenes/`
mkdirSync(carpeta, { recursive: true })
for (const pagina of readdirSync('docs/wiki').filter((n) => n.endsWith('.md'))) {
  const texto = readFileSync(join('docs/wiki', pagina), 'utf8')
    .replace(/\]\((?!https?:)([^)#\s]+)\.md(#[^)\s]*)?\)/g, (_, destino, titulo = '') => `](${destino}${titulo})`)
    .replaceAll('](../imagenes/', `](${imagenes}`)
  writeFileSync(join(carpeta, pagina), texto)
  console.log(pagina)
}
