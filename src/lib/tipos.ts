export type Rol = 'administrador' | 'moderador' | 'recolector'
export type EstadoReporte = 'recibido' | 'devuelto' | 'publicado' | 'rechazado' | 'retirado'
export type Categoria = { codigo: string; nombre: string; ayuda: string; sensible: boolean }
export type Pregunta = { id: string; texto: string; tipo: 'texto' | 'numero' | 'si_no' | 'opcion' | 'varias'; opciones?: string[]; obligatoria?: boolean }
export type Publicacion = {
  codigo: string; categoria: string; territorio: string; nivel: number; periodo: string; hogares: string; resumen: string; gestion: string
}
export type CasoPrensa = {
  codigo: string; categoria: string; territorio: string; nivel: number; lugar: string; publicado: string; hogares: string; resumen: string; gestion: string
  medio: string; titulo: string; enlace: string; consultado: string; /** El cantón, caserío, colonia o escuela que nombra la nota, a unos cien metros. Sin punto, se sabe solo el territorio. */ lon: number | null; lat: number | null
}
export type Nivel = 1 | 2 | 3
export type Indicador = {
  codigo: string; tema: string; nombre: string; unidad: string; descripcion: string; /** El más detallado que tiene. */ nivel: Nivel; niveles: Nivel[]; decimales: number; en_mapa: boolean; calculado: boolean
  periodo: number; fuente: string; institucion: string; enlace: string; nota: string
}
export type FuenteHistorica = { codigo: string; nombre: string; enlace: string; respaldo: 1 | 2 | 3 }
export type Cita = { fuente: string; minimo: number | null; maximo: number | null; detalle: string }
export type Hecho = {
  codigo: string; nombre: string; desde: string; hasta: string; territorio: string | null; lugar: string; lon: number | null; lat: number | null
  precision: 'lugar' | 'distrito' | 'municipio' | 'departamento' | 'sin_ubicar'; resumen: string; atribucion: string; nota: string; fuentes: Cita[]
}
export type Ambiental = {
  codigo: string; nombre: string; tipo: 'agua' | 'vertidos' | 'mineria' | 'energia' | 'agro' | 'desechos' | 'bosque' | 'obras'; estado: 'abierto' | 'detenido' | 'resuelto'; desde: number | null
  territorio: string; lugar: string; lon: number | null; lat: number | null; precision: 'lugar' | 'distrito' | 'municipio' | 'departamento'; resumen: string; situacion: string; nota: string
  fuentes: { nombre: string; titulo: string; enlace: string; publicado: string | null }[]
}
/** Sin casos, el estudio trata de todo el país. */
export type Estudio = { codigo: string; autores: string; anio: number; titulo: string; publicado_en: string; tipo: 'articulo' | 'tesis' | 'libro' | 'ponencia'; enlace: string; abierto: boolean; resumen: string; casos: string[] }
export type Trabajo = {
  aviso: string
  levantamientos: { id: string; nombre: string; descripcion: string; organizacion: string; preguntas: Pregunta[]; categorias: Categoria[] }[]
}
export type Sesion = {
  anonimo: boolean; segundo_factor: boolean; superadministrador: boolean
  membresias: { organizacion: string; nombre: string; rol: Rol }[]
}
export type Levantamiento = {
  id: string; nombre: string; descripcion: string; categorias: string[]; preguntas: Pregunta[]; activo: boolean; reportes: number; asignados: string[]
}

export const DESDE: Record<string, string> = {
  menos_1_mes: 'Menos de un mes', '1_a_6_meses': 'De 1 a 6 meses', '6_a_12_meses': 'De 6 meses a un año', mas_1_anio: 'Más de un año', no_se: 'No sé',
}
export const HOGARES: Record<string, string> = {
  '1_a_10': '1 a 10 hogares', '11_a_50': '11 a 50 hogares', '51_a_200': '51 a 200 hogares', mas_200: 'Más de 200 hogares', no_se: 'No se sabe cuántos hogares',
}
export const GESTION_PREVIA: Record<string, string> = { si: 'Sí', no: 'No', no_se: 'No sé' }
export const GESTION: Record<string, string> = {
  sin_gestion: 'Sin gestión registrada', enviada: 'Gestión enviada', respondida: 'Con respuesta', en_solucion: 'En solución', resuelta: 'Resuelto', negada: 'Gestión negada',
}
export const ESTADO: Record<EstadoReporte, string> = {
  recibido: 'En revisión', devuelto: 'Necesita corrección', publicado: 'Publicado', rechazado: 'No se publicó', retirado: 'Retirado',
}
