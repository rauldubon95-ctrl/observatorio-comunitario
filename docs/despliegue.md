# Publicarlo en internet, sin costo

Necesita cuentas gratuitas en Supabase y Cloudflare, ambas con segundo factor.

## 1. Base de datos

1. En [Supabase](https://supabase.com/dashboard) cree un proyecto **nuevo y separado**. El plan gratuito permite dos proyectos activos por persona: si ya tiene dos, pause uno.
2. Guarde la contraseña de la base en un gestor de contraseñas.
3. En su computadora:

   ```bash
   npx supabase login
   npx supabase link --project-ref CODIGO_DEL_PROYECTO
   npx supabase db push
   ```

4. En **Project Settings → Data API**, deje **solo `api`** en *Exposed schemas* y quite `public` y `graphql_public`.
5. En **Authentication → Sign In / Providers**:
   - Active *Allow anonymous sign-ins*.
   - En *Email*, apague *Confirm email* (la invitación es la verificación) y ponga contraseña mínima de 12.
6. En **Authentication → Multi-Factor**, active *TOTP*.
7. En **Authentication → Rate Limits**, deje las cuentas anónimas en 30 por hora. Súbalo solo el día de una capacitación con mucha gente en la misma red.

## 2. Aplicación

1. En [Cloudflare](https://dash.cloudflare.com) → **Workers & Pages → Create → Pages**, conecte este repositorio.
2. Orden de compilación: `npm run build`. Carpeta: `dist`.
3. Variables:

   | Nombre | Valor |
   | --- | --- |
   | `VITE_SUPABASE_URL` | La dirección del proyecto |
   | `VITE_SUPABASE_CLAVE_PUBLICA` | La clave *publishable* (`sb_publishable_...`) |
   | `VITE_RESPONSABLE` | Quién responde por los datos, domicilio y correo |

   La compilación se detiene sola si alguien pone por error una clave secreta.

## 3. Su cuenta de plataforma

1. Abra `/organizaciones` en el sitio publicado y cree su cuenta. Si dice que ya existe y usted no la creó, **no siga**: revise en Supabase quién la hizo.
2. En el **SQL Editor** de Supabase:

   ```sql
   select privado.nombrar_superadministrador('su@correo.org');
   ```

3. Recargue la página y configure el segundo factor. Guarde la clave de recuperación fuera del teléfono.

## 4. Mantenerlo vivo y respaldado

- **Pausa por inactividad.** Supabase pausa los proyectos gratuitos con poca actividad en 7 días. En GitHub, **Settings → Secrets and variables → Actions → Variables**, agregue `SUPABASE_URL` y `SUPABASE_CLAVE_PUBLICA`; la tarea `latido` hará una consulta diaria. GitHub apaga las tareas programadas de un repositorio público tras 60 días sin cambios: si le avisa, reactívela.
- **Respaldo semanal.** El plan gratuito no lo hace por usted:

  ```bash
  URL_BASE='postgresql://...' CLAVE_RESPALDO='una frase muy larga' node scripts/respaldo.mjs crear
  ```

  La dirección está en **Connect → Session pooler**. Si la conexión pide certificado, descárguelo en *Database Settings* y agregue `CERTIFICADO=ruta.crt`. Guarde el archivo y la frase en lugares distintos.

### Problemas comunes

- **Alguien del personal olvidó su contraseña.** Este sistema no envía correos. En Supabase, **Authentication → Users**, borre esa cuenta y envíe una invitación nueva. En la bitácora sus acciones anteriores aparecerán como «Cuenta eliminada».
- **Perdió el teléfono del segundo factor.** Si guardó la clave de recuperación, la escribe en otra aplicación de códigos. Si no, proceda como en el caso anterior.
- **Quien recolecta olvidó su clave.** Déle de baja y entréguele otra invitación. Lo ya enviado no se pierde.

## 5. Proteger este repositorio

En **Settings → Rules → Rulesets**, cree una regla para `main`: exigir *pull request* y que pasen `calidad`, `base-y-recorrido` y `secretos`. En **Settings → Advanced Security**, active *Private vulnerability reporting*, *Secret scanning* y *Push protection*.

## Antes de recibir datos reales

- [ ] Una persona abogada revisó el aviso de privacidad, el alojamiento fuera del país y los temas sensibles.
- [ ] `VITE_RESPONSABLE` está completo.
- [ ] Hay al menos dos personas que revisan en cada organización que use temas sensibles.
- [ ] Alguien distinto de quien programó revisó la seguridad.
- [ ] Se hizo un respaldo y se restauró en un proyecto de prueba.
- [ ] De tres a cinco personas que recolectan entendieron el formulario sin ayuda.
- [ ] Se les explicó, en persona, la lista de [lo que no se garantiza](seguridad.md#lo-que-este-sistema-no-garantiza).
