-- Hechos históricos: masacres del conflicto armado y de los años anteriores, con lo que dice cada fuente.
-- Los hechos viven solo en la base. Ninguna cifra se promedia ni se elige: si las fuentes difieren, se muestran todas.
create table privado.fuentes_historicas (
  codigo text primary key check (codigo ~ '^[a-z0-9_]{2,40}$'),
  nombre text not null check (length(nombre) between 5 and 200),
  enlace text not null check (enlace ~ '^https://[^\s"<>]+$'),
  -- 3: investigación internacional. 2: informe oficial del país o investigación académica. 1: recopilación de organizaciones y prensa.
  respaldo smallint not null check (respaldo between 1 and 3)
);
create table privado.hechos (
  codigo text primary key check (codigo ~ '^[a-z0-9][a-z0-9-]{2,79}$'),
  nombre text not null check (length(nombre) between 3 and 120),
  desde date not null check (desde between date '1970-01-01' and date '1992-01-16'),
  hasta date not null,
  territorio text references privado.territorios (codigo),
  lugar text not null default '' check (length(lugar) <= 160),
  -- Solo cuando el cantón o el caserío se encontró por su nombre. No es el punto exacto del hecho.
  lon numeric check (lon between -90.2 and -87.6),
  lat numeric check (lat between 13.1 and 14.5),
  resumen text not null default '' check (length(resumen) <= 600),
  atribucion text not null default '' check (length(atribucion) <= 300),
  nota text not null default '' check (length(nota) <= 400),
  visible boolean not null default false,
  check (hasta >= desde and hasta - desde <= 60),
  check ((lon is null) = (lat is null))
);
create index on privado.hechos (territorio);
create table privado.hechos_fuentes (
  hecho text not null references privado.hechos (codigo) on update cascade on delete cascade,
  fuente text not null references privado.fuentes_historicas (codigo),
  minimo int check (minimo > 0),
  maximo int check (maximo > 0),
  detalle text not null default '' check (length(detalle) <= 300),
  primary key (hecho, fuente),
  check (maximo >= minimo)
);
create index on privado.hechos_fuentes (fuente);
alter table privado.fuentes_historicas enable row level security;
alter table privado.hechos enable row level security;
alter table privado.hechos_fuentes enable row level security;

insert into privado.fuentes_historicas (codigo, nombre, enlace, respaldo) values
  ('comision_verdad', 'Comisión de la Verdad para El Salvador, «De la locura a la esperanza» (Naciones Unidas, 1993)', 'https://www.derechoshumanos.net/lesahumanidad/informes/elsalvador/informe-de-la-locura-a-la-esperanza.htm', 3),
  ('comision_cronologia', 'Comisión de la Verdad, cronología de la violencia (1993)', 'https://www.dhnet.org.br/verdade/mundo/elsalvador/nunca_mas_el_salvador_cv_2.pdf', 3),
  ('corte_idh', 'Corte Interamericana de Derechos Humanos, sentencia sobre El Mozote y lugares aledaños (2012)', 'https://corteidh.or.cr/docs/casos/articulos/seriec_252_esp.pdf', 3),
  ('procuraduria', 'Procuraduría para la Defensa de los Derechos Humanos, informe especial sobre masacres (2005)', 'https://www.marxists.org/espanol/tematica/elsalvador/organizaciones/gobierno/pddh/informe_especial_sobre_masacres_durante_el_conflicto.pdf', 2),
  ('washington', 'Universidad de Washington, Centro de Derechos Humanos, investigación sobre Santa Cruz (2015)', 'https://jsis.washington.edu/humanrights/?p=1428', 2),
  ('focos', 'Focos TV, «Masacres no contadas»', 'https://focostv.com/testimonios-ocultos/masacres-no-contadas.html', 1),
  ('rostros_y_voces', 'Base de datos «Rostros y voces del conflicto», elsalvador.com', 'https://rostrosyvocesdelconflicto.elsalvador.com/base-de-datos', 1);

create function privado.un_hecho(h privado.hechos) returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(h) || jsonb_build_object(
    'precision', case when h.lon is not null then 'lugar' when h.territorio is null then 'sin_ubicar' else (select case t.nivel when 3 then 'distrito' when 2 then 'municipio' else 'departamento' end from privado.territorios t where t.codigo = h.territorio) end,
    'fuentes', coalesce((select jsonb_agg(jsonb_build_object('fuente', x.fuente, 'minimo', x.minimo, 'maximo', x.maximo, 'detalle', x.detalle) order by f.respaldo desc, x.fuente)
      from privado.hechos_fuentes x join privado.fuentes_historicas f on f.codigo = x.fuente where x.hecho = h.codigo), '[]'))
$$;

create function api.historia() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'fuentes', (select jsonb_agg(to_jsonb(f) order by f.respaldo desc, f.codigo) from privado.fuentes_historicas f),
    'hechos', coalesce((select jsonb_agg(privado.un_hecho(h) - 'visible' order by h.desde, h.codigo) from privado.hechos h where h.visible), '[]'))
$$;

create function api.hechos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_superadministrador();
  return jsonb_build_object('fuentes', (select jsonb_agg(to_jsonb(f) order by f.respaldo desc, f.codigo) from privado.fuentes_historicas f),
    'hechos', coalesce((select jsonb_agg(privado.un_hecho(h) order by h.visible, h.desde, h.codigo) from privado.hechos h), '[]'));
