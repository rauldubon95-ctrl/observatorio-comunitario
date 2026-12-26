-- Casos tomados de la prensa. Van aparte de los reportes: su fuente es pública y ninguna organización los verificó en el lugar.
create table privado.casos_prensa (
  codigo text primary key default ('PRE-' || privado.codigo_aleatorio(8)) check (codigo ~ '^PRE-[0-9A-Z]{8}$'),
  categoria text not null references privado.categorias (codigo),
  territorio text not null references privado.territorios (codigo),
  lugar text not null default '' check (length(lugar) <= 160),
  hogares text not null default 'no_se' check (hogares in ('1_a_10', '11_a_50', '51_a_200', 'mas_200', 'no_se')),
  resumen text not null check (length(resumen) between 20 and 600),
  gestion text not null default 'sin_gestion' check (gestion in ('sin_gestion', 'enviada', 'respondida', 'en_solucion', 'resuelta', 'negada')),
  medio text not null check (length(medio) between 2 and 80),
  titulo text not null check (length(titulo) between 5 and 250),
  enlace text not null check (enlace ~ '^https://[^\s"<>]+$' and length(enlace) <= 500),
  publicado date not null check (publicado >= date '2000-01-01'),
  consultado date not null,
  -- Se carga oculto: publicarlo es una decisión aparte.
  visible boolean not null default false,
  check (consultado >= publicado)
);
-- Una misma nota puede tratar varios lugares.
create unique index on privado.casos_prensa (enlace, territorio, categoria, lugar);
create index on privado.casos_prensa (categoria);
create index on privado.casos_prensa (territorio);
alter table privado.casos_prensa enable row level security;

create function privado.revisar_caso_prensa() returns trigger language plpgsql set search_path = '' as $$
declare c privado.categorias; v_nivel smallint;
begin
  select * into c from privado.categorias where codigo = new.categoria;
  select nivel into v_nivel from privado.territorios where codigo = new.territorio;
  if v_nivel < 1 or v_nivel > c.detalle_maximo then perform privado.fallar('Este tema se publica como máximo a nivel de municipio.'); end if;
  if c.sensible and new.lugar <> '' then perform privado.fallar('En los temas sensibles no se escribe el lugar.'); end if;
  perform privado.exigir_sin_datos_personales(new.resumen || ' ' || new.lugar);
  return new;
end $$;
create trigger revisar_caso_prensa before insert or update on privado.casos_prensa for each row execute function privado.revisar_caso_prensa();

create function api.casos_prensa()
returns table (codigo text, categoria text, territorio text, nivel smallint, lugar text, publicado date, hogares text, resumen text, gestion text,
  medio text, titulo text, enlace text, consultado date)
language sql stable security definer set search_path = '' as $$
  select p.codigo, p.categoria, p.territorio, t.nivel, p.lugar, p.publicado, p.hogares, p.resumen, p.gestion, p.medio, p.titulo, p.enlace, p.consultado
  from privado.casos_prensa p join privado.territorios t on t.codigo = p.territorio
  where p.visible order by p.publicado desc, p.codigo limit 5000
$$;

-- Solo la plataforma carga, corrige, publica u oculta casos de prensa.
create function api.prensa() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_superadministrador();
  return coalesce((select jsonb_agg(to_jsonb(p) order by p.visible, p.publicado desc, p.codigo) from privado.casos_prensa p), '[]');
end $$;

