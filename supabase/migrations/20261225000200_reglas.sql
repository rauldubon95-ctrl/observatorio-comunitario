-- Reglas internas: identidad, permisos, límites y validaciones.

create function privado.fallar(mensaje text, codigo text default 'dato_invalido', estado text default 'PT400')
returns void language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = estado, message = mensaje, hint = codigo;
end $$;

create function privado.aviso_vigente() returns text language sql immutable set search_path = '' as $$ select '2026-12'::text $$;
create function privado.minimo_por_zona() returns int language sql immutable set search_path = '' as $$ select 3 $$;

create function privado.es_anonimo() returns boolean language sql stable set search_path = '' as
$$ select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) $$;

create function privado.tiene_segundo_factor() returns boolean language sql stable set search_path = '' as
$$ select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' $$;

create function privado.exigir_sesion() returns uuid language plpgsql stable set search_path = '' as $$
begin
  -- Se comprueba contra la tabla: una cuenta borrada deja de servir aunque su credencial no haya vencido.
  if auth.uid() is null or not exists (select 1 from auth.users u where u.id = auth.uid()) then
    perform privado.fallar('Necesita iniciar sesión.', 'sin_sesion', 'PT401');
  end if;
  return auth.uid();
end $$;

create function privado.exigir_personal(p_organizacion uuid, p_roles privado.rol[]) returns uuid
language plpgsql stable set search_path = '' as $$
declare v uuid := privado.exigir_sesion();
begin
  if privado.es_anonimo() or not exists (
    select 1 from privado.membresias m join privado.organizaciones o on o.id = m.organizacion
    where m.usuario = v and m.organizacion = p_organizacion and m.activa and o.activa and m.rol = any (p_roles)
  ) then
    perform privado.fallar('No tiene permiso para esta acción.', 'sin_permiso', 'PT403');
  end if;
  if not privado.tiene_segundo_factor() then
    perform privado.fallar('Confirme su segundo factor para continuar.', 'falta_segundo_factor', 'PT403');
  end if;
  return v;
end $$;

create function privado.exigir_superadministrador() returns uuid
language plpgsql stable set search_path = '' as $$
declare v uuid := privado.exigir_sesion();
begin
  if privado.es_anonimo() or not exists (select 1 from privado.superadministradores s where s.usuario = v) then
    perform privado.fallar('No tiene permiso para esta acción.', 'sin_permiso', 'PT403');
  end if;
  if not privado.tiene_segundo_factor() then
    perform privado.fallar('Confirme su segundo factor para continuar.', 'falta_segundo_factor', 'PT403');
  end if;
  return v;
end $$;

-- Límite de uso por ventana de tiempo.
create function privado.limitar(p_sujeto uuid, p_accion text, p_maximo int, p_ventana interval)
returns void language plpgsql set search_path = '' as $$
declare v_inicio timestamptz := date_bin(p_ventana, now(), timestamptz '2000-01-01'); v_veces int;
begin
  insert into privado.uso as u (sujeto, accion, ventana, veces) values (p_sujeto, p_accion, v_inicio, 1)
  on conflict (sujeto, accion, ventana) do update set veces = u.veces + 1
  returning veces into v_veces;
  if v_veces > p_maximo then
    perform privado.fallar('Hizo demasiados intentos. Espere un momento y vuelva a probar.', 'limite', 'PT429');
  end if;
end $$;

create function privado.registrar(p_organizacion uuid, p_accion text, p_objeto text default null, p_detalle jsonb default '{}')
returns void language sql set search_path = '' as $$
  insert into privado.bitacora (actor, organizacion, accion, objeto, detalle)
  values (auth.uid(), p_organizacion, p_accion, p_objeto, p_detalle)
$$;

create function privado.bitacora_intocable() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'La bitácora no se puede modificar ni borrar.';
end $$;
create trigger bitacora_sin_cambios before update or delete on privado.bitacora
  for each row execute function privado.bitacora_intocable();
create trigger bitacora_sin_vaciado before truncate on privado.bitacora
  for each statement execute function privado.bitacora_intocable();

-- Detecta los datos personales que tienen forma reconocible. Los nombres los revisa el moderador.
create function privado.dato_personal(p_texto text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_texto ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}' then 'un correo electrónico'
    when p_texto ~ '(?<!\d)\d{4}[- ]?\d{6}[- ]?\d{3}[- ]?\d(?!\d)' then 'un NIT'
    when p_texto ~ '(?<!\d)\d{8}[- ]?\d(?!\d)' then 'un número de DUI'
    when p_texto ~ '(?<!\d)(?!(?:19|20)\d\d[- ]?(?:19|20)\d\d(?!\d))[2-9]\d{3}[- .]?\d{4}(?!\d)' then 'un número de teléfono'
  end