end $$;

create function api.guardar_hecho(p jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare v_codigo text := nullif(p ->> 'codigo', ''); v_nombre text := trim(coalesce(p ->> 'nombre', '')); v_desde date; v_hasta date; f jsonb;
begin
  perform privado.exigir_superadministrador();
  if length(v_nombre) not between 3 and 120 then perform privado.fallar('Escriba con qué nombre se conoce el hecho.'); end if;
  v_desde := nullif(p ->> 'desde', '')::date; v_hasta := coalesce(nullif(p ->> 'hasta', '')::date, v_desde);
  if v_desde is null or v_desde not between date '1970-01-01' and date '1992-01-16' then perform privado.fallar('La fecha debe estar entre 1970 y la firma de la paz, en enero de 1992.'); end if;
  if v_hasta < v_desde or v_hasta - v_desde > 60 then perform privado.fallar('Revise la fecha final.'); end if;
  if nullif(p ->> 'territorio', '') is not null and not exists (select 1 from privado.territorios where codigo = p ->> 'territorio' and nivel >= 1) then perform privado.fallar('Elija el lugar.'); end if;
  if jsonb_typeof(p -> 'fuentes') is distinct from 'array' or jsonb_array_length(p -> 'fuentes') = 0 then perform privado.fallar('Agregue al menos una fuente.'); end if;
  perform privado.exigir_sin_datos_personales(concat_ws(' ', v_nombre, p ->> 'lugar', p ->> 'resumen', p ->> 'atribucion', p ->> 'nota'));
  if v_codigo is null then
    v_codigo := 'hecho-' || lower(privado.codigo_aleatorio(8));
    insert into privado.hechos (codigo, nombre, desde, hasta) values (v_codigo, v_nombre, v_desde, v_hasta);
  end if;
  update privado.hechos h set nombre = v_nombre, desde = v_desde, hasta = v_hasta, lugar = trim(coalesce(p ->> 'lugar', '')), resumen = trim(coalesce(p ->> 'resumen', '')),
    atribucion = trim(coalesce(p ->> 'atribucion', '')), nota = trim(coalesce(p ->> 'nota', '')), visible = coalesce((p ->> 'visible')::boolean, false),
    -- Al cambiar de territorio, el punto anterior ya no vale.
    lon = case when h.territorio is not distinct from nullif(p ->> 'territorio', '') then h.lon end, lat = case when h.territorio is not distinct from nullif(p ->> 'territorio', '') then h.lat end,
    territorio = nullif(p ->> 'territorio', '')
  where codigo = v_codigo;
  if not found then perform privado.fallar('No existe ese hecho.'); end if;
  delete from privado.hechos_fuentes where hecho = v_codigo;
  for f in select * from jsonb_array_elements(p -> 'fuentes') loop
    if not exists (select 1 from privado.fuentes_historicas where codigo = f ->> 'fuente') then perform privado.fallar('Elija la fuente.'); end if;
    if (f ->> 'maximo')::int < (f ->> 'minimo')::int then perform privado.fallar('La cifra mayor no puede ser menor que la otra.'); end if;
    insert into privado.hechos_fuentes (hecho, fuente, minimo, maximo, detalle) values (v_codigo, f ->> 'fuente', nullif(f ->> 'minimo', '')::int, nullif(f ->> 'maximo', '')::int, trim(coalesce(f ->> 'detalle', '')));
  end loop;
  perform privado.registrar(null, 'guardar_hecho', v_codigo);
  return v_codigo;
end $$;

-- Agregar un informe nuevo a la lista de fuentes.
create function api.guardar_fuente_historica(p_nombre text, p_enlace text, p_respaldo int) returns text language plpgsql security definer set search_path = '' as $$
declare v_codigo text := 'fuente_' || lower(privado.codigo_aleatorio(8));
begin
  perform privado.exigir_superadministrador();
  if length(trim(coalesce(p_nombre, ''))) not between 5 and 200 then perform privado.fallar('Escriba quién publica el informe, su título y el año.'); end if;
  if coalesce(trim(p_enlace), '') !~ '^https://[^\s"<>]+$' then perform privado.fallar('Pegue el enlace completo del informe. Debe empezar con https://'); end if;
  if coalesce(p_respaldo, 0) not between 1 and 3 then perform privado.fallar('Elija qué tipo de fuente es.'); end if;
  insert into privado.fuentes_historicas (codigo, nombre, enlace, respaldo) values (v_codigo, trim(p_nombre), trim(p_enlace), p_respaldo);
  perform privado.registrar(null, 'guardar_fuente_historica', v_codigo);
  return v_codigo;
end $$;

create or replace function puerta.publicas() returns text[] language sql immutable set search_path = '' as
$$ select '{categorias,mapa_publico,gestiones_publicas,enviar_solicitud,casos_prensa,indicadores,valores_indicador,contexto,presion_agua,datos_mapa,historia}'::text[] $$;

revoke all on privado.fuentes_historicas, privado.hechos, privado.hechos_fuentes from public;
revoke all on function privado.un_hecho(privado.hechos), api.historia(), api.hechos(), api.guardar_hecho(jsonb), api.guardar_fuente_historica(text, text, int) from public;
