# Arquitectura

```mermaid
flowchart TB
  subgraph Telefono[Teléfono o computadora]
    W[Aplicación web instalable<br/>React + TypeScript]
    B[(Bóveda cifrada<br/>IndexedDB + AES-GCM)]
    W --- B
  end
  subgraph Cloudflare[Cloudflare Workers]
    S[Servidor<br/>límites, tamaño, origen]
  end
  subgraph Neon[Neon · PostgreSQL]
    PU[Esquema puerta<br/>reconoce a quien llama]
    API[Esquema api<br/>comprueba permisos]
    PR[(Esquemas privado y cuentas<br/>tablas, sin acceso directo)]
    PU --> API --> PR
  end
  W -->|HTTPS, mismo sitio| S
  S -->|rol «puerta»| PU
```

## Piezas

| Carpeta | Contenido |
| --- | --- |
| `sitio.json` | Nombre, quién dirige, país y dirección del código. Lo leen la aplicación (`src/sitio.ts`), el servidor, la compilación y los programas de `scripts` |
| `src/lib` | Reglas sin pantalla: cifrado, cola de envío, limpieza de fotos, territorio |
| `src/componentes` | Piezas que se repiten: el mapa y sus capas, los mapitas, el collage, los botones para compartir |
| `src/paginas/recolectar` | Lo que usa quien recolecta. Todo lo que guarda pasa por la bóveda |
| `src/paginas/panel` | Lo que usa el personal de las organizaciones y la plataforma |
| `servidor/nucleo.ts` | El backend, sin depender de Cloudflare: así se prueba entero |
| `servidor/trabajador.ts` | Lo conecta con Cloudflare y Neon |
| `servidor/portadas.ts` | Título, resumen y dirección que se ven al pegar un enlace del sitio |
| `servidor/texto.ts` | Las mismas páginas públicas, en texto: para IA, buscadores y conexiones lentas |
| `servidor/visitas.ts` | Cuenta visitas y descargas sin saber de quién son |
| `servidor/cabeceras.ts` | Lo que se le permite cargar al navegador |
| `base/migraciones` | La base completa: cuentas, estructura, reglas, funciones, territorio y puerta |
| `datos/series` | Censos de 2007 y 2024, registros de cada año y `catalogo.json`, que dice cómo se calcula y se compara cada serie. `npm run series` los une en `public/geo/series.json` |
| `datos/capas`, `datos/cuerpos-agua.csv` | Estadística pública por territorio, que se carga con `npm run capas`. `periodos.json` dice el año de cada una |
| `datos/territorio` | Lista de departamentos, municipios y distritos, y sus límites |
| `public/teselas`, `public/geo` | Imágenes, trazos y contornos de los mapas |
| `scripts` | Migraciones, capas, territorio, respaldo, entorno local y datos de ejemplo |
| `pruebas` | `unidad` (reglas y orden del repositorio), `base` y `recorrido` |

## El servidor

Es delgado a propósito: frena abusos, revisa método, origen y tamaño, y pasa el contenido **sin abrirlo**. La base lo valida.

Tiene tres secretos, cargados en Cloudflare: `URL_BASE` (la conexión), `PIMIENTA` (se mezcla con cada contraseña antes de enviarla a la base) y `LLAVE` (cifra los secretos del segundo factor). Una copia de la base sin ellos no permite probar contraseñas ni generar códigos.

Recuerda dos minutos lo público (mapa, noticias, categorías y capas), para no despertar la base en cada visita. Por eso un retiro puede tardar hasta dos minutos en verse. Con sesión iniciada consulta siempre.

### Métricas

La página avisa «visita», «pagina.mapa» o «descarga.ficha_pdf»; el servidor junta esos avisos unos segundos y suma los totales del día en `privado.metricas`. No hay una fila por visita. No se cuenta a quien recolecta, al personal con sesión abierta ni a quien pide que no lo rastreen. Se ven en **Organizaciones → Resumen**, solo con la cuenta de plataforma.

### Programas de IA

`/llms.txt` los guía y `/texto` tiene todo lo público en páginas sencillas, una por territorio. Si una IA que se identifica pide el mapa, recibe la página en texto con el mismo contenido, porque no ejecuta la aplicación. `robots.txt` les cierra las pantallas de quien recolecta y del personal.

## La base

- **`puerta`** es lo único que alcanza el servidor: diez funciones. Reconoce la sesión y ejecuta la función pedida; nombres y tipos salen del catálogo, nunca del texto recibido.
- **`api`** contiene lo que la aplicación puede pedir. Cada función comprueba quién llama antes de hacer nada.
- **`privado` y `cuentas`** contienen las tablas. Todas tienen RLS activo sin políticas, que equivale a negar todo.

