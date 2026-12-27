import { Link } from 'react-router'

// Mientras la primera versión no pase a la rama principal, el código y su guía están en esta rama.
const CODIGO = 'https://github.com/rauldubon95-ctrl/observatorio-comunitario/blob/construccion/primera-version'
/** Qué puede aportar cada quien. Lo que se pide aquí es lo que hoy de verdad hace falta. */
export const FORMAS: { quien: string; que: string[] }[] = [
  { quien: 'Si vive o trabaja en una comunidad', que: ['Busque su distrito en el mapa y revise si lo que dice corresponde con lo que usted conoce.', 'Avísenos de un dato mal ubicado, un nombre equivocado o un caso que falta. Si es un caso, incluya el enlace de quien lo publicó.', 'Descargue la ficha de su distrito y úsela en su asamblea, su escuela o su gestión.'] },
  { quien: 'Si representa a una institución, una ADESCO o una organización', que: ['Proponga datos que ya publica o puede publicar por distrito o municipio.', 'Díganos qué información necesita y no encuentra.', 'Si quiere registrar problemas con su comunidad, escríbanos para prepararlo. Esa parte todavía no empieza: primero se cumple una lista de requisitos legales y de seguridad, para no exponer a nadie.'] },
  { quien: 'Si estudia, enseña o investiga', que: ['Use los datos: se descargan completos para Excel y para QGIS, con su fuente y su año.', 'Mándenos estudios sobre los casos ambientales o sobre su territorio.', 'Revise los cálculos y señale errores. Cada dato dice de dónde sale y qué no mide.'] },
  { quien: 'Si programa, hace mapas o revisa seguridad', que: ['El código es libre. La guía dice cómo probarlo en su computadora y qué hace falta.', 'Hoy ayudan más: capas geográficas nuevas, que el sitio cargue rápido en teléfonos sencillos, accesibilidad y una revisión de seguridad independiente.', 'Si encuentra una falla de seguridad, no la publique: el archivo SECURITY dice cómo avisar.'] },
]
export default function Colaborar() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1>Cómo colaborar</h1>
      <p className="mt-3 text-lg">Este observatorio lo dirige un sociólogo, con datos públicos y la ayuda de una inteligencia artificial para programar. Mejora cuando lo revisa quien conoce el territorio.</p>
      {FORMAS.map((f) => <section key={f.quien}><h2 className="mt-9 border-b-2 border-tinta pb-2">{f.quien}</h2><ul className="mt-3 list-disc space-y-2 pl-5">{f.que.map((q) => <li key={q}>{q}</li>)}</ul></section>)}
      <p className="mt-9 flex flex-wrap gap-3"><Link to="/solicitud?tipo=colaborar" className="boton-principal">Escribir al observatorio</Link><a href={`${CODIGO}/CONTRIBUTING.md`} rel="noreferrer" className="boton-normal">Guía para el código</a></p>
      <h2 className="mt-10">Antes de escribir</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5"><li>No envíe nombres, números de DUI, teléfonos ni fotos de otras personas.</li><li>El sitio no atiende emergencias ni recibe denuncias penales.</li><li>Su correo o teléfono solo se usa para responderle y se borra después. <Link to="/privacidad">Aviso de privacidad</Link>.</li></ul>
    </div>
  )
}
