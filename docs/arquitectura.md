# Arquitectura

```mermaid
flowchart TB
  subgraph Telefono[Teléfono o computadora]
    W[Aplicación web instalable<br/>React + TypeScript]
    B[(Bóveda cifrada<br/>IndexedDB + AES-GCM)]
    W --- B
  end
  subgraph Supabase
    AU[Cuentas y segundo factor]
    API[Esquema api<br/>solo funciones]
    PR[(Esquema privado<br/>tablas, sin acceso directo)]
    AU --> API --> PR
  end
  W -->|HTTPS| AU
  W -->|HTTPS| API
```

## Piezas

| Carpeta | Contenido |
| --- | --- |
| `src/lib` | Reglas sin pantalla: cifrado, cola de envío, limpieza de fotos, territorio |
| `src/paginas/recolectar` | Lo que usa quien recolecta. Todo lo que guarda pasa por la bóveda |
| `src/paginas/panel` | Lo que usa el personal de las organizaciones y la plataforma |
| `supabase/migrations` | La base completa: estructura, reglas, funciones y territorio |
| `scripts` | Territorio, respaldo, entorno local y datos de ejemplo |
| `pruebas` | `unidad`, `base` y `recorrido` |

## La base

- **`privado`** contiene las tablas. No está expuesto, nadie tiene permisos sobre él y todas sus tablas tienen RLS activo sin políticas, que equivale a negar todo.
- **`api`** contiene solo funciones. Cada una comprueba quién llama antes de hacer nada.

Una visita sin cuenta puede ejecutar cinco funciones: `mapa_publico`, `categorias`, `gestiones_publicas`, `enviar_solicitud` y `latido`. Una prueba falla si aparece una sexta.

## Recorrido de un reporte

`recibido` → `publicado`, `devuelto` o `rechazado`. Uno devuelto se corrige y vuelve a `recibido` con una vuelta más, así que las aprobaciones anteriores ya no cuentan. Uno publicado puede pasar a `retirado`.

## Territorio y otros países

`privado.territorios` guarda país, nivel y territorio superior. El Salvador usa departamento, municipio y distrito (14, 44 y 262).

Para agregar un país: preparar su lista y su mapa como en `scripts/territorio/construir.mjs`, crear una migración y permitir elegir país en la aplicación. Esto último todavía no existe.

Los límites salen de geoBoundaries y se adaptaron a mano. `datos/territorio/equivalencias-geoboundaries.csv` explica cada caso, incluidos dos que se dedujeron por descarte (Sonsonate y Sonzacate). Sirven para ubicarse, no como límite legal.
