# Observatorio Comunitario

Aplicación web para que organizaciones y comunidades registren problemas de su territorio, los revisen y los pongan en un mapa público, **sin exponer a quien los reporta**.

Empieza en El Salvador y está pensada para cualquier país de Centroamérica.

> **Estado:** en línea, con datos oficiales, noticias e historia. Antes de recibir reportes de comunidades hay que cumplir la [lista previa al piloto](docs/despliegue.md#antes-de-recibir-datos-reales).

## Cómo funciona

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
| Plataforma | Sí, con segundo factor | Crear organizaciones, invitar a quien las administra, publicar noticias, casos ambientales, estudios y hechos históricos, corregir datos del mapa, ver las métricas y atender solicitudes. **No ve reportes sin publicar** |
| Administra una organización | Sí, con segundo factor | Crear formularios, armar su equipo, revisar, publicar, retirar y descargar |
| Revisa | Sí, con segundo factor | Revisar, devolver, publicar y registrar gestiones |
| Recolecta | **No.** Entra con una invitación, sin nombre, correo ni teléfono | Llenar reportes y ver en qué estado van |

## Qué lo hace distinto

- **El reporte no guarda autor ni hora.** El teléfono conserva un folio secreto y la base solo su huella.
- **Funciona sin señal.** Lo pendiente queda cifrado en el teléfono y se borra al enviarse.
- **El mapa no señala.** Si una zona tiene menos de tres publicaciones, se muestra la zona mayor.
- **Temas sensibles** (tierra, ambiente, convivencia): sin ubicación ni foto, dos revisiones y detalle máximo de municipio.
- **Contexto con datos oficiales, en tres niveles.** Más de cien datos por distrito, municipio o departamento: censo, escuelas, salud, agua, riesgos, transporte y producción. Se pueden comparar y cruzar.
- **Fichas para llevar.** Cada territorio, mapa y cuadro se descarga en PDF, PNG o JPG. También hay archivos para QGIS y Excel.
- **Ambiente.** Casos ambientales y sitios Ramsar sobre imágenes de satélite, con el suelo y los árboles perdidos desde 2001, y los estudios académicos que tratan cada caso.
- **Brecha digital.** Internet en casa, uso de internet y computadora, por distrito, con un análisis de qué tan parejo es el acceso.
- **Transporte.** Recorridos, flota y siniestros viales por departamento, municipio y distrito, sobre la población y otros datos.
- **El territorio, de cerca.** Al acercarse a un departamento, municipio o distrito aparecen el relieve, las calles y los nombres de cantones, caseríos y cerros. Se puede seguir acercando hasta ver cada calle con su nombre. El botón **Capas** cambia a un plano de calles de OpenStreetMap con casas y lugares públicos, a satélite o a tipo de suelo, y gradúa el color del dato.
- **Historia.** Las masacres del conflicto armado, ubicadas y con lo que dice cada fuente. Se descarga con mapa, análisis y detalle por territorio.
- **Noticias con su fuente.** Llevan marca propia en el mapa, en su cantón o colonia cuando se sabe, y enlace, y no se mezclan con lo que verificó una organización.
- **Sin terceros mirando.** Mapa y tipografía propios; no hay rastreadores. Las visitas y descargas se cuentan aquí mismo, solo como totales por día.
- **Abierto a las IA.** Todo lo público está en `/texto`, una página por lugar, para que lo lean y lo citen con su fuente.
- **La seguridad vive en la base de datos,** no en la pantalla ni en el servidor, y se prueba contra una base real en cada cambio.

## Probarlo en su computadora

Necesita [Node.js 22](https://nodejs.org) y [Docker Desktop](https://www.docker.com/products/docker-desktop/) abierto.

```bash
npm install
npm run base        # enciende una base de datos local
npm run capas       # censo, transporte, producción y agua por territorio
npm run ejemplo     # opcional: 90 publicaciones inventadas
npm run dev         # abre http://localhost:5173
```

Para ver el panel de la plataforma, pida un código y úselo en **Organizaciones → Tengo un código**:

```bash
docker compose exec base psql -U postgres observatorio -c "select privado.nombrar_superadministrador('su@correo.org')"
```

## Pruebas

```bash
npm run test:todo
```

| Grupo | Qué comprueba |
| --- | --- |
| `npm test` | Datos personales, limpieza de fotos, cifrado del teléfono, envío sin señal, territorio, cálculos por nivel, fechas y cifras históricas, archivos PDF |
| `npm run test:base` | El backend completo: cuentas, segundo factor, cada rol contra cada función, límites, publicación, borrado y respaldo, contra PostgreSQL real |
| `npm run test:recorrido` | El mismo servidor que se publica, de la invitación al mapa en pantalla de teléfono, con accesibilidad y sin señal |

Las pruebas de la base borran las capas y las publicaciones locales. Vuelva a cargarlas con `npm run capas`.

¿Quiere ayudar? Lea [cómo colaborar](CONTRIBUTING.md).

## Datos de terceros

- Límites: capa de distritos del VII Censo de Población 2024, simplificada con `scripts/territorio/limites.py`.
- Censo 2024 y Censo Agropecuario 2025: Banco Central de Reserva de El Salvador. Transporte colectivo: Viceministerio de Transporte. Red vial: Ministerio de Obras Públicas. Cada fuente, con su enlace y sus límites, está en la página **Análisis**. Se toman de sus tabulados oficiales con `scripts/capas/tabulados.py`.
- Centros escolares, establecimientos de salud, sistemas de agua, emergencias, riesgo y áreas protegidas: Protección Civil, Ministerio de Educación, Ministerio de Salud, Autoridad Salvadoreña del Agua y Ministerio de Medio Ambiente. Se toman de sus capas públicas con `scripts/capas/servicios.py`.
- Ríos, lagos, calles y nombres de lugares (`public/geo/agua.json`, `datos/cuerpos-agua.csv`, `public/teselas/calles`, `public/teselas/vias`, `public/geo/lugares.json`): © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), con licencia ODbL 1.0.

## Documentación

- [Arquitectura](docs/arquitectura.md)
- [Seguridad y límites](docs/seguridad.md)
- [Publicarlo en internet, sin costo](docs/despliegue.md)
- [Decisiones y sus razones](docs/decisiones.md)

## Autoría y licencia

Idea, criterio social y dirección: **José Raúl Dubón Huezo**, sociólogo. Construido en colaboración con Claude, de Anthropic: él define el problema, decide y revisa; Claude programa y prueba.

Licencia [AGPL-3.0 o posterior](LICENSE). Puede usarlo, estudiarlo y modificarlo. Si ofrece en línea una versión modificada, debe compartir su código y [conservar la atribución](NOTICE). Para citarlo, use el botón **Cite this repository**.
