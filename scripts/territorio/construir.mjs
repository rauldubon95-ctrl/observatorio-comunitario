// Construye el territorio de El Salvador a partir de dos archivos auditables:
//   datos/territorio/distritos-sv.txt           lista de la Ley Especial para la Reestructuración Municipal
//   datos/territorio/limites-censo2024.geojson  límites del censo 2024 (scripts/territorio/limites.py)
// Salidas: public/geo/sv.json (mapa), src/datos/territorio-sv.json (nombres) y la migración SQL.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { topology } from 'topojson-server'
import { filter, filterWeight, presimplify, quantile, simplify } from 'topojson-simplify'
import { quantize } from 'topojson-client'

const FUENTE = 'datos/territorio/limites-censo2024.geojson'
const HUELLA = '703fcdc4cdc97c5684681d2a240b0e6e6c34c579914a0aa94c06646b38b0c01d'

const DEPARTAMENTOS = {
  AH: 'Ahuachapán', SA: 'Santa Ana', SO: 'Sonsonate', CH: 'Chalatenango', LI: 'La Libertad',
  SS: 'San Salvador', CU: 'Cuscatlán', PA: 'La Paz', CA: 'Cabañas', SV: 'San Vicente',
  US: 'Usulután', SM: 'San Miguel', MO: 'Morazán', UN: 'La Unión',
}
const slug = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '')

// 1. Lista oficial
const territorios = [{ codigo: 'SV', nombre: 'El Salvador', nivel: 0, padre: null }]
for (const [c, nombre] of Object.entries(DEPARTAMENTOS)) territorios.push({ codigo: `SV-${c}`, nombre, nivel: 1, padre: 'SV' })
for (const linea of readFileSync('datos/territorio/distritos-sv.txt', 'utf8').trim().split('\n')) {
  const [d, m, distritos] = linea.split('|')
  const municipio = `SV-${d}-${slug(m)}`
  territorios.push({ codigo: municipio, nombre: `${DEPARTAMENTOS[d]} ${m}`, nivel: 2, padre: `SV-${d}` })
  for (const nombre of distritos.split(';')) territorios.push({ codigo: `${municipio}-${slug(nombre)}`, nombre, nivel: 3, padre: municipio })
}
const cuenta = (n) => territorios.filter((t) => t.nivel === n).length
if (cuenta(1) !== 14 || cuenta(2) !== 44 || cuenta(3) !== 262 || new Set(territorios.map((t) => t.codigo)).size !== territorios.length)
  throw new Error(`Conteo inesperado: ${cuenta(1)}/${cuenta(2)}/${cuenta(3)}`)
writeFileSync('src/datos/territorio-sv.json', JSON.stringify(territorios.map((t) => [t.codigo, t.nombre, t.nivel, t.padre])) + '\n')

// 2. Mapa
const bruto = readFileSync(FUENTE)
if (createHash('sha256').update(bruto).digest('hex') !== HUELLA) throw new Error('El mapa de origen cambió: revíselo antes de usarlo')
// d3 lee el interior de cada anillo según su sentido de giro. Al revés, un distrito se dibuja como «todo el planeta menos el distrito».
const area = (r) => r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * y }, 0)
const girar = (poligono) => poligono.map((r, i) => (area(r) > 0 === (i === 0) ? r.toReversed() : r))
const orientar = (g) => (g.type === 'Polygon' ? { ...g, coordinates: girar(g.coordinates) } : { ...g, coordinates: g.coordinates.map(girar) })
const distritos = JSON.parse(bruto).features.map((f) => ({ type: 'Feature', properties: { c: f.properties.c }, geometry: orientar(f.geometry) }))
const conocidos = new Set(territorios.filter((t) => t.nivel === 3).map((t) => t.codigo))
if (distritos.length !== 262 || !distritos.every((f) => conocidos.delete(f.properties.c))) throw new Error('Los límites no corresponden a los 262 distritos')
let topo = topology({ distritos: { type: 'FeatureCollection', features: distritos } }, 1e5)
topo = presimplify(topo)
topo = simplify(topo, quantile(topo, 0.35))
topo = filter(topo, filterWeight(topo, 1e-7))
topo = quantize(topo, 1e4)
writeFileSync('public/geo/sv.json', JSON.stringify(topo))

// 3. Migración
const q = (v) => (v === null ? 'null' : `'${v.replace(/'/g, "''")}'`)
writeFileSync(
  'base/migraciones/05_territorio_sv.sql',
  `-- Generado por scripts/territorio/construir.mjs. No editar a mano.\ninsert into privado.territorios (codigo, pais, nombre, nivel, padre) values\n${territorios
    .map((t) => `(${q(t.codigo)}, 'SV', ${q(t.nombre)}, ${t.nivel}, ${q(t.padre)})`).join(',\n')};\n`,
)
console.log(`Territorio listo: ${cuenta(1)} departamentos, ${cuenta(2)} municipios, ${cuenta(3)} distritos`)
