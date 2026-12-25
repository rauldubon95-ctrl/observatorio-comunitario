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
| `src/lib` | Reglas sin pantalla: cifrado, cola de envío, limpieza de fotos, territorio |
| `src/paginas/recolectar` | Lo que usa quien recolecta. Todo lo que guarda pasa por la bóveda |
| `src/paginas/panel` | Lo que usa el personal de las organizaciones y la plataforma |
| `servidor/nucleo.ts` | El backend, sin depender de Cloudflare: así se prueba entero |
| `servidor/trabajador.ts` | Lo conecta con Cloudflare y Neon |
| `base/migraciones` | La base completa: cuentas, estructura, reglas, funciones, territorio y puerta |
| `scripts` | Migraciones, territorio, respaldo, entorno local y datos de ejemplo |
| `pruebas` | `unidad`, `base` y `recorrido` |

## El servidor

Es delgado a propósito: frena abusos, revisa método, origen y tamaño, y pasa el contenido **sin abrirlo**. La base lo valida.

Tiene tres secretos, cargados en Cloudflare: `URL_BASE` (la conexión), `PIMIENTA` (se mezcla con cada contraseña antes de enviarla a la base) y `LLAVE` (cifra los secretos del segundo factor). Una copia de la base sin ellos no permite probar contraseñas ni generar códigos.

Recuerda dos minutos el mapa y las categorías, para no despertar la base en cada visita. Por eso un retiro puede tardar hasta dos minutos en verse.

## La base

- **`puerta`** es lo único que alcanza el servidor: ocho funciones. Reconoce la sesión y ejecuta la función pedida; nombres y tipos salen del catálogo, nunca del texto recibido.
- **`api`** contiene lo que la aplicación puede pedir. Cada función comprueba quién llama antes de hacer nada.
- **`privado` y `cuentas`** contienen las tablas. Todas tienen RLS activo sin políticas, que equivale a negar todo.

El rol `puerta` no puede leer tablas, crear objetos ni ejecutar `api` por su cuenta. Quien robe esa credencial puede hacer lo mismo que cualquier visita.

Sin sesión se pueden pedir cuatro funciones: `mapa_publico`, `categorias`, `gestiones_publicas` y `enviar_solicitud`. Una prueba falla si aparece una quinta.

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

## Territorio y otros países

`privado.territorios` guarda país, nivel y territorio superior. El Salvador usa departamento, municipio y distrito (14, 44 y 262).

Para agregar un país: preparar su lista y su mapa como en `scripts/territorio/construir.mjs`, crear una migración y permitir elegir país en la aplicación. Esto último todavía no existe.

Los límites salen de geoBoundaries y se adaptaron a mano. `datos/territorio/equivalencias-geoboundaries.csv` explica cada caso, incluidos dos que se dedujeron por descarte (Sonsonate y Sonzacate). Sirven para ubicarse, no como límite legal.