create function api.guardar_prensa(p jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare v_codigo text := nullif(p ->> 'codigo', '');
begin
  perform privado.exigir_superadministrador();
  if length(coalesce(trim(p ->> 'resumen'), '')) not between 20 and 600 then perform privado.fallar('El resumen debe tener entre 20 y 600 letras, con palabras propias.'); end if;
  if coalesce(trim(p ->> 'enlace'), '') !~ '^https://[^\s"<>]+$' then perform privado.fallar('Pegue el enlace completo de la nota. Debe empezar con https://'); end if;
  if length(coalesce(trim(p ->> 'medio'), '')) < 2 or length(coalesce(trim(p ->> 'titulo'), '')) < 5 or p ->> 'publicado' is null then
    perform privado.fallar('Complete el medio, el título y la fecha de la nota.');
  end if;
  if (p ->> 'publicado')::date > current_date then perform privado.fallar('La fecha de la nota no puede ser futura.'); end if;
  if not exists (select 1 from privado.territorios where codigo = p ->> 'territorio' and nivel >= 1) then perform privado.fallar('Elija el lugar.'); end if;
  if exists (select 1 from privado.casos_prensa where enlace = trim(p ->> 'enlace') and territorio = p ->> 'territorio' and categoria = p ->> 'categoria'
      and lugar = trim(coalesce(p ->> 'lugar', '')) and codigo is distinct from v_codigo) then
    perform privado.fallar('Esa noticia ya está registrada con ese tema y ese lugar.');
  end if;
  if v_codigo is null then
    insert into privado.casos_prensa (categoria, territorio, lugar, hogares, resumen, gestion, medio, titulo, enlace, publicado, consultado, visible)
    values (p ->> 'categoria', p ->> 'territorio', trim(coalesce(p ->> 'lugar', '')), coalesce(p ->> 'hogares', 'no_se'), trim(p ->> 'resumen'), coalesce(p ->> 'gestion', 'sin_gestion'),
      trim(p ->> 'medio'), trim(p ->> 'titulo'), trim(p ->> 'enlace'), (p ->> 'publicado')::date, current_date, coalesce((p ->> 'visible')::boolean, false))
    returning codigo into v_codigo;
  else
    update privado.casos_prensa set categoria = p ->> 'categoria', territorio = p ->> 'territorio', lugar = trim(coalesce(p ->> 'lugar', '')), hogares = coalesce(p ->> 'hogares', 'no_se'),
      resumen = trim(p ->> 'resumen'), gestion = coalesce(p ->> 'gestion', 'sin_gestion'), medio = trim(p ->> 'medio'), titulo = trim(p ->> 'titulo'), enlace = trim(p ->> 'enlace'),
      publicado = (p ->> 'publicado')::date, visible = coalesce((p ->> 'visible')::boolean, false),
      -- Publicar u ocultar no es volver a leer la nota.
      consultado = case when (resumen, enlace) is distinct from (trim(p ->> 'resumen'), trim(p ->> 'enlace')) then current_date else greatest(consultado, (p ->> 'publicado')::date) end
    where codigo = v_codigo;
    if not found then perform privado.fallar('No existe ese caso.'); end if;
  end if;
  perform privado.registrar(null, 'guardar_prensa', v_codigo);
  return v_codigo;
end $$;

create or replace function puerta.publicas() returns text[] language sql immutable set search_path = '' as
$$ select '{categorias,mapa_publico,gestiones_publicas,enviar_solicitud,casos_prensa}'::text[] $$;

-- Las solicitudes de corrección y el retiro valen también para los casos de prensa.
create or replace function api.enviar_solicitud(p_tipo text, p_mensaje text, p_publicacion text default null, p_contacto text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_vence date := privado.dias_habiles_despues(current_date, 20); v_codigo text := upper(trim(p_publicacion));
begin
  perform privado.limitar('00000000-0000-0000-0000-000000000000', 'solicitud', 40, interval '1 day');
  if coalesce(p_tipo, '') not in ('retiro', 'correccion', 'acceso', 'otra') or length(coalesce(trim(p_mensaje), '')) not between 10 and 1500
     or length(coalesce(p_contacto, '')) > 160 then
    perform privado.fallar('Elija un tipo y explique su solicitud en al menos 10 letras.');
  end if;
  if p_publicacion is not null and not exists (select 1 from privado.publicaciones where codigo = v_codigo)
     and not exists (select 1 from privado.casos_prensa where codigo = v_codigo) then
    perform privado.fallar('No existe una publicación con ese código.');
  end if;
  insert into privado.solicitudes (tipo, mensaje, publicacion, contacto, vence)
  values (p_tipo, trim(p_mensaje), v_codigo, nullif(trim(p_contacto), ''), v_vence);
  return jsonb_build_object('vence', v_vence);
end $$;

create or replace function api.retirar_publicacion(p_codigo text, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_organizacion uuid; v_prensa boolean := exists (select 1 from privado.casos_prensa where codigo = p_codigo);
begin
  select r.organizacion into v_organizacion from privado.publicaciones p join privado.reportes r on r.id = p.reporte where p.codigo = p_codigo;
  if v_prensa or exists (select 1 from privado.superadministradores where usuario = cuentas.yo()) then perform privado.exigir_superadministrador();
  else perform privado.exigir_personal(v_organizacion, '{administrador}'); end if;
  if length(coalesce(trim(p_motivo), '')) < 5 then perform privado.fallar('Explique el motivo del retiro.'); end if;
  if v_prensa then
    update privado.casos_prensa set visible = false where codigo = p_codigo;
  else
    if v_organizacion is null then perform privado.fallar('No existe esa publicación.'); end if;
    update privado.publicaciones set visible = false where codigo = p_codigo;
    update privado.reportes set estado = 'retirado', cerrado = current_date where id = (select reporte from privado.publicaciones where codigo = p_codigo);
  end if;
  perform privado.registrar(v_organizacion, 'retirar_publicacion', p_codigo, jsonb_build_object('motivo', left(trim(p_motivo), 300)));
end $$;

revoke all on privado.casos_prensa from public;
revoke all on function privado.revisar_caso_prensa(), api.casos_prensa(), api.prensa(), api.guardar_prensa(jsonb) from public;
