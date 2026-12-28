# Cómo colaborar con el código

Gracias por querer ayudar. No hace falta ser una gran persona programadora: revisar un dato, probar el sitio en un teléfono viejo o corregir un texto también cuenta.

## Tres ideas que mandan

1. **Simple, pero que funcione.** Si algo se puede quitar sin perder nada, se quita. Un dato que falta se muestra como «sin dato»: no se estima.
2. **Primero las tablas.** Antes de una pantalla nueva se piensa qué se va a querer preguntar dentro de un año. Cada dato lleva su territorio, su año, su unidad y su fuente, y así se puede cruzar con cualquier otro.
3. **Lo que no se guarda no se puede filtrar.** Un reporte no lleva autor ni hora. Si un cambio necesita guardar algo de una persona, primero se conversa.

## Probarlo en su computadora

Los pasos están en el [README](README.md#probarlo-en-su-computadora). Necesita Node.js 22 y Docker. Los datos de ejemplo son inventados.

## Qué hace falta hoy

| Si usted sabe de | Ayuda mucho |
| --- | --- |
| Mapas y QGIS | Capas nuevas por distrito con fuente oficial, revisar ubicaciones y límites, simbología más clara |
| Bases de datos | Revisar las consultas y los índices, probar con muchos más reportes |
| Seguridad | Una revisión independiente. Lea [docs/seguridad.md](docs/seguridad.md) y avise en privado, como dice [SECURITY.md](SECURITY.md) |
| Diseño y accesibilidad | Probar con lector de pantalla, letra grande, teléfonos sencillos y mala señal |
| Ciencias sociales | Revisar qué mide cada dato, cómo se nombra y qué se podría malinterpretar |
| Otros países de Centroamérica | Su división territorial y su censo, para llevar el observatorio allá. La guía está en [docs/replicar.md](docs/replicar.md) |

## Cómo enviar un cambio

1. Haga una copia (*fork*) y una rama. Un cambio por propuesta. Antes, lea las [prácticas del código](docs/practicas.md): son pocas.
2. Corra `npm run test:todo`. Si agrega una función de `api`, agregue su fila en la matriz de permisos.
3. Abra un *pull request* y cuente qué cambia y por qué, en lenguaje sencillo.

## Cómo nos tratamos

Con respeto, aunque no estemos de acuerdo. Se discuten las ideas y los datos, no a las personas ni su partido. Quien acose o exponga a alguien no sigue participando.

## Lo que nunca va en este repositorio

Es público. No incluya datos de personas, comunidades u organizaciones, claves, noticias ni casos: eso vive solo en la base. Tampoco servicios que rastreen a quien visita, ni mapas o tipografías que se pidan a otra empresa.