$$;

create function privado.exigir_sin_datos_personales(p_texto text) returns void
language plpgsql set search_path = '' as $$
declare v text := privado.dato_personal(p_texto);
begin
  if v is not null then
    perform privado.fallar('El texto parece incluir ' || v || '. Quítelo antes de enviar.', 'dato_personal');
  end if;
end $$;

-- Acepta solo JPEG sin datos ocultos (EXIF, XMP, IPTC, comentarios).
create function privado.leer_foto(p_base64 text) returns bytea
language plpgsql set search_path = '' as $$
declare v bytea; i int := 2; marca int; largo int;
begin
  if p_base64 is null or p_base64 = '' then return null; end if;
  if length(p_base64) > 470000 then perform privado.fallar('La foto pesa demasiado.', 'foto'); end if;
  begin
    v := decode(p_base64, 'base64');
  exception when others then
    perform privado.fallar('La foto no se pudo leer.', 'foto');
  end;
  if octet_length(v) < 200 or octet_length(v) > 350000 or substring(v from 1 for 3) <> '\xffd8ff'::bytea then
    perform privado.fallar('La foto debe ser JPEG y pesar menos de 350 KB.', 'foto');
  end if;
  -- Recorre los segmentos hasta el inicio de la imagen.
  loop
    if i + 3 >= octet_length(v) or get_byte(v, i) <> 255 then
      perform privado.fallar('La foto está dañada.', 'foto');
    end if;
    marca := get_byte(v, i + 1);
    exit when marca = 218;
    -- APP1 a APP15 y comentarios pueden llevar ubicación, fecha o modelo del teléfono.
    if marca between 225 and 239 or marca = 254 then
      perform privado.fallar('La foto trae datos ocultos. Vuelva a tomarla desde la aplicación.', 'foto_con_datos');
    end if;
    largo := get_byte(v, i + 2) * 256 + get_byte(v, i + 3);
    if largo < 2 then perform privado.fallar('La foto está dañada.', 'foto'); end if;
    i := i + 2 + largo;
  end loop;
  return v;
end $$;

-- El plan gratuito da poco espacio. Al llegar al tope se siguen recibiendo reportes, pero sin foto.
create function privado.exigir_espacio_para_foto() returns void language plpgsql set search_path = '' as $$
begin
  if (select coalesce(sum(octet_length(foto)), 0) from privado.reportes where foto is not null) > 250000000 then
    perform privado.fallar('Ya no hay espacio para fotos. Quite la foto y envíe el reporte.', 'foto');
  end if;
end $$;

create function privado.ruta(p_codigo text) returns text[]
language sql stable set search_path = '' as $$
  with recursive r as (
    select codigo, padre, nivel from privado.territorios where codigo = p_codigo
    union all
    select t.codigo, t.padre, t.nivel from privado.territorios t join r on t.codigo = r.padre
  ) select array_agg(codigo order by nivel) from r
$$;

