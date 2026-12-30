# Observatorio Comunitario

Registro protegido de problemáticas territoriales. Dirige José Raúl Dubón Huezo, sociólogo; responda en español, de usted, breve y sin inventar datos.

## Reglas que no se rompen

1. **Este repositorio es público.** Nunca escriba aquí datos reales, nombres de comunidades piloto, organizaciones participantes, claves ni análisis de riesgo sobre personas o lugares concretos. Ni en código, ni en pruebas, ni en mensajes de commit. Tampoco las noticias, los casos ambientales, los estudios que los tratan ni los hechos históricos: viven solo en la base. La única excepción es la estadística oficial ya publicada y las imágenes de satélite de todo el país, en `datos/`, `public/geo/` y `public/teselas/`.
2. **Un reporte nunca guarda autor ni hora.** No agregue columnas, registros ni bitácora que lo relacionen con quien recolecta.
3. **Las tablas no se exponen.** El servidor entra con el rol `puerta`, que solo ejecuta funciones de `puerta`. Todo acceso pasa por funciones de `api` que comprueban permisos en la primera línea.
4. **La base decide, la pantalla ayuda.** Toda validación de seguridad existe en SQL y tiene una prueba que intenta romperla.
5. **Quien recolecta guarda solo en la bóveda** (`src/lib/boveda.ts`). Nada en `localStorage`.
6. **Sin terceros:** ni analítica, ni mapas o tipografías externas, ni registros con direcciones IP. Las métricas propias son solo totales por día (`privado.metricas`): nunca una fila por visita, ni el territorio que se miró, ni nada de quien recolecta.
7. Los textos públicos son neutrales: describen el servicio, no opinan sobre gobiernos ni partidos.

## Trabajo diario

```bash
npm install && npm run base   # necesita Docker
npm run dev
npm run test:todo          # antes de proponer cualquier cambio
npm run base:reiniciar     # aplica las migraciones desde cero
npm run capas              # carga datos/capas y datos/cuerpos-agua.csv
```

