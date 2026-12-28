import { Link } from 'react-router'

const Hoja = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <div className="mx-auto max-w-3xl space-y-4 px-4 py-8 [&_h2]:mt-8 [&_li]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-5"><h1>{titulo}</h1>{children}</div>
)

export const Acerca = () => (
  <Hoja titulo="Cómo funciona">
    <p>Las organizaciones comunitarias levantan información con personas de su confianza. Cada reporte lo revisa el equipo de la organización antes de publicarse.</p>
    <h2>Qué se registra</h2>
    <p>Problemas de agua, caminos, energía, desechos, salud, educación, riesgos y espacios comunitarios. También conflictos de tierra, conflictos ambientales y problemas de convivencia, con más cuidado: los revisan dos personas y se publican, como máximo, por municipio.</p>
    <h2>Qué no es</h2>
    <ul><li>No atiende emergencias.</li><li>No es un canal de denuncia penal y no sustituye a las instituciones.</li><li>No publica nombres ni acusaciones contra personas.</li></ul>
    <h2>Casos tomados de la prensa</h2>
    <p>Llevan la marca «Prensa» y el enlace a la nota. Se escriben con palabras propias, sin nombres de personas, y se ubican por distrito. Ninguna organización los ha comprobado en el lugar. Los conflictos de tierra, ambientales y de convivencia se muestran, como máximo, por municipio.</p>
    <h2>Casos ambientales conocidos</h2>
    <p>La pestaña <Link to="/ambiente">Ambiente</Link> reúne los que ya publicaron organizaciones, prensa e instituciones, con su fuente. Ahí sí hay un punto, porque marca un río, un cerro, un cantón o una obra, nunca una vivienda. Los reportes que hacen las comunidades en este sitio siguen la regla anterior y no aparecen con punto. Cada caso enlaza además los estudios académicos que se encontraron.</p>
    <h2>Imágenes de satélite</h2>
    <p>Las guarda este mismo sitio, para que ninguna otra empresa sepa qué lugar mira usted. Son de la temporada seca de 2025 a 2026: sirven para ver el territorio, no para comprobar un hecho reciente.</p>
    <h2>Transporte</h2>
    <p>La pestaña <Link to="/transporte">Transporte</Link> usa las capas públicas del Viceministerio de Transporte. Lo que no publica por distrito aparece como «sin dato».</p>
    <h2>Datos oficiales alrededor de cada caso</h2>
    <p>El mapa se colorea con datos del censo, escuelas, salud, agua, riesgos, transporte y producción. Se puede ver por distrito, municipio o departamento. Sirven para leer un caso con su contexto, no para explicar su causa. En <Link to="/analisis">Análisis</Link> están las fuentes, sus límites y un archivo para QGIS.</p>
    <h2>Fichas para descargar</h2>
    <p>Cada distrito, municipio y departamento tiene una ficha en PDF, PNG y JPG, con sus datos, sus escuelas y sus hechos históricos. También se descargan el mapa que se ve en pantalla y los cuadros de Análisis. Puede usarlos y compartirlos citando la fuente que traen al pie.</p>
    <h2>Historia</h2>
    <p>La pestaña <Link to="/historia">Historia</Link> ubica las masacres del conflicto armado que registran los informes y recopilaciones consultados. Dice qué afirma cada fuente y distingue lo que investigó un organismo internacional de lo que solo aparece en recopilaciones. No está completa.</p>
    <h2>Programas de IA y conexiones lentas</h2>
    <p>Todo lo público está también en una <a href="/texto">versión en texto</a>, sin mapas, que carga rápido. Los programas de IA pueden leerla y citarla.</p>
    <h2>Para participar</h2>
    <p>Para recolectar hace falta una invitación de una organización. Si ya la tiene, vaya a <Link to="/recolectar">Recolectar</Link>. Hay otras formas de ayudar: véalas en <Link to="/colaborar">Cómo colaborar</Link>.</p>
    <h2>Datos y código</h2>
    <p>El programa es libre, con licencia AGPL-3.0: <a href="https://github.com/rauldubon95-ctrl/observatorio-comunitario" rel="noreferrer">ver el código</a>.</p>
    <p>Observatorio Comunitario, de José Raúl Dubón Huezo.</p>
    <p className="text-sm text-suave">Límites territoriales: los del censo 2024, simplificados para que el mapa cargue rápido. Son una referencia visual, no límites legales. Ríos y lagos: <a href="https://www.openstreetmap.org/copyright" rel="noreferrer">© colaboradores de OpenStreetMap</a>.</p>
  </Hoja>
)

export const Privacidad = () => (
  <Hoja titulo="Aviso de privacidad">
    <p className="text-sm text-suave">Versión 2026-12.</p>
    <h2>Quién responde por los datos</h2>
    <p>José Raúl Dubón Huezo, director del Observatorio Comunitario. Los asuntos sobre datos se atienden por el <Link to="/solicitud">formulario de solicitudes</Link>. De los reportes responde también la organización que los recoge y los publica.</p>
    <h2>Visitas al sitio</h2>
    <p>Contamos cuántas visitas, páginas y descargas hay cada día, y en qué grupo de países. Solo guardamos totales: no la dirección IP, ni el dispositivo, ni qué lugar miró usted. No usamos <em>cookies</em> ni servicios de otras empresas para contar. Si su navegador pide que no lo rastreen, no lo contamos.</p>
    <p>Los botones de WhatsApp y Facebook son enlaces: no cargan nada de esas empresas aquí. Si los toca, se abre su aplicación o su sitio, y desde ahí rigen sus reglas.</p>
    <h2>Si usted recolecta información</h2>
    <ul>
      <li>No le pedimos nombre, DUI, teléfono ni correo. No los escriba en los reportes.</li>
      <li>El reporte no guarda quién lo envió ni a qué hora, solo la fecha, el tema, la zona y lo que usted describe.</li>
      <li>La ubicación y la foto son opcionales. En temas de tierra, ambiente y convivencia no se aceptan.</li>
      <li>Al enviar, el contenido se borra de su teléfono. Queda un folio cifrado para saber en qué estado va.</li>
      <li>Su acceso dura un año. No se anota cuándo lo usa.</li>
      <li>Su organización sabe a quién invitó. Puede pedirle en cualquier momento que borre su acceso, y con eso se borra también su cuenta.</li>
    </ul>
    <h2>Lo que no podemos prometer</h2>
    <p>Esto no es anonimato total. Nosotros no guardamos la dirección de internet desde la que se conecta, pero la empresa que transmite el sitio, Cloudflare, sí la ve y puede registrarla. Quien tenga su teléfono y su clave puede ver sus folios. Si cree que corre peligro, no reporte desde su teléfono y hable con su organización.</p>
    <h2>Si usted es personal de una organización</h2>
    <p>Guardamos su nombre, cargo y correo, y una bitácora de lo que hace en el sistema, para que la organización responda por lo que publica. El correo solo sirve para entrar: no aparece en el sitio.</p>
    <h2>Dónde están los datos y por cuánto tiempo</h2>
    <p>Se alojan en Estados Unidos: la base de datos en Neon y el sitio en Cloudflare. Las fotos y ubicaciones se borran 90 días después de publicar, y los reportes rechazados o retirados también a los 90 días.</p>
    <h2>Sus derechos</h2>
    <p>Puede pedir acceso, rectificación, cancelación, oposición, portabilidad, olvido o limitación de sus datos. Se responde en un máximo de 20 días hábiles. <Link to="/solicitud">Hacer una solicitud</Link>.</p>
  </Hoja>
)