create function privado.validar_preguntas(p jsonb) returns void
language plpgsql set search_path = '' as $$
declare q jsonb; v_ids text[] := '{}';
begin
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 30 then
    perform privado.fallar('Un levantamiento admite hasta 30 preguntas.');
  end if;
  for q in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(q) <> 'object' or coalesce(q ->> 'id', '') !~ '^[a-z0-9_]{1,30}$' or q ->> 'id' = any (v_ids) then
      perform privado.fallar('Hay una pregunta con identificador repetido o inválido.');
    end if;
    v_ids := v_ids || (q ->> 'id');
    if length(coalesce(q ->> 'texto', '')) not between 3 and 200 then
      perform privado.fallar('Cada pregunta debe tener entre 3 y 200 letras.');
    end if;
    if q ->> 'texto' ~* '\m(dui|nit|nombre completo|su nombre|nombres y apellidos|tel[eé]fono|celular|whatsapp|correo|direcci[oó]n exacta|firma)\M' then
      perform privado.fallar('La pregunta «' || (q ->> 'texto') || '» pide un dato personal. Cámbiela.', 'dato_personal');
    end if;
    if coalesce(q ->> 'tipo', '') not in ('texto', 'numero', 'si_no', 'opcion', 'varias') then
      perform privado.fallar('Hay una pregunta con un tipo desconocido.');
    end if;
    if q ->> 'tipo' in ('opcion', 'varias') and (
      jsonb_typeof(q -> 'opciones') is distinct from 'array' or jsonb_array_length(q -> 'opciones') not between 2 and 20
      or exists (select 1 from jsonb_array_elements(q -> 'opciones') o where jsonb_typeof(o) <> 'string' or length(o #>> '{}') not between 1 and 80)
    ) then
      perform privado.fallar('Las preguntas de opciones necesitan entre 2 y 20 opciones.');
    end if;
  end loop;
end $$;

-- Devuelve solo las respuestas esperadas: lo que sobra se descarta.
create function privado.validar_respuestas(p_preguntas jsonb, p_respuestas jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare q jsonb; r jsonb; v jsonb := '{}'; v_id text;
begin
  if jsonb_typeof(coalesce(p_respuestas, '{}')) <> 'object' then perform privado.fallar('Las respuestas no son válidas.'); end if;
  for q in select * from jsonb_array_elements(p_preguntas) loop
    v_id := q ->> 'id'; r := p_respuestas -> v_id;
    if r is null or r = 'null'::jsonb or r = '""'::jsonb or r = '[]'::jsonb then
      if coalesce((q ->> 'obligatoria')::boolean, false) then
        perform privado.fallar('Falta responder: ' || (q ->> 'texto'), 'falta_respuesta');
      end if;
      continue;
    end if;
    if not (case q ->> 'tipo'
      when 'texto' then jsonb_typeof(r) = 'string' and length(r #>> '{}') <= 500
      when 'numero' then jsonb_typeof(r) = 'number' and abs((r #>> '{}')::numeric) <= 1000000000
      when 'si_no' then jsonb_typeof(r) = 'boolean'
      when 'opcion' then jsonb_typeof(r) = 'string' and (q -> 'opciones') @> jsonb_build_array(r)
      when 'varias' then jsonb_typeof(r) = 'array' and (q -> 'opciones') @> r
      else false end)
    then
      perform privado.fallar('Revise la respuesta a: ' || (q ->> 'texto'));
    end if;
    if q ->> 'tipo' = 'texto' then perform privado.exigir_sin_datos_personales(r #>> '{}'); end if;
    v := v || jsonb_build_object(v_id, r);
  end loop;
  return v;
end $$;

create function privado.codigo_aleatorio(p_letras int) returns text
language plpgsql volatile set search_path = '' as $$
declare a constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; b bytea := extensions.gen_random_bytes(p_letras); s text := '';
begin
  for i in 0..p_letras - 1 loop s := s || substr(a, (get_byte(b, i) % 32) + 1, 1); end loop;
  return s;
end $$;

create function privado.huella(p text) returns bytea
language sql immutable set search_path = '' as
$$ select sha256(convert_to(upper(regexp_replace(p, '[^0-9A-Za-z]', '', 'g')), 'UTF8')) $$;

create function privado.dias_habiles_despues(p_desde date, p_dias int) returns date
language sql immutable set search_path = '' as $$
  select max(d) from (
    select d::date as d from generate_series(p_desde + 1, p_desde + p_dias * 2 + 10, interval '1 day') d
    where extract(isodow from d) < 6 order by d limit p_dias
  ) x
$$;

-- Limpieza: menos datos guardados, menos daño posible.
create function privado.mantenimiento() returns void language plpgsql set search_path = '' as $$
begin
  update privado.mantenimientos set ultimo = now() where ultimo < now() - interval '1 hour';
  if not found then return; end if;
  delete from privado.uso where ventana < now() - interval '1 day';
  delete from privado.invitaciones where vence < now() - interval '30 days';
  delete from privado.reportes where estado in ('rechazado', 'retirado') and cerrado < current_date - 90;
  update privado.reportes set foto = null, latitud = null, longitud = null
    where estado = 'publicado' and cerrado < current_date - 90 and (foto is not null or latitud is not null);
  -- Cuentas anónimas que nunca llegaron a usar una invitación.
  delete from auth.users u where u.is_anonymous and u.created_at < now() - interval '1 day'
    and not exists (select 1 from privado.membresias m where m.usuario = u.id);
  -- Cuentas con correo que en una semana no usaron ninguna invitación.
  delete from auth.users u where not u.is_anonymous and u.created_at < now() - interval '7 days'
    and not exists (select 1 from privado.membresias m where m.usuario = u.id)
    and not exists (select 1 from privado.superadministradores s where s.usuario = u.id)
    and not exists (select 1 from privado.personal p where p.usuario = u.id);
end $$;

-- Impide guardar ubicación o foto en temas sensibles, sin importar por dónde entre el dato.
create function privado.proteger_sensibles() returns trigger language plpgsql set search_path = '' as $$
begin
  if (select sensible from privado.categorias where codigo = new.categoria) then
    new.latitud := null; new.longitud := null; new.foto := null;
  end if;
  return new;
end $$;
create trigger reportes_sensibles before insert or update on privado.reportes
  for each row execute function privado.proteger_sensibles();