- **Nada fijo en el código.** El nombre, el país, quién dirige y la dirección del repositorio viven solo en `sitio.json`; se leen con `SITIO` y `PAIS` de `src/sitio.ts`. Los años de los datos, en `datos/capas/periodos.json`. `pruebas/unidad/repositorio.test.ts` falla si uno se repite, si un enlace de la documentación está roto o si aparece una clave.
- La base publicada ya tiene aplicadas las migraciones 01 a 19: no las edite, solo agregue nuevas.
- **Lo que se publica en `construccion/primera-version` llega al sitio.** Cloudflare publica desde ahí; `main` es la portada en GitHub y no publica nada. Si un cambio necesita una migración, aplíquela primero en Neon.
- Lo público existe dos veces: la aplicación y la versión en texto (`servidor/texto.ts`). Si agrega contenido público, póngalo en las dos y escape todo con `e()`.
- Un dato que falta se deja sin fila y se muestra como «sin dato». No lo rellene ni lo estime.
- **Toda función de `api` queda al alcance de cualquiera con sesión.** Una nueva necesita: comprobación de permisos en la primera línea, `set search_path = ''` y su fila en la matriz de `pruebas/base/permisos.test.ts`.
- Una tabla nueva de `privado` va también en `scripts/respaldo.mjs`: una prueba lo comprueba.
- **Ficha en PDF:** abre con el lugar grande y con los colores de lo que la persona está viendo (`src/lib/mapaficha.ts`). El grupo de color se calcula con todo el país, para que dos fichas se puedan comparar.
- Los secretos (`URL_BASE`, `PIMIENTA`, `LLAVE`) viven en Cloudflare. Nunca los pida, muestre ni escriba.
- La regla de datos personales vive en dos sitios, `src/lib/privacidad.ts` y `privado.dato_personal`. Cámbielas juntas; una prueba las compara.
- **Mapa:** hay un solo componente (`src/componentes/Mapa.tsx`) para Mapa, Ambiente y Transporte. Los cuadros salen de `scripts/capas/satelite.py`, `terreno.py` y `transporte.py`; después corra `scripts/capas/indice.py`. Nunca pida imágenes a otro servidor.
- **Capas:** `src/componentes/Base.tsx` decide el fondo, las calles, los nombres y cuánto tapa el color; el mapa de Historia usa lo mismo. Al acercarse tiene que verse el territorio, nunca solo un color liso. Una capa nueva lleva su fuente en `CREDITOS` (`src/lib/fondos.ts`): de ahí sale el pie del mapa y de las descargas.
- **Acercar el mapa:** elegir un territorio, o tocar su nombre en el camino de arriba, lleva el mapa hasta ahí (`acercar.ts` y `ControlesMapa.tsx`). El mapa de Historia (`MapaHechos.tsx`) usa lo mismo. Las listas «Ver el país por», «Acercar el mapa a» y «Buscar un…» son un solo control (`ElegirNivel` y `AcercarA`, en `Zona.tsx`) para Mapa, Ambiente, Transporte e Historia, y las cuatro descargan el mapa que se está viendo con `laminaMapa`.
- **Calles de cerca:** `src/lib/vias.ts` dibuja los trazos de `public/teselas/vias` (`terreno.py vias`). El tope del acercamiento es en metros (`topeDe`), no en veces. A menos de 2.5 km de ancho (`A_PIE`) no se dibuja nada que solo se sepa por distrito: parecería señalar una casa.
- **Invitar:** quien invita nunca escribe el correo de la persona ni le pone contraseña. `invitar_organizacion` crea el espacio y el código en un paso; `revisar_codigo` es pública y solo dice para qué sirve un código, nunca de qué organización es. Ninguna función devuelve el correo de una cuenta: hay una prueba que lo comprueba.
- **Compartir:** `src/componentes/Compartir.tsx` son enlaces, sin programas ni logotipos de terceros, y nunca van en una invitación. `servidor/portadas.ts` decide qué se ve al pegar el enlace: solo reconoce lugares de nuestra lista y códigos con la forma correcta.
- **QR:** se dibuja con `src/componentes/Qr.tsx`, nunca con un servicio externo. La invitación de quien recolecta no se imprime, y la tarjeta impresa no lleva el nombre de la organización.
- **Plano de calles:** es el fondo `plano`, con copias propias de OpenStreetMap (`terreno.py plano casas`). Desde `VIAS_DESDE` se dibujan también casas, ríos y lugares públicos de `public/teselas/casas`, y la base pasa a `llano`, igual pero sin ríos. Nunca use los cuadros de openstreetmap.org. No agregue comercios ni clínicas privadas: llevan nombres de personas.
- **Noticias en el mapa:** cuadro si se sabe el cantón, caserío, colonia o escuela (`longitud` y `latitud`, a cien metros); rombo si solo se sabe el distrito; sin marca si solo se sabe el municipio. Un tema sensible nunca lleva punto: lo impide la base. Un punto se toma de OpenStreetMap o de la lista de escuelas, con una sola coincidencia; si hay duda, se deja el distrito. Las coordenadas viven solo en la base.
- **Mapitas:** `MapaLugar.tsx`. Cada noticia con punto lleva uno que funciona ahí mismo, con «Calles» y «Satélite». De cerca la marca se vuelve un círculo: nunca señale una casa. Google Maps y OpenStreetMap solo como enlaces que la persona toca, nunca como imágenes cargadas en la página.
- **Página Mapa:** el mapa va a todo lo ancho con sus pies debajo, y las publicaciones después, como collage (`Collage.tsx`), nunca como lista al lado: a Raúl no le sirve tener que pasar todas las noticias para ver los pies. El collage usa recortes de nuestro plano y siluetas, no fotos de los medios. Los cambios de la página no cambian el informe en PDF.
- El punto de un caso ambiental marca un río, un cerro, un cantón o una obra: nunca una vivienda. Los reportes de comunidades no llevan punto.
- Un conteo que no se puede sumar (rutas que pasan) lleva `cada_nivel` y se carga por distrito, municipio y departamento.
- El territorio se genera con `npm run territorio` y las escuelas con `scripts/capas/servicios.py`. No edite a mano los archivos que producen.
- Un porcentaje por municipio o departamento necesita su denominador (`agrega` y `peso` en `privado.indicadores`). Nunca promedie distritos sin peso.
- **Series de tiempo:** salen de `datos/series` con `npm run series`, que escribe `public/geo/series.json`; no edite ese archivo a mano. Se guardan conteos por distrito (cada uno era un municipio en 2007) y se suman: nunca promedie. El último censo se toma de la base. Una serie nueva lleva en `catalogo.json` su fuente, su nota y si es comparable. Las frases de `leerSeries` y `leerCategoria` describen, no explican causas. «Mejoró» o «Empeoró» sale solo si la serie tiene `mejor`; no lo ponga en migración, familia ni nada que se discuta. `src/lib/graficas.ts` dibuja lo mismo en la página y en el PDF.
- **Guía para el público:** se escribe en `docs/wiki` y `.github/workflows/wiki.yml` la copia a la pestaña Wiki cuando llega a `main`. Si cambia el nombre de un botón o una página, corrija la guía. No la edite a mano en la wiki. Rigen las mismas reglas: nada de noticias, casos ni datos de personas.
- Trabaje en una rama y proponga *pull request*. No integre a `main` sin el visto bueno de Raúl.

## Dónde mirar

Arquitectura, seguridad, decisiones, prácticas, despliegue y la guía para replicarlo están en `docs/`. Al publicar algo que se nota, agréguelo a `CHANGELOG.md`. Lo pendiente, en los *Issues*.