El rol `puerta` no puede leer tablas, crear objetos ni ejecutar `api` por su cuenta. Quien robe esa credencial puede hacer lo mismo que cualquier visita.

Sin sesión se pueden pedir catorce funciones: `historia`, `ambiente`, `estudios`, `revisar_codigo`, `mapa_publico`, `categorias`, `gestiones_publicas`, `enviar_solicitud`, `casos_prensa`, `indicadores`, `valores_indicador`, `contexto`, `presion_agua` y `datos_mapa`. Una prueba falla si aparece otra.

## Sesiones

| | Personal | Recolecta |
| --- | --- | --- |
| Cómo entra | Correo, contraseña y código de seis cifras | Una invitación |
| Duración | Una hora sin uso, doce como máximo | Un año fijo |
| Dónde vive la ficha | En la pestaña; al cerrarla se pierde | Cifrada en la bóveda |
| Se anota el uso | Sí, para renovarla | No |

La base guarda solo la huella de cada ficha. No hay *cookies*.

## Recorrido de un reporte

`recibido` → `publicado`, `devuelto` o `rechazado`. Uno devuelto se corrige y vuelve a `recibido` con una vuelta más, así que las aprobaciones anteriores ya no cuentan. Uno publicado puede pasar a `retirado`.

## Noticias y capas

Todo se une por el código del territorio. Un dato vive en una sola fila: al cambiarla cambian el mapa, la comparación de cada caso, el análisis y los cálculos.

```mermaid
erDiagram
  territorios ||--o{ territorios : contiene
  territorios ||--o{ reportes : "ocurre en"
  reportes ||--o| publicaciones : "se publica como"
  territorios ||--o{ casos_prensa : "ocurre en"
  categorias ||--o{ casos_prensa : clasifica
  categorias ||--o{ reportes : clasifica
  fuentes ||--o{ indicadores : respalda
  indicadores ||--o{ valores : mide
  territorios ||--o{ valores : tiene
  indicadores ||--o| formulas : "se calcula con"
  territorios ||--o{ ambientales : "ocurre en"
  ambientales ||--|{ ambientales_fuentes : cita
  cuerpos_agua ||--o{ orillas : toca
  territorios ||--o{ orillas : toca
```

- **Noticias** (`casos_prensa`): aparte de los reportes, porque su fuente es pública y nadie las comprobó en el lugar. Exigen medio, título, enlace y fecha. Los temas sensibles se ubican como máximo por municipio y sin escribir el lugar. Llevan el punto del cantón, caserío, colonia o escuela que nombra la nota cuando se sabe, redondeado a unos cien metros. `src/lib/ubicar.ts` lo busca en los nombres de OpenStreetMap y en la lista de escuelas, y quien carga la noticia elige.
- **Capas** (`fuentes`, `indicadores`, `valores`): un valor por indicador, territorio y año. Se muestra el año más reciente. Lo que falta queda sin fila y se ve en gris, nunca como cero.
- **Cálculos** (`formulas`, `valores_vigentes`, `presion_agua`): no se guardan. La densidad, por ejemplo, sale de la población y la superficie cada vez que se pide. Agregar otro cálculo es agregar una fila en `formulas`.
- **Tres niveles** (`agrega` y `peso` en `indicadores`): los conteos se suman y los porcentajes se promedian según su denominador, por ejemplo las viviendas o la población de esa edad. Un municipio o departamento solo tiene valor si lo tienen todos sus distritos. Los denominadores están guardados como indicadores auxiliares y no se muestran.
- **Historia** (`fuentes_historicas`, `hechos`, `hechos_fuentes`): cada fuente guarda su propia cifra y su propia frase; no se promedian ni se elige una. Los hechos viven solo en la base y se corrigen desde el panel de la plataforma.

- **Ambiente** (`ambientales`, `ambientales_fuentes`): casos ya publicados por organizaciones, prensa e instituciones. Viven solo en la base y se corrigen desde el panel. Un punto exacto solo se carga cuando la coordenada de la fuente cae en el distrito que ella misma dice; si no, se deja solo el territorio.
- **Estudios** (`estudios`, `estudios_casos`): bibliografía de los casos ambientales, con un resumen en palabras propias y su enlace. Un estudio puede tratar varios casos; sin ninguno, habla de todo el país. Si todos sus casos están ocultos, el estudio también lo está.
- **Conteos que no se suman** (`cada_nivel` en `indicadores`): una ruta que pasa por tres distritos es una sola en el municipio. Por eso las rutas se cuentan y se cargan aparte en cada nivel.

