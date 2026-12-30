# Decisiones y sus razones

| Decisión | Razón | Qué se pierde |
| --- | --- | --- |
| Los reportes no guardan autor | Ninguna persona ni autoridad puede obtener un dato que no existe | La organización no puede medir a cada recolector ni preguntarle directamente |
| Quien recolecta usa una cuenta anónima, sin contraseña en el servidor | No hay correo ni teléfono que pedir o filtrar | Si pierde el teléfono, necesita otra invitación |
| Neon y Cloudflare en lugar de un servicio todo en uno | Proyecto propio sin costo, sin pausa semanal, y control de qué se registra | El inicio de sesión queda a cargo de este proyecto |
| Permisos en PostgreSQL y no en el servidor | Un error en el servidor no abre la base, y se puede cambiar de proveedor sin reescribirlos | Hay que saber SQL para tocarlos |
| Sin *cookies*: la ficha va en cada petición | Otro sitio no puede hacer que el navegador actúe por la persona | La ficha vive en la pestaña; la protege la política de contenido |
| Registros de Cloudflare apagados | Guardarían la dirección IP de cada visita | Diagnosticar una falla es más difícil |
| Una base real en las pruebas, no una imitación | Los permisos se comprueban igual que en producción | Hace falta Docker para correrlas |
| Funciones en lugar de tablas expuestas | Una sola puerta que revisar; no depende de no olvidar una política | Cada consulta nueva exige una función |
| Mapa propio en SVG | No avisa a terceros qué zona se mira, y los límites funcionan sin señal y pesan menos de 40 KB | Las calles, el relieve y los nombres hay que prepararlos y actualizarlos a mano |
| Noticias en su propia tabla, con marca y enlace | No se confunden con lo que verificó una organización | El mapa une dos listas |
| Colorear tasas y no totales | Un mapa de totales solo muestra dónde vive más gente | Los totales se ven en la ficha de cada caso, no en el mapa |
| Cálculos en una vista, no guardados | Un dato corregido no deja cifras viejas en otra parte | Se calculan en cada consulta |
| Fotos dentro de la base, nunca públicas | No existe una dirección que se pueda compartir | Poco espacio: tope de 250 MB en total |
| La sesión del personal termina al cerrar la pestaña | Reduce el daño de una computadora compartida | Hay que entrar más seguido |
| Versión libre AGPL-3.0 | Quien ofrezca en línea una versión modificada debe compartirla | Algunas empresas no la usarán |
| Historia: lo que dice cada fuente, sin elegir una cifra | Las fuentes no coinciden y la mayoría de los hechos no se ha comprobado uno por uno | Un hecho puede mostrar un rango amplio |
| Fichas hechas en el navegador | Nadie registra qué territorio consulta una persona y no cuesta servidor | El programa pesa unos 20 KB más |
| Satélite guardado en el sitio | Un servicio de mapas sabría qué lugar mira cada visita, y cobra o corta el servicio | El satélite abierto llega a 10 metros por punto: una casa no se distingue. Pesa y hay que rehacerlo para actualizarlo. Para ver casas se ofrece un enlace a otro sitio, que se abre solo si la persona lo toca |
| Al acercarse se ve el territorio, no el color | De cerca, un color liso no dice nada nuevo; las calles y los nombres sí ayudan a ubicarse | Abrir un distrito en el teléfono descarga cerca de 0.8 MB la primera vez |
| Calles de cerca como trazos, no como imágenes | Se ven nítidas a cualquier acercamiento, con su nombre, y caben en el plan gratuito | El teléfono las dibuja, y hay que rehacerlas para actualizarlas |
| Entre las calles no se marcan los casos ubicados solo por distrito | Un punto en el centro del distrito parecería señalar una casa | Para verlos hay que alejar el mapa |
| Nombres de lugares de OpenStreetMap, sin viviendas sueltas | Tienen licencia libre y cubren todo el país | Faltan cantones y caseríos, y algunos están escritos con errores |
| Un plano de calles propio en lugar de los cuadros de openstreetmap.org | Se ve lo mismo sin que otra empresa sepa qué lugar mira cada persona | Se actualiza a mano, y las casas son las que la comunidad ha dibujado: faltan muchas |
| Noticias con el punto del cantón o la colonia, y rombo si solo se sabe el distrito | Dejan de amontonarse en el centro del distrito y se ve qué tan preciso es cada dato | Hay que buscar cada lugar; los que no están en OpenStreetMap quedan en el distrito |
| Casos ambientales con punto; reportes de comunidades, no | Los primeros ya son públicos y marcan un río o una obra. Un reporte puede señalar a quien lo hizo | Hay dos reglas que explicar |
| Lo que el Viceministerio de Transporte no publica queda «sin dato» | Repartir la flota de un departamento entre sus distritos sería inventarla | El cuadro por distrito tiene huecos |
| Métricas propias, solo totales por día | Permite saber si el sitio sirve sin vigilar a nadie ni depender de otra empresa | No se sabe cuántas personas distintas son |
| Una versión en texto para las IA | Leen y citan los datos con su fuente en lugar de una pantalla vacía | Hay dos formas de la misma página que mantener iguales |
| Quien invita no escribe el correo de la persona | Es un dato menos que pedir y que se pueda escribir mal; cada quien elige con cuál entrar | Si la persona olvida con qué correo se registró, el sitio no se lo puede decir |
| Compartir con enlaces a WhatsApp y Facebook, sin sus programas | La gente ya comparte ahí. Un enlace no rastrea a nadie mientras no se toque | Al tocarlo, rigen las reglas de esas empresas |
| Invitación con QR; tarjeta en papel solo para quien administra o revisa | Escanear en persona es más fácil y más seguro que mandar un enlace. Un papel podría mostrar quién recolecta | Quien recolecta tiene que escanear en el momento o recibir el enlace |
| Internet en casa y uso de internet, por separado | Son dos preguntas distintas del censo y dan respuestas distintas: el teléfono conecta a quien no tiene servicio en casa | Hay que explicar la diferencia cada vez que se muestran |
| Lo que cambia de una instalación a otra vive en `sitio.json`, y una prueba lo cuida | Quien haga una copia edita un archivo y no tiene que buscar en todo el programa | Los nombres de los niveles y los textos legales siguen en las páginas |
| Un mapa pequeño en cada noticia, con las mismas piezas del grande | Se ve dónde es sin salir de la lectura, y no hay dos mapas que mantener | De cerca se muestra un círculo y no un punto: nadie midió el lugar exacto |
| Las series de tiempo van en un archivo del sitio y no en la base; solo el último censo se toma de la base | Lo ya publicado no cambia, son casi 40 mil valores y así no despiertan la base en cada visita. Si se corrige un dato de 2024, cambia también en la serie | Corregir un dato de años anteriores pide editar un CSV y volver a publicar |
| El valor de 2007 de los municipios de hoy se calcula sumando conteos | Promediar porcentajes de distritos daría el mismo peso a uno de 600 personas que a uno de 200 mil | Hubo que reunir los conteos, no solo los porcentajes |
| Se dice qué no se puede comparar y en qué distritos dudar | Urbano y rural, discapacidad y asistencia escolar cambiaron de regla. En 14 distritos la población cambió mucho y los registros de nacimientos y defunciones no la siguen | Faltan temas que la gente va a buscar |
| «Mejoró» y «Empeoró» solo donde casi nadie lo discute: agua, luz, saneamiento, basura, leña, internet, piso, estudios, refrigeradora y computadora | Ayuda a leer el cuadro de un golpe. Migración, tamaño del hogar, jefatura femenina o alquiler no tienen un lado mejor | Es un criterio editorial, y está escrito dato por dato en el catálogo |
| De las personas que se fueron a otro país se muestran los dos números, sin calcular el cambio | En 2007 se contó a quien se fue en cualquier año y en 2024 solo a quien se fue en los últimos diez: la resta diría que emigra menos gente, y no es eso | Queda una fila sin cambio, con su nota |
| Las frases de las series salen de reglas fijas y no explican causas | Con dos censos se ve qué cambió, no por qué. Explicarlo le toca a quien investiga | La lectura es descriptiva |
| Los estudios se resumen con palabras propias y se muestran aunque se contradigan | El resumen original tiene dueño, y elegir solo los que coinciden sería opinar | Alguien tiene que leerlos y escribir el resumen |
