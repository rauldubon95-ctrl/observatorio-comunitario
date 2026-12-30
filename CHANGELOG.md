# Cambios

Lo que cambió para quien usa el sitio o el código. El detalle está en la historia de *commits*.

## 2026-12-30

- **2007 y 2024, lado a lado**: en Análisis se elige una categoría (servicios, educación, migración, vivienda, trabajo o población) y salen el cuadro de los dos censos, dos gráficas y las notas al pie. Antes ese cuadro estaba plegado. Cada categoría se descarga sola, en una hoja.
- Trece datos nuevos para comparar, entre ellos estudios de bachillerato y universidad, personas nacidas en otro distrito o en otro país, jefatura femenina del hogar, población que trabaja y edades. Los de antes no cambiaron.
- Las edades de la población en los dos censos, y dos mapas con los mismos colores en «Dónde cambió más».
- El informe en PDF abre con un resumen por categoría y dedica una hoja a cada una.

## 2026-12-29

- **Series de tiempo** en Análisis: elija un departamento, un municipio o un distrito y vea qué cambió entre los censos de 2007 y 2024. Los 262 municipios de 2007 son los distritos de hoy; para los 44 municipios actuales se suman los que los forman.
- Lo que se mide cada año: nacimientos y defunciones (2000 a 2016), árboles perdidos (2001 a 2025), fallecidos en siniestros viales (2021 a 2025) y, por departamento, pobreza, ingreso, desempleo y remesas (2000 a 2025). Población desde 1930 por departamento.
- Informe en PDF de cada lugar con sus gráficas, los valores de cada año, lo que no se puede comparar y las fuentes. También en imagen, y todas las series en un CSV.
- La ficha del mapa lleva a las series del mismo lugar, y la versión en texto también las trae.

## 2026-12-28

- Cada noticia con punto lleva un mapa pequeño que funciona: se acerca, cambia entre calles y satélite, y se abre en grande. De cerca, el punto se vuelve un círculo para no señalar una casa.
- Imagen de satélite de noviembre y diciembre de 2026, a 10 metros por punto. Antes era de la época seca anterior, a 19.
- El mapa ocupa todo el ancho y las publicaciones se ven como un collage.
- Plano de calles de OpenStreetMap en **Capas**, con casas y lugares públicos, y noticias ubicadas en su cantón o colonia.
- Invitar en un solo paso: el código se genera al elegir para quién es, y cada persona pone su correo y su contraseña.
- Botones para compartir por WhatsApp y Facebook, sin programas de esas empresas.
- Guía para quien usa el sitio, en `docs/wiki`, pensada para la pestaña Wiki.
- **Para quien replica:** lo que cambia en cada instalación está en `sitio.json`; guías para replicarlo y prácticas del código.
- **Corregido:** el mapa de cerca volvía a dibujar las calles sin parar, lo que gastaba batería.

## 2026-12-27

- Ficha en PDF que abre con el lugar en grande y con los colores que la persona está viendo.
- Estudios académicos de los casos ambientales y análisis de la brecha digital.
- El mapa se acerca hasta ver cada calle con su nombre.

## 2026-12-26

- Datos en tres niveles, escuelas, historia y fichas para descargar.
- Ambiente, transporte y capas de satélite.
- Métricas sin datos personales, versión en texto para IA y conexiones lentas, y cambio de contraseña.
- Invitaciones con código QR.

## 2026-12-25

- Primera versión: recolección sin señal, revisión y mapa público.
- Servidor en Cloudflare Workers y base en Neon.
- Noticias con su fuente, censo por territorio y análisis.
