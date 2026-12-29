# Replicarlo en otro lugar

Esta guía es para quien quiera su propio observatorio. Hay dos caminos y cuestan muy distinto:

| Quiere… | Qué tiene que hacer | Hace falta programar |
| --- | --- | --- |
| Otra copia para **El Salvador**, con otro nombre u otra organización | [Pasos 1 a 3](#1-haga-su-copia) | No. Editar un archivo y seguir la guía de publicación |
| Llevarlo a **otro país** | Todo lo anterior y [los pasos 4 a 7](#4-el-territorio-de-otro-país) | Sí. Lo que más tarda no es el programa, sino conseguir y revisar los datos |

La licencia es [AGPL-3.0](../LICENSE): puede usarlo y cambiarlo. Si ofrece en línea una versión modificada, comparta su código y conserve la [atribución](../NOTICE).

## 1. Haga su copia

1. En GitHub, toque **Fork**. Si quiere empezar sin la historia de cambios, use **Code → Download ZIP** y súbalo a un repositorio nuevo.
2. Compruebe que funciona en su computadora antes de cambiar nada: [cómo probarlo](../README.md#probarlo-en-su-computadora).

Los casos, las noticias y la historia **no vienen en el repositorio**. Su copia empieza vacía, con los datos oficiales del censo y los mapas.

## 2. Ponga sus datos en `sitio.json`

Es el único archivo que hay que editar para cambiar de nombre. Lo leen la página, el servidor y los programas de `scripts`.

| Campo | Qué es | Ejemplo |
| --- | --- | --- |
| `sitio.nombre` | Nombre que se ve en la página, las fichas, los enlaces compartidos y el segundo factor | `Observatorio Comunitario` |
| `sitio.dirige` | Quién responde. Sale en el aviso de privacidad | nombre y oficio |
| `sitio.codigo`, `sitio.rama` | Dónde está su código y en qué rama | dirección de GitHub |
| `sitio.sitioPropio` | Otra página suya. Las visitas que llegan de ahí se cuentan aparte | un dominio, sin `https://` |
| `pais.codigo` | Dos letras. Con ellas empieza el código de cada territorio | `SV` |
| `pais.nombre`, `pais.region` | Como se escriben en los textos | |
| `pais.vecinos` | Códigos de los demás países de la región, para agrupar las visitas | |
| `pais.idioma` | Cómo se escriben números y fechas | `es-SV` |
| `pais.latitud` | La del centro del país. Con ella el mapa calcula los metros | `13.7` |
| `pais.ciudades` | Lugares grandes que se rotulan en las gráficas | códigos de distrito |
| `pais.ejemplos` | Un departamento, un municipio y un distrito, para enseñar a las IA cómo son las direcciones | códigos |

Cambie también, porque GitHub y los teléfonos los leen aparte:

- `package.json` (`repository`) y `CITATION.cff` (`repository-code`).
- `public/portada.png`, la imagen que se ve al compartir un enlace, y los íconos de `public/`.
- `.github/ISSUE_TEMPLATE/config.yml` y el enlace del sitio en `README.md`.
- `docs/wiki`: la guía para el público nombra el sitio y su dirección.
- `NOTICE`: agregue su nombre, sin quitar los que están.

Corra `npm test`. Una prueba revisa que `sitio.json` esté completo y que ninguno de esos valores haya quedado escrito en otra parte.

## 3. Publíquelo

Siga [Publicarlo en internet, sin costo](despliegue.md). Antes de recibir reportes de personas, cumpla la [lista previa](despliegue.md#antes-de-recibir-datos-reales) y lea [lo que el sistema no garantiza](seguridad.md#lo-que-este-sistema-no-garantiza).

Haga suyas tres cosas que ningún archivo resuelve:

- **El aviso de privacidad** (`src/paginas/Textos.tsx`) está escrito para la ley salvadoreña. Una persona abogada tiene que revisarlo.
- **Quién revisa.** Los temas sensibles piden dos personas distintas.
- **Las claves.** Genere las suyas. Las de otra instalación no sirven ni deben compartirse.

---

## 4. El territorio de otro país

El programa trabaja con **tres niveles**. Aquí se llaman departamento, municipio y distrito. Hágalo en una base nueva, antes de publicar: una migración ya aplicada no se puede editar, pero en una base que todavía no existe sí.

1. En `datos/territorio`:

   | Archivo | Contenido |
   | --- | --- |
   | `departamentos.txt` | `CLAVE\|Nombre`, una línea por departamento |
   | `distritos.txt` | `CLAVE\|Municipio\|Distrito;Distrito;Distrito` |
   | `limites-censo2024.geojson` | Polígonos del nivel más pequeño, con su código en la propiedad `c` |
   | `comprobacion.json` | Cuántos lugares debe haber en cada nivel y la huella SHA-256 del archivo de límites |

2. Corra `npm run territorio`. Escribe la lista de lugares, el mapa y la migración `05_territorio_sv.sql`. Se detiene si las cuentas no cuadran o si un límite no tiene su nombre.
3. Si sus niveles se llaman de otra manera, busque `Departamento`, `Municipio` y `Distrito` en `src` y `servidor`. Hoy esos nombres están en los textos, no en la configuración.

## 5. Las reglas que cambian de un país a otro

| Qué | Dónde | Nota |
| --- | --- | --- |
| Documentos y teléfonos que se detectan en un texto | `src/lib/privacidad.ts` **y** `privado.dato_personal` en `03_reglas.sql` | Las dos a la vez: una prueba las compara |
| Hora oficial | `07_zona_horaria.sql` y `15_metricas.sql` | De Belice a Costa Rica la hora es la misma. Panamá lleva una más |
| Temas de los reportes y cuáles son sensibles | `02_estructura.sql`, tabla `categorias` | Decídalo con las comunidades, no con quien programa |

## 6. Los datos

1. **Qué se mide.** Las tablas `fuentes` e `indicadores` se llenan en las migraciones 09, 10, 11, 12, 16 y 17. Cada indicador lleva su unidad, su fuente, qué significa y cómo se suma. Cambie esas filas por las de su país.
2. **Los valores.** Van en `datos/capas`, en archivos CSV con una fila por territorio y una columna por indicador. Una celda vacía es «sin dato», nunca cero. `periodos.json` dice el año.
3. **Cárguelos** con `npm run capas`.

De los programas de `scripts/capas`, estos sirven para cualquier lugar, porque parten de los límites que usted puso:

- `satelite.py`: imagen, tipo de suelo y árboles perdidos. Cambie `PERIODO` por una época con pocas nubes en su zona.
- `terreno.py`: relieve, calles, casas y nombres, con archivos libres de OpenStreetMap y Copernicus. Arriba del archivo dice cuáles bajar.
- `indice.py`: siempre al final.

Estos leen publicaciones salvadoreñas y sirven solo como ejemplo de cómo hacerlo: `tabulados.py`, `microdatos.py`, `servicios.py`, `transporte.py` y `ambiente.py`.

**Series de tiempo.** Los programas de `scripts/series` leen publicaciones salvadoreñas. Para otro país, cambie los CSV de `datos/series` y su `catalogo.json`, y corra `npm run series`. Las frases que cuentan cómo era el territorio antes están en `equivalencia`, en `src/lib/series.ts`. Si borra `public/geo/series.json`, el apartado no aparece y lo demás sigue igual.

## 7. Las páginas y las pruebas

- **Historia** trata del conflicto armado salvadoreño, y **Transporte** de los registros de su viceministerio. Si no aplican, quite su ruta en `src/App.tsx`, su enlace en el menú y su página en `servidor/texto.ts`.
- Las pruebas usan lugares de El Salvador. Cámbielos y corra `npm run test:todo`. No publique hasta que pasen todas: las de `pruebas/base` son las que comprueban que nadie vea lo que no debe.

---

## Si se traba

Abra un [*issue*](https://github.com/rauldubon95-ctrl/observatorio-comunitario/issues) y cuente qué paso seguía y qué salió. No escriba claves ni datos de personas. Si lo lleva a otro país, cuéntelo: lo que aprenda le sirve a quien siga.
