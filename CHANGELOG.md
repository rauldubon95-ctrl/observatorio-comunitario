# Cambios

Lo que cambió para quien usa el sitio o el código. El detalle está en la historia de *commits*.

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
