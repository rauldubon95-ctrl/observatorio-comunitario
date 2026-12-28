# Seguridad y límites

**Regla principal: lo que no se guarda no se puede filtrar, robar ni exigir.**

## Qué se guarda de cada quien

| Persona | Se guarda | No se guarda |
| --- | --- | --- |
| Recolecta | Una cuenta anónima y la etiqueta que le puso su organización | Nombre, correo, teléfono, documento ni relación con sus reportes |
| Personal | Nombre, cargo, correo y bitácora de lo que hace | |
| Visita | Solo suma uno a los totales del día: visitas, páginas, descargas y grupo de países | Dirección IP, dispositivo, país exacto, qué territorio miró ni nada que una dos visitas |

## Amenazas y respuestas

| Amenaza | Respuesta | Dónde |
| --- | --- | --- |
| Saber quién reportó | El reporte no tiene autor ni hora. Dar de baja a un recolector borra su cuenta y sus sesiones | `reportes`, `dar_de_baja` |
| Deducirlo por el mapa | Zona y mes; mínimo de tres publicaciones por zona; trimestre en temas sensibles | `mapa_publico` |
| Señalar a una comunidad con una noticia | Resumen propio y sin nombres; en temas sensibles, municipio como máximo, sin lugar y sin punto. En los demás, el punto es el centro del cantón o la colonia, a unos cien metros, y no se dibuja entre las calles. Solo la plataforma publica, y cualquiera puede pedir el retiro | `revisar_caso_prensa` |
| Alterar las cifras oficiales | Solo la plataforma, con motivo escrito; la bitácora guarda el valor anterior | `corregir_valor` |
| Datos personales en el texto | Se detectan DUI, NIT, teléfonos y correos en el teléfono y otra vez en la base. Los nombres los revisa una persona | `dato_personal` |
| Fotos que delatan | Se redibujan y se les quitan los datos ocultos. La base rechaza las que aún los traigan. Nunca se publican | `foto.ts`, `leer_foto` |
| Teléfono perdido o revisado | Todo cifrado con una clave personal, cierre automático, salida rápida y borrado a los 10 intentos | `boveda.ts` |
| Cuenta de personal robada | Segundo factor obligatorio, comprobado en la base; cada código sirve una vez; la sesión termina al cerrar la pestaña | `exigir_personal`, `confirmar_factor` |
| Adivinar contraseñas | Diez intentos por cuenta cada quince minutos y quince accesos por minuto desde una dirección. Una cuenta inexistente responde igual | `entrar`, `wrangler.jsonc` |
| Copia de la base robada | Contraseñas con bcrypt y un secreto que no está en la base; segundo factor cifrado con otro | `nucleo.ts` |
| Credencial del servidor robada | Su rol solo ejecuta diez funciones, no lee tablas ni puede fingir ser alguien | `06_puerta.sql` |
| Abuso interno | Bitácora que no se puede editar; dos personas para temas sensibles | `bitacora`, `aprobar_reporte` |
| Leer datos de otra organización | Cada función comprueba la pertenencia | `permisos.test.ts` |
| Inyección SQL | Todo valor viaja como parámetro. La puerta arma llamadas solo con nombres del catálogo | `puerta.llamar` |
| Código ajeno en la página | Política de contenido estricta; React escapa el texto; `dangerouslySetInnerHTML` está prohibido | `cabeceras.ts`, `eslint.config.js` |
| Envíos masivos | Límite por dirección (600 peticiones por minuto) y por cuenta: 30 reportes por hora, 10 códigos por hora, 100 invitaciones por día. El formulario público admite 40 solicitudes y 100 ofrecimientos de ayuda por día, por separado | `wrangler.jsonc`, `limitar` |
| Adivinar invitaciones | Códigos de 100 bits, un solo uso, vencen, y solo se guarda su huella | `crear_invitacion` |
| Sacar el correo del personal | Lo pone cada persona al crear su cuenta. Ninguna función del sitio lo devuelve, ni a la plataforma: solo a su dueño, al activar el segundo factor. Quien administra la base sí puede verlo | `permisos.test.ts` |
| Usar el código para averiguar algo | `revisar_codigo` responde solo para qué sirve. No dice la organización ni a quién se le dio | `revisar_codigo` |
| Perder una invitación o su tarjeta | Se anula desde el panel. El QR se dibuja en el navegador y lleva lo mismo que el enlace. La tarjeta impresa no dice de qué organización es, y la de quien recolecta no se imprime | `revocar_invitacion`, `src/componentes/Qr.tsx`, `src/paginas/panel/Equipo.tsx` |
| Llenar o falsear las métricas | Lista cerrada de lo que se cuenta, tope por dirección y por envío. Un número inflado no afecta nada más | `se_cuenta`, `visitas.ts` |
| Ataques disfrazados de IA | Las IA solo reciben páginas en texto con lo que ya es público. Tienen el mismo límite que cualquiera y nunca una sesión | `texto.ts` |
| Dejar la sesión abierta y que otra persona cambie la contraseña | Pide la actual y un código nuevo del teléfono; cierra las demás sesiones | `cambiar_clave` |
| Que otro sitio incruste o use los archivos de este | Las cabeceras lo niegan: ni marcos, ni archivos pedidos desde otra página | `cabeceras.ts` |
| Una clave que se escapa al repositorio | No hay ninguna en el código. gitleaks revisa toda la historia y una prueba busca claves en cada archivo | `pruebas.yml`, `repositorio.test.ts` |
| Un cambio malicioso o apurado | *Pull request*, controles automáticos y aprobación de quien dirige. Exige activar las reglas de la rama en GitHub | [Proteger el repositorio](despliegue.md#5-proteger-el-repositorio) |
| Dependencias con fallas | `npm audit`, CodeQL y Dependabot; versiones fijas | `.github` |
| Perder la base | Respaldo cifrado que se prueba restaurando | `respaldo.mjs` |

## Lo que este sistema NO garantiza

Hay que decirlo antes de invitar a alguien.

1. **No es anonimato total.** El sistema no guarda direcciones IP, pero Cloudflare las ve al transmitir y puede registrarlas. Quien obtenga esos registros podría relacionar una conexión con una hora.
2. **El mismo día hay una pista.** Los contadores que frenan abusos dicen cuántos envíos hizo una cuenta, no cuáles. Se borran al día siguiente. En un grupo muy pequeño eso puede bastar.
3. **La organización sabe a quién invitó.** Esa lista no debe escribirse en ningún lado.
4. **Una clave corta se puede romper** si alguien copia el teléfono y tiene tiempo. Por eso se piden varias palabras.
5. **«Salir ya» no borra el historial** del navegador.
6. **Quien controla la cuenta de Neon puede leer la base** con SQL, y quien controla la de Cloudflare puede cambiar el servidor. Ambas deben tener segundo factor y pocas personas.
7. **La plataforma puede invitar a un administrador nuevo** en cualquier organización. Queda en la bitácora que esa organización ve.
8. **Un resumen mal escrito delata** más que cualquier falla técnica. La revisión humana es parte de la seguridad.
9. **Un ataque de saturación** puede dejar el sitio lento o agotar los planes gratuitos.
10. **Alguien puede bloquear una cuenta de personal** por quince minutos si conoce el correo y falla diez veces a propósito.
11. **Las métricas son aproximadas.** No distinguen personas, una IA puede no identificarse y alguien puede inflarlas a propósito.
12. **El inicio de sesión es propio.** La criptografía es de bibliotecas conocidas, pero el flujo lo escribió este proyecto y aún no lo revisa nadie de afuera.

## Si ocurre un incidente

1. Suspender la organización o el proyecto afectado.
2. Cambiar la contraseña del rol `puerta` en Neon, actualizar `URL_BASE` en Cloudflare y cerrar sesiones: `delete from cuentas.sesiones;`. Eso también saca a quienes recolectan, que necesitarán otra invitación.
3. Guardar la bitácora y anotar qué pasó, cuándo se supo y qué datos toca.
4. Avisar a las organizaciones, para que protejan primero a las personas.
5. Consultar de inmediato a la persona abogada: la ley salvadoreña fija 72 horas para notificar una vulneración de datos personales.