Los datos del censo y del agro salen de los Excel del Banco Central de Reserva con `scripts/capas/tabulados.py`, que también dice si algo cambió respecto a lo cargado.
Los demás datos del censo (edades, hacinamiento, leña, internet, remesas, escuela y otros) salen de las bases de datos completas con `scripts/capas/microdatos.py`. Esas bases tienen una fila por persona y **nunca se copian aquí**: solo entran totales y porcentajes por distrito. El programa vuelve a calcular las columnas de los tabulados para comprobar que coinciden.

Las capas de otras instituciones se descargan con `scripts/capas/servicios.py`. También compara cada centro escolar con OpenStreetMap (mismo nombre a menos de un kilómetro) y escribe la lista por departamento en `public/geo/escuelas`.

### Series de tiempo

Cada municipio de 2007 es un distrito de hoy, así que todo se guarda por distrito, como conteo, y se suma hacia arriba. `scripts/series/construir.mjs` hace las cuentas y escribe `public/geo/series.json` (unos 250 KB) y `public/geo/edades.json` (unos 90 KB, para las edades de la población). No los edite a mano: una prueba los compara con los datos.

| Programa de `scripts/series` | Lee |
| --- | --- |
| `censo_2007.py` | Los cuadros por municipio del censo de 2007 y la población de los censos anteriores, por departamento |
| `tomo_iv.py` | El tomo IV del censo de 2007: edades, estudios, migración, jefatura del hogar y trabajo por municipio |
| `censo_2024.py` | Los tabulados de 2024 que no estaban en las capas |
| `geoportal.py` | Los mismos temas de 2024, de los servicios abiertos del geoportal del Banco Central de Reserva |
| `vitales.py` | Nacimientos y defunciones por municipio, de 2000 a 2016 |
| `encuesta.py` | La encuesta de hogares, de 2000 a 2025, por departamento |
| `anuales.py` | Árboles perdidos y fallecidos viales de cada año |

Los de los censos y los registros vitales se detienen si los distritos no suman lo mismo que el departamento y el país. Así aparecieron errores de las hojas oficiales: filas cambiadas de municipio, columnas corridas y un año repetido. Se corrigieron con otra publicación oficial y cada corrección está anotada en su programa.

`dudosos` son los distritos donde la población cambió 15% o más y el peso de los nacimientos y las defunciones en ella, comparado con el del país, pasó a ser 1.5 veces el de antes o más, o 0.67 o menos.

El `tema` de cada serie en `catalogo.json` es su categoría en pantalla y en el informe. `mejor` dice hacia dónde es una mejora: sin él, el cambio se muestra sin calificarlo. `solo_niveles` muestra los dos años y no el cambio, cuando las preguntas no miden lo mismo.

En pantalla, `src/componentes/Censos.tsx` pone el cuadro, las gráficas y los mapas de cada categoría, `src/lib/series.ts` calcula y redacta, `src/lib/graficas.ts` dibuja (el mismo dibujo va en la página y en el PDF) y `src/lib/informeSeries.ts` arma el informe.

El mapa pide todo de una vez con `datos_mapa`: los colores, la viñeta de cada territorio y su ficha usan los mismos valores. Al acercarse a un departamento, los colores comparan solo sus distritos.

### Satélite, terreno y calles

Las imágenes están en `public/teselas`, cortadas en cuadros con la misma proyección del mapa: unos 130 MB en total, de los que 56 son la imagen de satélite. Se sirven desde el propio sitio para que nadie más sepa qué lugar se mira. `src/lib/fondos.ts` calcula qué cuadros caen dentro de lo que se ve y pide solo esos.

- `satelite.py`: imagen sin nubes de Sentinel-2 a sus 10 metros originales (un nivel más que las otras capas, hasta el 13), hecha con escenas de noviembre y diciembre de 2026, tipo de suelo de ESA WorldCover y árboles perdidos de Hansen/UMD. También suma las hectáreas por distrito.
- `terreno.py`: relieve con el tipo de suelo en tonos claros, calles y caminos, y los nombres de lugares (`public/geo/lugares.json`). Arriba del archivo están las descargas que necesita.
- `terreno.py vias`: las mismas calles como trazos con su nombre, en `public/teselas/vias` (10 MB en 1,070 archivos; el más pesado viaja en 82 KB). Una imagen de todo el país a nivel de calle no cabría en el sitio.
- `terreno.py plano`: el fondo del plano de calles, en colores planos. `llano` es lo mismo sin ríos, para ponerlo debajo de las casas.
- `terreno.py casas`: 620,859 casas y edificios, ríos y 4,067 lugares públicos con nombre, como trazos, en `public/teselas/casas` (21 MB en 3,824 archivos). De una casa solo se guarda la forma. No entran comercios ni clínicas privadas, porque suelen llevar el nombre de una persona.
- `transporte.py`: recorridos, rutas por territorio, flota, terminales y siniestros del Viceministerio de Transporte. **No usa** las capas de ese servidor que traen datos de personas.
- `ambiente.py`: contornos de los sitios Ramsar y de las áreas protegidas.
- `indice.py`: anota qué cuadros existen.

