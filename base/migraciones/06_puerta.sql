-- La única puerta entre el servidor web y la base.
-- El servidor entra con el rol «puerta», que solo puede ejecutar las funciones de este esquema.
-- Aunque alguien robara esa credencial, no podría hacer más que cualquier visita con un navegador.

create schema puerta;
comment on schema puerta is 'Lo único que alcanza el servidor web. Aquí se reconoce a quien llama.';

create function puerta.publicas() returns text[] language sql immutable set search_path = '' as
$$ select '{categorias,mapa_publico,gestiones_publicas,enviar_solicitud}'::text[] $$;

-- Ejecuta una función de «api» con los datos recibidos. Nombres y tipos salen del catálogo, nunca del texto recibido.
create function puerta.llamar(p_ficha text, p_funcion text, p_datos text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  d jsonb := coalesce(nullif(p_datos, ''), '{}')::jsonb;
  f record; a record; v_argumentos text[] := '{}'; v_conocidos text[] := '{}'; v_llamada text; r jsonb;
begin
  perform cuentas.reconocer(p_ficha);
  select p.oid, p.proname, p.proretset, p.prorettype, p.pronargs, p.pronargdefaults into f
  from pg_catalog.pg_proc p where p.pronamespace = 'api'::regnamespace and p.proname = p_funcion;
  if f.oid is null then perform privado.fallar('Esa acción no existe.', 'no_existe', 'PT404'); end if;
  if cuentas.yo() is null and not p_funcion = any (puerta.publicas()) then perform privado.exigir_sesion(); end if;
  if jsonb_typeof(d) <> 'object' then perform privado.fallar('Los datos no son válidos.'); end if;

  for a in
    select p.proargnames[n] as nombre, p.proargtypes[n - 1]::regtype as tipo, n > f.pronargs - f.pronargdefaults as opcional
    from pg_catalog.pg_proc p, generate_series(1, f.pronargs) n where p.oid = f.oid order by n
  loop
    v_conocidos := v_conocidos || a.nombre;
    if not d ? a.nombre then
      if not a.opcional then perform privado.fallar('Faltan datos.'); end if;
      continue;
    end if;
    v_argumentos := v_argumentos || format(case
      when a.tipo = 'jsonb'::regtype then '%1$I => $1 -> %1$L'
      when a.tipo = 'text[]'::regtype then '%1$I => array(select jsonb_array_elements_text($1 -> %1$L))'
      else '%1$I => ($1 ->> %1$L)::%2$s' end, a.nombre, a.tipo);
  end loop;
  if exists (select 1 from jsonb_object_keys(d) k where not k = any (v_conocidos)) then perform privado.fallar('Hay datos que no corresponden.'); end if;

  v_llamada := format('api.%I(%s)', f.proname, array_to_string(v_argumentos, ', '));
  if f.prorettype = 'void'::regtype then
    execute 'select ' || v_llamada using d;
    return 'null';
  elsif f.proretset then
    execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]'') from %s t', v_llamada) into r using d;
  else
    execute format('select to_jsonb(%s)', v_llamada) into r using d;
  end if;
  return coalesce(r, 'null'::jsonb)::text;
end $$;

------------------------------------------------------------------ cuentas de personal
-- Un intento fallido se responde sin lanzar error, para que el contador de intentos sí quede guardado.

create function puerta.negar(p_motivo text, p_pista text default 'dato_invalido') returns text language sql immutable set search_path = '' as
$$ select jsonb_build_object('ok', false, 'motivo', p_motivo, 'pista', p_pista)::text $$;

create function puerta.aceptar(p_ficha text, p_mas jsonb default '{}') returns text language sql immutable set search_path = '' as
$$ select (jsonb_build_object('ok', true, 'ficha', p_ficha) || p_mas)::text $$;

-- Cuenta el intento y dice si todavía se permite.
create function puerta.intento(p_sujeto text, p_accion text, p_maximo int, p_ventana interval) returns boolean
language plpgsql set search_path = '' as $$
declare v int;
begin
  insert into privado.uso as u (sujeto, accion, ventana, veces)
  values (md5(p_sujeto)::uuid, p_accion, date_bin(p_ventana, now(), timestamptz '2000-01-01'), 1)
  on conflict (sujeto, accion, ventana) do update set veces = u.veces + 1 returning veces into v;
  return v <= p_maximo;
