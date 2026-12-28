# Prácticas que sigue este código

Para quien quiera aprender del proyecto o revisarlo. Cada práctica dice **dónde verla** y **qué la comprueba**, para que no sea solo una promesa.

## Programación

| Práctica | Dónde verla | Qué la comprueba |
| --- | --- | --- |
| **Lo que cambia vive en un solo lugar.** Nombre, país, dirección del código y quién dirige están en un archivo de configuración | `sitio.json` | `pruebas/unidad/repositorio.test.ts` falla si uno de esos valores aparece en otra parte |
| **Los datos no son código.** Cifras, años, límites y listas de lugares están en archivos de datos o en la base | `datos/`, tabla `indicadores` | Las pruebas de territorio y de cálculo por nivel |
| **Las claves no están en el código** | Secretos de Cloudflare; `.env.example` solo dice los nombres | gitleaks revisa toda la historia en cada cambio; otra prueba busca claves en los archivos |
| **Reglas separadas de las pantallas.** Lo que decide no sabe de botones | `src/lib` frente a `src/paginas` | `pruebas/unidad` las prueba sin abrir un navegador |
| **Una pieza, un trabajo.** El mapa grande, el de Historia y los mapitas comparten el acercamiento y las capas | `src/componentes/acercar.ts`, `Base.tsx` | El recorrido los usa todos |
| **Tipos estrictos** | `tsconfig.json` (`strict`, `noUncheckedIndexedAccess`) | `npm run tipos` |
| **El comentario dice por qué,** no qué | Todo el código | La revisión de cada cambio |
| **La base cambia por pasos numerados.** Un paso aplicado no se edita: se agrega otro | `base/migraciones` | `scripts/migrar.mjs` guarda la huella de cada uno y se niega si cambió |
| **Pocas dependencias, con versión fija** | `package.json` | `npm audit` en cada cambio y Dependabot cada semana |
| **Una falta no se rellena.** Un dato que no existe se muestra como «sin dato» | `src/lib/capas.ts` | Pruebas de cálculo por nivel |

## Arquitectura web

| Práctica | Dónde verla | Qué la comprueba |
| --- | --- | --- |
| **Defensa en capas.** Pantalla, servidor y base revisan cada una por su lado, y manda la base | [Arquitectura](arquitectura.md#la-base) | `pruebas/base/permisos.test.ts`: cada rol contra cada función |
| **Permiso mínimo.** El servidor entra con un rol que no lee tablas | `base/migraciones/06_puerta.sql` | Una prueba falla si ese rol gana un permiso |
| **Guardar lo menos posible.** Un reporte no tiene autor ni hora | [Seguridad](seguridad.md) | Pruebas de la base |
| **Política de contenido estricta.** El navegador solo carga lo que sale de este sitio | `servidor/cabeceras.ts` | El recorrido falla si la página pide algo a otro servidor |
| **Nada que ejecute texto ajeno.** Sin `eval` ni HTML directo; lo público en texto se escapa | `eslint.config.js`, `servidor/texto.ts` | El corrector lo prohíbe y una prueba mete código en cada campo |
| **Límites de uso** por dirección, por cuenta y por acción | `wrangler.jsonc`, función `limitar` | Pruebas de la base |
| **Primero el teléfono y la mala señal.** Se instala, guarda sin conexión y cifra lo pendiente | `src/lib/boveda.ts`, `cola.ts` | El recorrido corre en pantalla de teléfono y corta la señal |
| **Accesible.** Teclado, contraste, lector de pantalla y otra forma de leer cada gráfica | Todas las páginas | axe revisa las pantallas en el recorrido |
| **Se puede leer sin la aplicación** | `/texto` | Pruebas de `servidor/texto.ts` |
| **El mismo programa que se publica es el que se prueba** | `scripts/local.mjs` | `npm run test:recorrido` levanta el servidor real y una base real |

## Cartografía

| Práctica | Cómo se aplica |
| --- | --- |
| Tasas y no totales en el color | Un mapa de totales solo muestra dónde vive más gente |
| La marca dice qué tan preciso es el dato | Cuadro si se sabe el cantón o la colonia, rombo si solo se sabe el distrito, sin marca si solo se sabe el municipio |
| No prometer más detalle del que hay | De cerca, el punto se vuelve un círculo de 250 metros. El satélite dice su fecha y sus metros por punto |
| Escala, recuadro de ubicación, fuente y fecha | En el mapa, en los mapitas y en cada descarga |
| Los nombres no se enciman | Entran primero los lugares más importantes, y el que no cabe se omite |
| Satélite hecho con varias fechas, no con una foto | Se quitan las nubes con la banda de calidad de Sentinel-2 y se combinan varias tomas. El color se ajusta igual en todo el país, para que dos lugares se puedan comparar |
| «Sin dato» se ve distinto de cero | En gris, con su propia entrada en la leyenda |

## Cómo se trabaja un cambio

1. Una rama por cambio y un *pull request* que cuenta qué cambia y por qué.
2. Controles automáticos en cada envío: corrector, tipos, las tres clases de pruebas, claves en toda la historia (gitleaks) y análisis de seguridad (CodeQL).
3. Si toca la base, la migración se aplica antes de publicar.
4. Quien dirige lo aprueba. Lo importante queda anotado en [Decisiones](decisiones.md), con lo que se pierde al decidirlo.

## Lo que no se puede prometer

Ningún programa es imposible de vulnerar, y desconfíe de quien diga lo contrario. Lo que hay aquí son defensas que se prueban en cada cambio y una lista honesta de [lo que no se garantiza](seguridad.md#lo-que-este-sistema-no-garantiza). **Falta una revisión hecha por alguien ajeno al proyecto**, sobre todo del inicio de sesión. Si usted sabe de eso, [lea cómo avisar](../SECURITY.md).
