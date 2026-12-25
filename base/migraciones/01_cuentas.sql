-- Cuentas, sesiones y segundo factor.
-- La criptografía es de pgcrypto; aquí solo se decide cuándo usarla.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema cuentas;
create schema privado;
comment on schema privado is 'Tablas internas. Nadie las lee directamente: ni visitas ni el servidor web.';

create table cuentas.usuarios (
  id uuid primary key default gen_random_uuid(),
  -- Vacío en quien recolecta: esa persona no tiene correo, contraseña ni nombre.
  correo text unique check (correo = lower(correo) and correo ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(correo) <= 160),
  clave text,                                  -- bcrypt de una huella que ya trae la pimienta del servidor
  factor bytea,                                -- secreto del segundo factor, cifrado con una llave que no está en la base
  factor_activo boolean not null default false,
  factor_paso bigint not null default 0,       -- último código usado: ninguno sirve dos veces
  creado date not null default current_date,
  check (correo is not null or (clave is null and factor is null))
);

-- No guarda dirección IP, equipo ni última actividad de quien recolecta.
create table cuentas.sesiones (
  huella bytea primary key,                    -- la ficha solo la conoce el navegador
  usuario uuid not null references cuentas.usuarios (id) on delete cascade,
  con_factor boolean not null default false,
  vence timestamptz not null,
  tope timestamptz not null
);
create index on cuentas.sesiones (usuario);

-- Códigos de un solo uso para crear o cambiar una contraseña. Los emite quien administra la base.
create table cuentas.accesos (
  huella bytea primary key,
  usuario uuid not null unique references cuentas.usuarios (id) on delete cascade,
  quita_factor boolean not null default false,
  vence timestamptz not null
);

create function cuentas.yo() returns uuid language sql stable set search_path = '' as
$$ select nullif(current_setting('observatorio.usuario', true), '')::uuid $$;

create function cuentas.con_factor() returns boolean language sql stable set search_path = '' as
$$ select coalesce(current_setting('observatorio.factor', true), '') = 'si' $$;

create function cuentas.es_anonimo() returns boolean language sql stable set search_path = '' as
$$ select exists (select 1 from cuentas.usuarios where id = cuentas.yo() and correo is null) $$;

create function cuentas.huella_ficha(p_ficha text) returns bytea language sql immutable set search_path = '' as
$$ select sha256(convert_to(p_ficha, 'UTF8')) $$;

-- Decide quién llama. Siempre reescribe la identidad: nada que venga de afuera puede fijarla.
create function cuentas.reconocer(p_ficha text) returns void language plpgsql set search_path = '' as $$
declare s cuentas.sesiones;
begin
  perform set_config('observatorio.usuario', '', true), set_config('observatorio.factor', '', true);
  if coalesce(p_ficha, '') = '' then return; end if;
  select * into s from cuentas.sesiones where huella = cuentas.huella_ficha(p_ficha) and vence > now();
  if s.usuario is null then return; end if;
  perform set_config('observatorio.usuario', s.usuario::text, true), set_config('observatorio.factor', case when s.con_factor then 'si' else 'no' end, true);
  -- El personal conserva la sesión mientras trabaja, con un tope. A quien recolecta no se le anota el uso.
  update cuentas.sesiones set vence = least(now() + interval '1 hour', tope)
  where huella = s.huella and vence < tope and vence < now() + interval '50 minutes';
end $$;

create function cuentas.abrir_sesion(p_usuario uuid, p_factor boolean) returns text
language plpgsql set search_path = '' as $$
declare v_ficha text := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_'); v_anonimo boolean;
begin
  select correo is null into strict v_anonimo from cuentas.usuarios where id = p_usuario;
  insert into cuentas.sesiones (huella, usuario, con_factor, vence, tope) values (cuentas.huella_ficha(v_ficha), p_usuario, p_factor,
    case when v_anonimo then (current_date + 365)::timestamptz else now() + interval '1 hour' end,
    case when v_anonimo then (current_date + 365)::timestamptz else now() + interval '12 hours' end);
  perform set_config('observatorio.usuario', p_usuario::text, true), set_config('observatorio.factor', case when p_factor then 'si' else 'no' end, true);
  return v_ficha;
end $$;

-- Código temporal de seis cifras (RFC 6238).
create function cuentas.codigo_temporal(p_secreto bytea, p_paso bigint) returns text
language plpgsql immutable set search_path = '' as $$
declare h bytea := extensions.hmac(int8send(p_paso), p_secreto, 'sha1'); i int := get_byte(h, 19) & 15;
begin
  return lpad(((((get_byte(h, i) & 127) << 24) | (get_byte(h, i + 1) << 16) | (get_byte(h, i + 2) << 8) | get_byte(h, i + 3)) % 1000000)::text, 6, '0');
end $$;

-- Base32 (RFC 4648), el formato que entienden las aplicaciones de códigos. Siempre recibe 20 bytes.
create function cuentas.base32(p bytea) returns text language sql immutable set search_path = '' as $$
  select string_agg(substr('ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', substr(b.bits, i * 5 + 1, 5)::bit(5)::int + 1, 1), '' order by i)
  from (select string_agg(get_byte(p, n)::bit(8)::text, '' order by n) as bits from generate_series(0, octet_length(p) - 1) n) b,
    generate_series(0, octet_length(p) * 8 / 5 - 1) i
$$;
