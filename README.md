# Observatorio Comunitario

Aplicación web para que organizaciones y comunidades registren problemas de su territorio, los revisen y los pongan en un mapa público, **sin exponer a quien los reporta**. Al lado de cada caso van los datos oficiales del lugar.

**[Abrir el sitio](https://observatorio-comunitario.raul-dubon95.workers.dev)** · [Quiero replicarlo](docs/replicar.md) · [Quiero colaborar](CONTRIBUTING.md)

![Mapa de El Salvador por distrito, coloreado según las viviendas con chorro de agua](docs/imagenes/mapa.webp)

> **Estado:** en línea, con datos oficiales, noticias e historia de El Salvador. Antes de recibir reportes de comunidades hay que cumplir la [lista previa al piloto](docs/despliegue.md#antes-de-recibir-datos-reales).

## Contenido

- [Qué se puede hacer](#qué-se-puede-hacer)
- [Cómo protege a las personas](#cómo-protege-a-las-personas)
- [Probarlo en su computadora](#probarlo-en-su-computadora)
- [Cómo está ordenado](#cómo-está-ordenado)
- [Pruebas](#pruebas)
- [Documentación](#documentación)
- [Datos de terceros](#datos-de-terceros)
- [Autoría y licencia](#autoría-y-licencia)

## Qué se puede hacer

- **Ver el país en tres niveles.** Más de cien datos por departamento, municipio o distrito: censo, escuelas, salud, agua, riesgos, transporte y producción. Se comparan, se cruzan y cada uno dice su año y su fuente.
- **Acercarse hasta la calle.** El botón **Capas** cambia entre relieve, plano de calles de OpenStreetMap, satélite y tipo de suelo.
- **Leer las noticias en su lugar.** Cada una lleva su fuente y un mapa pequeño que funciona ahí mismo, con calles y satélite.
- **Llevarse los datos.** Fichas en PDF, PNG o JPG, y archivos para QGIS y Excel.
- **Consultar temas completos:** casos ambientales con los estudios que los tratan, transporte colectivo, acceso a internet e historia del conflicto armado, con lo que dice cada fuente.
- **Reportar sin señal.** Lo pendiente queda cifrado en el teléfono y se envía después.
- **Leerlo sin mapas.** Todo lo público está en `/texto`, para conexiones lentas, lectores de pantalla y programas de IA.

| Satélite y datos de un distrito | Comparar territorios |
| --- | --- |
| ![Imagen de satélite de un distrito con sus datos al lado](docs/imagenes/satelite.webp) | ![Tabla que ordena los municipios según un dato](docs/imagenes/analisis.webp) |

## Cómo protege a las personas

```mermaid
flowchart LR
  P[Plataforma] -->|crea e invita| A[Organización]
  A -->|invita| M[Quien revisa]
  A -->|invita| R[Quien recolecta]
  R -->|reporta, con o sin señal| Z[(Zona privada)]
  Z --> M
  M -->|devuelve con nota| R
  M -->|aprueba| V[Mapa público]
```

| Rol | Se identifica | Qué puede hacer |
| --- | --- | --- |
| Plataforma | Sí, con segundo factor | Crear organizaciones, publicar noticias y casos, corregir datos del mapa y atender solicitudes. **No ve reportes sin publicar** |
| Administra una organización | Sí, con segundo factor | Crear formularios, armar su equipo, revisar, publicar, retirar y descargar |
| Revisa | Sí, con segundo factor | Revisar, devolver, publicar y registrar gestiones |
| Recolecta | **No.** Entra con una invitación, sin nombre, correo ni teléfono | Llenar reportes y ver en qué estado van |

- **El reporte no guarda autor ni hora.** Lo que no se guarda no se puede filtrar.
- **El mapa no señala.** Si una zona tiene menos de tres publicaciones, se muestra la zona mayor.
- **Los temas sensibles** (tierra, ambiente, convivencia) van sin ubicación ni foto, con dos revisiones y detalle máximo de municipio.
- **Nadie más mira.** El mapa, las imágenes y la tipografía salen de este mismo sitio. No hay rastreadores: las visitas se cuentan solo como totales por día.
- **La seguridad vive en la base de datos,** no en la pantalla, y se prueba contra una base real en cada cambio.

Ningún sistema es invulnerable. Lea [qué se protege, cómo y qué no se garantiza](docs/seguridad.md).

## Probarlo en su computadora

Necesita [Node.js 22](https://nodejs.org) y [Docker Desktop](https://www.docker.com/products/docker-desktop/) abierto.

```bash
git clone https://github.com/rauldubon95-ctrl/observatorio-comunitario.git
cd observatorio-comunitario
npm install
npm run base        # enciende una base de datos local
npm run capas       # censo, transporte, producción y agua por territorio
npm run ejemplo     # opcional: 90 publicaciones inventadas
npm run dev         # abre http://localhost:5173
```

No hay que llenar ninguna clave: las locales se crean solas. Las noticias, los casos y la historia no vienen en el repositorio, así que su copia empieza vacía.

Para ver el panel de la plataforma, pida un código y úselo en **Organizaciones → Tengo un código**:

```bash
docker compose exec base psql -U postgres observatorio -c "select privado.nombrar_superadministrador('su@correo.org')"
```

## Cómo está ordenado

| Carpeta o archivo | Contenido |
| --- | --- |
| `sitio.json` | **Lo que cambia en cada instalación:** nombre, quién dirige, país y dirección del código |
| `src/` | La aplicación: `lib` (reglas), `componentes` (piezas) y `paginas` (pantallas) |
| `servidor/` | El servidor, que corre en Cloudflare Workers |
| `base/migraciones/` | La base de datos completa, en pasos numerados |
| `datos/` | Estadística pública y límites territoriales, en archivos que cualquiera puede revisar |
| `public/` | Mapas, imágenes de satélite e íconos |
| `scripts/` | Preparar la base, cargar datos, hacer respaldos y generar los mapas |
| `pruebas/` | `unidad`, `base` y `recorrido` |
| `docs/` | Arquitectura, seguridad, decisiones y guías |

Está hecho con React y TypeScript, un servidor en Cloudflare Workers y PostgreSQL en Neon. Funciona con los planes gratuitos de ambos.

## Pruebas

```bash
npm run test:todo
```

| Grupo | Qué comprueba |
| --- | --- |
| `npm test` | Datos personales, limpieza de fotos, cifrado del teléfono, envío sin señal, cálculos por nivel, archivos PDF, y el orden del repositorio: configuración en un solo lugar, enlaces que funcionan y ninguna clave publicada |
| `npm run test:base` | El backend completo: cuentas, segundo factor, cada rol contra cada función, límites, publicación, borrado y respaldo, contra PostgreSQL real |
| `npm run test:recorrido` | El mismo servidor que se publica, de la invitación al mapa en pantalla de teléfono, con accesibilidad y sin señal |

Las pruebas de la base borran las capas y las publicaciones locales. Vuelva a cargarlas con `npm run capas`.

## Documentación

| Si quiere… | Lea |
| --- | --- |
| Aprender a usar el sitio, sin programar | [Guía para quien lo usa](docs/wiki/Home.md) |
| Hacer su propia copia o llevarlo a otro país | [Replicarlo en otro lugar](docs/replicar.md) |
| Ponerlo en internet, sin costo | [Publicarlo](docs/despliegue.md) |
| Entender cómo funciona por dentro | [Arquitectura](docs/arquitectura.md) |
| Aprender del código o revisarlo | [Prácticas que sigue](docs/practicas.md) |
| Saber por qué se hizo así | [Decisiones y sus razones](docs/decisiones.md) |
| Saber qué protege y qué no | [Seguridad y límites](docs/seguridad.md) |
| Avisar de una falla de seguridad | [Aviso en privado](SECURITY.md) |
| Ver qué ha cambiado | [Cambios](CHANGELOG.md) |

## Datos de terceros

- Límites: capa de distritos del VII Censo de Población 2024, simplificada con `scripts/territorio/limites.py`.
- Censos de 2007 y 2024, estadísticas vitales, encuesta de hogares y Censo Agropecuario 2025: Banco Central de Reserva de El Salvador y la antigua Dirección General de Estadística y Censos. Transporte colectivo: Viceministerio de Transporte. Red vial: Ministerio de Obras Públicas.
- Centros escolares, establecimientos de salud, sistemas de agua, emergencias, riesgo y áreas protegidas: Protección Civil, Ministerio de Educación, Ministerio de Salud, Autoridad Salvadoreña del Agua y Ministerio de Medio Ambiente.
- Calles, casas, ríos y nombres de lugares: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), con licencia ODbL 1.0.
- Imagen de satélite: contiene datos Copernicus Sentinel-2 modificados. Relieve, suelo y árboles perdidos: Copernicus, ESA WorldCover y Hansen/UMD.

Cada dato, con su enlace y sus límites, está en la página **Análisis**. Las licencias completas, en [NOTICE](NOTICE).

## Autoría y licencia

Idea, criterio social y dirección: **José Raúl Dubón Huezo**, sociólogo. Construido en colaboración con Claude, de Anthropic: él define el problema, decide y revisa; Claude programa y prueba.

Licencia [AGPL-3.0 o posterior](LICENSE). Puede usarlo, estudiarlo y modificarlo. Si ofrece en línea una versión modificada, debe compartir su código y [conservar la atribución](NOTICE). Para citarlo, use el botón **Cite this repository**.