end $$;

-- Crear una cuenta exige una invitación de personal vigente o un código de acceso.
create function puerta.crear_cuenta(p_correo text, p_clave text, p_codigo text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_correo text := lower(trim(p_correo)); v_huella bytea := privado.huella(coalesce(p_codigo, '')); a cuentas.accesos; v uuid;
begin
  if not puerta.intento('', 'crear_cuenta', 200, interval '1 hour') then return puerta.negar('Hay demasiadas cuentas nuevas. Espere una hora.', 'limite'); end if;
  if coalesce(p_clave, '') !~ '^[0-9a-f]{64}$' or coalesce(v_correo, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_correo) > 160 then
    return puerta.negar('Revise el correo y la contraseña.');
  end if;
  select x.* into a from cuentas.accesos x join cuentas.usuarios u on u.id = x.usuario and u.correo = v_correo
  where x.huella = v_huella and x.vence > now() for update of x;
  if a.usuario is not null then
    update cuentas.usuarios set clave = extensions.crypt(p_clave, extensions.gen_salt('bf', 10)),
      factor = case when a.quita_factor then null else factor end, factor_activo = factor_activo and not a.quita_factor where id = a.usuario;
    delete from cuentas.accesos where huella = a.huella;
    delete from cuentas.sesiones where usuario = a.usuario;
    return puerta.aceptar(cuentas.abrir_sesion(a.usuario, false));
  end if;
  if not exists (select 1 from privado.invitaciones i join privado.organizaciones o on o.id = i.organizacion and o.activa
    where i.huella = v_huella and i.rol <> 'recolector' and not i.usada and not i.revocada and i.vence > now()) then
    return puerta.negar(case when exists (select 1 from privado.invitaciones i where i.huella = v_huella and i.rol = 'recolector' and not i.usada)
      then 'Este código es para recolectar. Úselo en la pantalla de recolección.'
      else 'El código no es válido, ya se usó o venció. Pida uno nuevo.' end, 'codigo');
  end if;
  insert into cuentas.usuarios (correo, clave) values (v_correo, extensions.crypt(p_clave, extensions.gen_salt('bf', 10)))
  on conflict (correo) do nothing returning id into v;
  if v is null then return puerta.negar('No se pudo crear la cuenta. Si ya tiene una, elija «Ya tengo cuenta».'); end if;
  return puerta.aceptar(cuentas.abrir_sesion(v, false));
end $$;

create function puerta.entrar(p_correo text, p_clave text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_correo text := lower(trim(coalesce(p_correo, ''))); u cuentas.usuarios; v_igual boolean;
begin
  if not puerta.intento(v_correo, 'entrar', 10, interval '15 minutes') or not puerta.intento('', 'entrar', 600, interval '15 minutes') then
    return puerta.negar('Demasiados intentos. Espere quince minutos.', 'limite');
  end if;
  select * into u from cuentas.usuarios where correo = v_correo and clave is not null;
  -- Si la cuenta no existe se hace el mismo trabajo, para que el tiempo de respuesta no lo delate.
  v_igual := extensions.crypt(coalesce(p_clave, ''), coalesce(u.clave, extensions.gen_salt('bf', 10))) = u.clave;
  if v_igual is not true then return puerta.negar('El correo o la contraseña no son correctos.', 'credencial'); end if;
  delete from privado.uso where sujeto = md5(v_correo)::uuid and accion = 'entrar';
  return puerta.aceptar(cuentas.abrir_sesion(u.id, false));
end $$;

-- Devuelve el secreto solo mientras el segundo factor no esté confirmado.
create function puerta.iniciar_factor(p_ficha text, p_llave text) returns text
language plpgsql security definer set search_path = '' as $$
declare v uuid; v_secreto bytea := extensions.gen_random_bytes(20);
begin
  perform cuentas.reconocer(p_ficha);
  v := privado.exigir_sesion();
  if cuentas.es_anonimo() or length(coalesce(p_llave, '')) < 32 then perform privado.fallar('No tiene permiso para esta acción.', 'sin_permiso', 'PT403'); end if;
  if (select factor_activo from cuentas.usuarios where id = v) then return jsonb_build_object('activo', true)::text; end if;
  update cuentas.usuarios set factor = extensions.pgp_sym_encrypt_bytea(v_secreto, p_llave, 'cipher-algo=aes256'), factor_paso = 0 where id = v;
  return jsonb_build_object('activo', false, 'secreto', cuentas.base32(v_secreto), 'correo', (select correo from cuentas.usuarios where id = v))::text;
end $$;

create function puerta.confirmar_factor(p_ficha text, p_llave text, p_codigo text) returns text
language plpgsql security definer set search_path = '' as $$
declare u cuentas.usuarios; v_secreto bytea; v_ahora bigint := floor(extract(epoch from clock_timestamp()) / 30); v_paso bigint;
begin
  perform cuentas.reconocer(p_ficha);
  perform privado.exigir_sesion();
  if not puerta.intento(cuentas.yo()::text, 'factor', 10, interval '15 minutes') then return puerta.negar('Demasiados intentos. Espere quince minutos.', 'limite'); end if;
  select * into u from cuentas.usuarios where id = cuentas.yo() for update;
  if u.factor is null then return puerta.negar('Primero active el segundo factor.'); end if;
  v_secreto := extensions.pgp_sym_decrypt_bytea(u.factor, p_llave);
  -- Se acepta el código anterior y el siguiente, por si el reloj del teléfono está corrido.
  select n into v_paso from generate_series(v_ahora - 1, v_ahora + 1) n
  where n > u.factor_paso and cuentas.codigo_temporal(v_secreto, n) = p_codigo order by n limit 1;
  if v_paso is null then return puerta.negar('El código no es correcto o ya se usó. Espere el siguiente y escríbalo.', 'credencial'); end if;
  update cuentas.usuarios set factor_activo = true, factor_paso = v_paso where id = u.id;
  -- La sesión sube de nivel: se cambia la ficha para que la anterior no sirva.
  delete from cuentas.sesiones where huella = cuentas.huella_ficha(p_ficha);
  return puerta.aceptar(cuentas.abrir_sesion(u.id, true));
end $$;

------------------------------------------------------------------ quien recolecta

-- La cuenta anónima nace solo si la invitación sirve. No se pide ni se guarda ningún dato de la persona.
create function puerta.unirse(p_codigo text) returns text
language plpgsql security definer set search_path = '' as $$
declare v uuid; v_ficha text; r jsonb;
begin
  if not puerta.intento('', 'unirse', 600, interval '1 hour') then return puerta.negar('Se están uniendo muchas personas. Espere unos minutos.', 'limite'); end if;
  insert into cuentas.usuarios default values returning id into v;
  v_ficha := cuentas.abrir_sesion(v, false);
  r := api.canjear_invitacion(p_codigo);
  if not (r ->> 'ok')::boolean then
    delete from cuentas.usuarios where id = v;
    delete from privado.uso where sujeto = v;
    return puerta.negar(r ->> 'motivo', 'codigo');
  end if;
  return puerta.aceptar(v_ficha, r - 'ok');
end $$;

create function puerta.salir(p_ficha text) returns text language sql security definer set search_path = '' as
$$ delete from cuentas.sesiones where huella = cuentas.huella_ficha(coalesce(p_ficha, '')); select 'null'::text $$;

-- Limpieza diaria, programada en el servidor web.
create function puerta.latido() returns text language sql security definer set search_path = '' as
$$ select privado.mantenimiento(); select 'null'::text $$;

------------------------------------------------------------------ permisos

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'puerta') then create role puerta nologin; end if;
  execute format('revoke all on database %I from public', current_database());
  execute format('grant connect on database %I to puerta', current_database());
end $$;
alter role puerta set statement_timeout = '15s';

revoke all on schema public from public;
revoke all on all functions in schema privado, cuentas, api, puerta from public;
revoke all on all tables in schema privado, cuentas from public;

grant usage on schema puerta to puerta;
grant execute on function
  puerta.llamar(text, text, text), puerta.crear_cuenta(text, text, text), puerta.entrar(text, text),
  puerta.iniciar_factor(text, text), puerta.confirmar_factor(text, text, text), puerta.unirse(text), puerta.salir(text), puerta.latido()
to puerta;

-- PostgreSQL permite a todos ejecutar cada función nueva. Aquí se apaga para que abrir algo sea siempre una decisión escrita.
alter default privileges revoke execute on functions from public;
