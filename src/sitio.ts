// Todo lo que cambia al instalar una copia en otro lugar o con otro nombre está en «sitio.json», en la raíz del proyecto:
// el nombre, quién dirige, dónde está el código y el país. También lo leen los programas de «scripts».
// Una prueba revisa que ninguno de esos valores se repita en otra parte. Aquí no van claves: las del servidor viven en Cloudflare.
// Qué es cada campo: docs/replicar.md.
import datos from '../sitio.json' with { type: 'json' }

export const SITIO = datos.sitio
export const PAIS = datos.pais

/** Para comparar el principio del código de un territorio: «SV-». */
export const RAIZ = `${PAIS.codigo}-`
