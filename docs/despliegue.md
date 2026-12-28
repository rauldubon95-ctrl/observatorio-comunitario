# Publicarlo en internet, sin costo

Necesita cuentas gratuitas en [Neon](https://console.neon.tech) y [Cloudflare](https://dash.cloudflare.com), ambas con segundo factor. Los comandos de esta guía se escriben en una terminal Bash; en Windows sirve Git Bash.

## 1. Base de datos

1. En Neon cree un proyecto **nuevo y separado**, con PostgreSQL 17 y una base llamada `observatorio`.
2. En **Connect** copie la dirección del rol dueño y, en su computadora:

   ```bash
   URL_BASE='postgresql://...' node scripts/migrar.mjs
   ```

3. Dé acceso al servidor. En el **SQL Editor**, con una clave cualquiera que se cambia enseguida:

   ```sql
   alter role puerta password 'Temporal-larga-y-distinta-8372';
   ```

4. En **Roles → puerta → Reset password**, para que Neon genere la definitiva. Luego, en el SQL Editor:

   ```sql
   alter role puerta login;
   ```

**No cree el rol `puerta` desde la consola de Neon:** los roles creados ahí pueden leer toda la base. Lo crea la migración, sin ese permiso.

Después cargue las capas públicas (censo, transporte, producción y agua) con la misma dirección:

```bash
URL_BASE='postgresql://...' npm run capas
```

## 2. Servidor y página

1. En Cloudflare → **Workers & Pages → Create**, conecte este repositorio. Nombre: `observatorio-comunitario`.
2. Orden de compilación: `npm run build`. Orden de publicación: `npx wrangler deploy`. La primera publicación falla hasta que existan los tres secretos del paso siguiente: agréguelos y repítala.
3. En **Settings → Variables and Secrets** agregue tres, de tipo **Secret**:

   | Nombre | Valor |
   | --- | --- |
   | `URL_BASE` | En Neon, **Connect** con el rol **puerta** |
   | `PIMIENTA` | `node -e "console.log(crypto.randomBytes(32).toString('hex'))"` |
   | `LLAVE` | La misma orden, otra vez: debe ser distinta |

   Guarde `PIMIENTA` y `LLAVE` en un gestor de contraseñas. **Si se pierden, todo el personal deberá crear otra vez su contraseña y su segundo factor.**
4. Quien responde por los datos sale de `sitio.json` y se ve en el aviso de privacidad. Si usted instala una copia, [cámbielo antes de publicar](replicar.md#2-ponga-sus-datos-en-sitiojson) y revise el texto del aviso, en `src/paginas/Textos.tsx`.
5. Deje apagados los registros (*Workers Logs*): guardarían la dirección IP de cada visita.

## 3. Su cuenta de plataforma

En el **SQL Editor** de Neon:

```sql
select privado.nombrar_superadministrador('su@correo.org');
```

Devuelve un código que dura un día y sirve una vez. En el sitio, abra **Organizaciones → Tengo un código** y cree su contraseña. Después puede cambiarla en **Organizaciones → Mi cuenta**. Guarde la clave de recuperación del segundo factor fuera del teléfono.

## 4. Mantenerlo

- **Limpieza.** El servidor la hace solo, una vez al día.
- **Respaldo semanal.** El plan gratuito solo permite volver unas horas atrás:

  ```bash
  URL_BASE='postgresql://...' CLAVE_RESPALDO='una frase muy larga' node scripts/respaldo.mjs crear
  ```

  Use la dirección del rol dueño. Guarde el archivo, la frase y los secretos del servidor en lugares distintos.
  El respaldo incluye las noticias, la historia, los casos ambientales y las métricas, pero no las capas: se vuelven a cargar con `npm run capas`. Eso reemplaza las correcciones hechas desde **Datos del mapa**; páselas antes a los archivos de `datos/capas`.
- **Noticias y datos.** Se agregan y corrigen en el sitio, en **Organizaciones → Noticias** y **Datos del mapa**, con la cuenta de plataforma.
- **Consumo.** Neon da 100 horas de cómputo al mes por proyecto. Si se acaban, la base se detiene hasta el mes siguiente: revíselo en **Monitoring**.
- **Cambios en la base.** Agregue un archivo nuevo en `base/migraciones` y repita `migrar.mjs`. Nunca edite uno ya aplicado; el programa se niega.

### Problemas comunes

- **Alguien del personal olvidó su contraseña.** Este sistema no envía correos. En el SQL Editor: `select privado.codigo_de_acceso('persona@correo.org');` y entréguele el código en persona.
- **Perdió el teléfono del segundo factor.** Compruebe primero quién es. Luego: `select privado.codigo_de_acceso('persona@correo.org', true);`
- **Quien recolecta olvidó su clave.** Déle de baja y entréguele otra invitación. Lo ya enviado no se pierde.

## 5. Proteger el repositorio

Que el código sea público no lo pone en riesgo: cualquiera puede leerlo, pero solo cambia quien usted autorice. Lo que hay que cuidar es su cuenta y estas opciones, que se activan una vez en GitHub:

- [ ] **Segundo factor** en su cuenta de GitHub, y también en las de Cloudflare y Neon. Quien entre a una de las tres controla el sitio.
- [ ] **Settings → Rules → Rulesets → New branch ruleset**, para `main`: active *Require a pull request before merging*, *Require status checks to pass* (`calidad`, `base-y-recorrido` y `secretos`) y *Block force pushes*. Deje *Required approvals* en 0 si trabaja una sola persona: GitHub no permite aprobar una propuesta propia.
- [ ] **Settings → Advanced Security**: *Private vulnerability reporting*, *Secret scanning* y *Push protection*.
- [ ] **Settings → Collaborators**: solo quienes hacen falta.
- [ ] En Cloudflare, publique desde una sola rama y deje apagadas las vistas previas de las demás. Si esa rama no es `main`, active en ella al menos *Block force pushes* y *Restrict deletions*: quien la cambie cambia el sitio.

## Antes de recibir datos reales

- [ ] Una persona abogada revisó el aviso de privacidad, el alojamiento fuera del país y los temas sensibles.
- [ ] El aviso de privacidad dice quién responde y por qué medio oficial se le escribe.
- [ ] Se cambiaron la contraseña del rol `puerta`, `PIMIENTA` y `LLAVE` usadas durante el montaje.
- [ ] Hay al menos dos personas que revisan en cada organización que use temas sensibles.
- [ ] Alguien distinto de quien programó revisó la seguridad, sobre todo el inicio de sesión.
- [ ] Se hizo un respaldo y se restauró en un proyecto de prueba.
- [ ] De tres a cinco personas que recolectan entendieron el formulario sin ayuda.
- [ ] Se les explicó, en persona, la lista de [lo que no se garantiza](seguridad.md#lo-que-este-sistema-no-garantiza).
