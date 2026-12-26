import { cargar } from './dibujo.ts'
import { ruta } from './territorio.ts'

export type Escuela = { codigo: number; nombre: string; lon: number; lat: number; rural: boolean; aulas: number; docentes: number; matricula: number; /** Elemento de OpenStreetMap con el mismo nombre y a menos de 1 km. */ osm: string; distrito: string }
type Archivo = Record<string, [number, string, number, number, number, number, number, number, string][]>

/** Los centros escolares públicos de un departamento, municipio o distrito, de mayor a menor matrícula. */
export async function escuelasDe(territorio: string): Promise<Escuela[]> {
  const departamento = ruta(territorio)[1]
  if (!departamento) return []
  const todas = await cargar<Archivo>(`/geo/escuelas/${departamento.codigo}.json`)
  return Object.entries(todas).filter(([d]) => d === territorio || d.startsWith(`${territorio}-`))
    .flatMap(([distrito, filas]) => filas.map(([codigo, nombre, lon, lat, rural, aulas, docentes, matricula, osm]) => ({ codigo, nombre, lon, lat, rural: rural === 1, aulas, docentes, matricula, osm, distrito })))
    .sort((a, b) => b.matricula - a.matricula)
}
/** Dónde ver la escuela en OpenStreetMap: el elemento, si coincide, o el lugar que indica el Ministerio. */
export const enOsm = (e: Escuela) => (e.osm ? `https://www.openstreetmap.org/${e.osm}` : `https://www.openstreetmap.org/?mlat=${e.lat}&mlon=${e.lon}#map=17/${e.lat}/${e.lon}`)