`src/componentes/Base.tsx` decide qué se ve y dibuja el panel **Capas**. A nivel de país se colorea el dato. Al acercarse, o al elegir un territorio, aparecen el terreno y las calles; el color baja a la mitad y el lugar elegido queda sin color. Los nombres se escriben más de cerca, primero los más importantes, y se omiten los que se encimarían. Lo que la persona elige en el panel manda sobre todo eso.

**La página Mapa.** El mapa ocupa todo el ancho (`amplio`) y sus pies van justo debajo. El cuadro puede ser más ancho o más alto que el dibujo: `medida`, en `acercar.ts`, dice cuánto sobra y ahí se ve más territorio. Lo que se elige abre al lado, con su propio desplazamiento, sin mover los pies del mapa. Las publicaciones van abajo como un collage (`src/componentes/Collage.tsx`): cada pieza lleva un recorte de nuestro plano si la nota tiene punto, o la silueta de su territorio si no. No usa fotos de los medios, que tienen dueño y habría que pedir a otro servidor.

**Los mapitas.** `src/componentes/MapaLugar.tsx` es un mapa pequeño que funciona, con las mismas piezas del grande (`useAcercar`, `useBase`): está en cada pieza del collage que tiene punto y en la página de cada noticia, y se abre en grande. Sigue prácticas de cartografía: barra de escala con distancias redondas, recuadro que ubica la zona en el país, fecha y detalle de la imagen, y precisión a la vista. La marca es el centro de una zona, no un sitio exacto; por eso a menos de 2.5 km de ancho se cambia por un círculo de 250 metros, y no se acerca más de 900 metros. En la página, un dedo desplaza la página y dos mueven el mapa; en grande basta con uno. Se dibujan al acercarse a ellos, no todos al llegar.

**De cerca.** El mapa se acerca hasta ver unos 300 metros de ancho, lo mismo desde el país que desde un departamento (`topeDe`, en `acercar.ts`). Cuando los cuadros de calles ya se verían borrosos, `src/lib/vias.ts` dibuja los trazos en un lienzo y lo pone como una sola imagen, así que moverse no cuesta más y las descargas lo copian igual. A menos de 2.5 km de ancho no se marca nada que solo se sepa por distrito: el centro del distrito parecería señalar una casa. El terreno no tiene más detalle que 19 metros por punto ni el satélite más que 10: a nivel de calle solo sirven de fondo.

El sitio publicado admite 20,000 archivos y 25 MB por archivo en el plan gratuito de Cloudflare. Hoy usa cerca de 11,600.

Para agregar una capa: una fila en `indicadores` con su fuente, por migración, y una columna en `datos/capas`. Para corregir un dato suelto, la pantalla **Datos del mapa**.

## Fichas y láminas

Se hacen en el navegador y no salen de él. `src/lib/fichas.ts` arma el contenido y `src/lib/lienzo.ts` lo dibuja de dos maneras: como imagen (PNG y JPG) o como PDF con texto que se puede buscar y copiar. No usa ninguna librería externa. `informe` junta el mapa que se ve en pantalla (con su satélite), las lecturas de `src/lib/resumen.ts` y el detalle por departamento, municipio y distrito.

## Territorio y otros países

`privado.territorios` guarda país, nivel y territorio superior. El Salvador usa departamento, municipio y distrito (14, 44 y 262).

Una instalación es de un solo país, el que dice `sitio.json`. Para llevarlo a otro, siga [Replicarlo en otro lugar](replicar.md). Tener varios países en el mismo sitio todavía no existe.

Los límites son los del censo 2024. `scripts/territorio/limites.py` los descarga, cierra los huecos de pocos metros que hay entre distritos vecinos y los simplifica; ningún distrito cambia más de 0.3 % de superficie. Sirven para ubicarse, no como límite legal.
