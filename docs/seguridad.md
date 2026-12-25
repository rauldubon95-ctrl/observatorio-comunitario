# Seguridad y límites

**Regla principal: lo que no se guarda no se puede filtrar, robar ni exigir.**

## Qué se guarda de cada quien

| Persona | Se guarda | No se guarda |
| --- | --- | --- |
| Recolecta | Una cuenta anónima y la etiqueta que le puso su organización | Nombre, correo, teléfono, documento ni relación con sus reportes |
| Personal | Nombre, cargo, correo y bitácora de lo que hace | |
| Visita | Nada | |

## Amenazas y respuestas

| Amenaza | Respuesta | Dónde |
| --- | --- | --- |
| Saber quién reportó | El reporte no tiene autor ni hora. Dar de baja a un recolector borra su cuenta y sus sesiones | `reportes`, `dar_de_baja` |
| Deducirlo por el mapa | Zona y mes; mínimo de tres publicaciones por zona; trimestre en temas sensibles | `mapa_publico` |
| Datos personales en el texto | Se detectan DUI, NIT, teléfonos y correos en el teléfono y otra vez en la base. Los nombres los revisa una persona | `dato_personal` |
| Fotos que delatan | Se redibujan y se les quitan los datos ocultos. La base rechaza las que aún los traigan. Nunca se publican | `foto.ts`, `leer_foto` |
| Teléfono perdido o revisado | Todo cifrado con una clave personal, cierre automático, salida rápida y borrado a los 10 intentos | `boveda.ts` |
| Cuenta de personal robada | Segundo factor obligatorio, comprobado en la base; la sesión termina al cerrar la pestaña | `exigir_personal` |
| Abuso interno | Bitácora que no se puede editar; dos personas para temas sensibles | `bitacora`, `aprobar_reporte` |
| Leer datos de otra organización | Cada función comprueba la pertenencia | `permisos.test.ts` |
| Inyección SQL | Todo valor viaja como parámetro; no hay SQL armado con texto del usuario | |
| Código ajeno en la página | Política de contenido estricta; React escapa el texto; `dangerouslySetInnerHTML` está prohibido | `vite.config.ts` |
| Envíos masivos | Límite por cuenta: 30 reportes por hora, 10 códigos por hora, 100 invitaciones por día | `limitar` |
| Adivinar invitaciones | Códigos de 100 bits, un solo uso, vencen, y solo se guarda su huella | `crear_invitacion` |
| Dependencias con fallas | `npm audit`, CodeQL y Dependabot; versiones fijas | `.github` |
| Perder la base | Respaldo cifrado que se prueba restaurando | `respaldo.mjs` |

## Lo que este sistema NO garantiza

Hay que decirlo antes de invitar a alguien.

1. **No es anonimato total.** Supabase registra la dirección IP de cada sesión y de cada solicitud. Quien obtenga esos registros podría relacionar una conexión con una hora.
2. **El mismo día hay una pista.** Los contadores que frenan abusos dicen cuántos envíos hizo una cuenta, no cuáles. Se borran al día siguiente. En un grupo muy pequeño eso puede bastar.
3. **La organización sabe a quién invitó.** Esa lista no debe escribirse en ningún lado.
4. **Una clave corta se puede romper** si alguien copia el teléfono y tiene tiempo. Por eso se piden varias palabras.
5. **«Salir ya» no borra el historial** del navegador.
6. **Quien controla la cuenta de Supabase puede leer la base** con SQL, aunque la aplicación no se lo muestre. Esa cuenta debe tener segundo factor y pocas personas.
7. **La plataforma puede invitar a un administrador nuevo** en cualquier organización. Queda en la bitácora que esa organización ve.
8. **Un resumen mal escrito delata** más que cualquier falla técnica. La revisión humana es parte de la seguridad.
9. **Un ataque de saturación** puede dejar el sitio lento o agotar el plan gratuito.

## Si ocurre un incidente

1. Suspender la organización o el proyecto afectado.
2. Cambiar las claves de Supabase y cerrar sesiones.
3. Guardar la bitácora y anotar qué pasó, cuándo se supo y qué datos toca.
4. Avisar a las organizaciones, para que protejan primero a las personas.
5. Consultar de inmediato a la persona abogada: la ley salvadoreña fija 72 horas para notificar una vulneración de datos personales.
