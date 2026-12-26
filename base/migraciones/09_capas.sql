-- Capas de datos públicos por territorio. Todo se une por el código del territorio: al cambiar un valor cambian el mapa, el contexto y los cálculos.
create table privado.fuentes (
  codigo text primary key check (codigo ~ '^[a-z0-9_]{2,40}$'),
  nombre text not null,
  institucion text not null,
  enlace text not null check (enlace ~ '^https://[^\s"<>]+$'),
  consultado date not null,
  nota text not null default ''
);
create table privado.indicadores (
  codigo text primary key check (codigo ~ '^[a-z0-9_]{2,40}$'),
  tema text not null,
  nombre text not null,
  unidad text not null,
  descripcion text not null,
  nivel smallint not null check (nivel in (1, 2, 3)),
  decimales smallint not null default 0 check (decimales between 0 and 3),
  fuente text not null references privado.fuentes (codigo),
  orden smallint not null,
  -- Los totales no se colorean en el mapa: solo mostrarían dónde vive más gente.
  en_mapa boolean not null default true,
  -- Los calculados salen de otros valores: no se guardan ni se corrigen a mano.
  calculado boolean not null default false
);
create index on privado.indicadores (fuente);
create table privado.valores (
  indicador text not null references privado.indicadores (codigo) on delete cascade,
  territorio text not null references privado.territorios (codigo),
  periodo smallint not null check (periodo between 1900 and 2100),
  valor numeric not null,
  primary key (indicador, territorio, periodo)
);
create index on privado.valores (territorio);
alter table privado.fuentes enable row level security;
alter table privado.indicadores enable row level security;
alter table privado.valores enable row level security;

create function privado.revisar_valor() returns trigger language plpgsql set search_path = '' as $$
declare i privado.indicadores;
begin
  select * into i from privado.indicadores where codigo = new.indicador;
  if (select nivel from privado.territorios where codigo = new.territorio) is distinct from i.nivel then
    perform privado.fallar('El valor no corresponde al nivel de territorio del indicador.');
  end if;
  if i.calculado then perform privado.fallar('Ese dato se calcula solo a partir de otros.'); end if;
  if new.valor < 0 or (i.unidad like '\%%' and new.valor > 100) then perform privado.fallar('El valor está fuera de lo posible para ese dato.'); end if;
  return new;
end $$;
create trigger revisar_valor before insert or update on privado.valores for each row execute function privado.revisar_valor();

insert into privado.fuentes (codigo, nombre, institucion, enlace, consultado, nota) values
  ('censo_2024', 'VII Censo de Población y VI de Vivienda 2024', 'Banco Central de Reserva, Oficina Nacional de Estadística y Censos',
    'https://www.arcgis.com/home/item.html?id=3de40b467ec643d4a8e8ecfb3abd053e', '2026-12-25',
    'Tabulados por distrito republicados en ArcGIS Online. Los distritos suman 5,922,921 personas y el total nacional anunciado es 6,029,976.'),
  ('vmt_2026', 'Recorridos de transporte colectivo', 'Viceministerio de Transporte', 'https://services9.arcgis.com/4ZwMO9wShTnUDuWy/arcgis/rest/services/Transporte_Colectivo_SV/FeatureServer', '2026-12-25',
    'Capa actualizada en septiembre de 2026. Se cuentan las rutas que recorren al menos 300 metros dentro del distrito. No mide frecuencia ni horarios. Apaneca y Salcoatitán quedan sin dato: a la capa le falta una ruta que sí aparecía en 2022.'),
  ('mop_2026', 'Red vial nacional', 'Ministerio de Obras Públicas y FOVIAL', 'https://www.arcgis.com/home/item.html?id=9f8a0a11910e4e8fa9b7205f28653d39', '2026-12-25',
    'Solo la red nacional: no incluye calles municipales ni caminos vecinales.'),
  ('agro_2025', 'V Censo Agropecuario y I de Pesca 2025', 'Banco Central de Reserva', 'https://agropecuario.bcr.gob.sv', '2026-12-25', 'Resultados por departamento.');

insert into privado.indicadores (codigo, tema, nombre, unidad, descripcion, nivel, decimales, fuente, orden, en_mapa, calculado) values
  ('poblacion', 'Población', 'Población', 'personas', 'Personas que viven en el distrito.', 3, 0, 'censo_2024', 10, false, false),
  ('area_km2', 'Población', 'Superficie', 'km²', 'Superficie del distrito.', 3, 1, 'censo_2024', 11, false, false),
  ('densidad', 'Población', 'Densidad de población', 'habitantes por km²', 'Se calcula con la población y la superficie. Donde es alta hay más presión sobre el agua y el suelo.', 3, 0, 'censo_2024', 12, true, true),
  ('agua_chorro', 'Agua y saneamiento', 'Viviendas con chorro de agua', '% de viviendas', 'Viviendas con chorro dentro de la casa o en el patio. No mide cuántos días llega el agua.', 3, 1, 'censo_2024', 20, true, false),
  ('sin_sanitario', 'Agua y saneamiento', 'Viviendas sin servicio sanitario', '% de viviendas', 'Viviendas que no tienen inodoro ni letrina.', 3, 1, 'censo_2024', 21, true, false),
  ('recoleccion_basura', 'Agua y saneamiento', 'Viviendas con recolección de basura', '% de viviendas', 'Viviendas con recolección municipal de basura.', 3, 1, 'censo_2024', 22, true, false),
  ('electricidad', 'Vivienda', 'Viviendas con electricidad', '% de viviendas', 'Viviendas conectadas al servicio público de electricidad.', 3, 1, 'censo_2024', 30, true, false),
  ('piso_tierra', 'Vivienda', 'Viviendas con piso de tierra', '% de viviendas', 'Viviendas con piso de tierra.', 3, 1, 'censo_2024', 31, true, false),
  ('analfabetismo', 'Educación', 'Analfabetismo', '% de personas de 15 años o más', 'Personas de 15 años o más que no saben leer ni escribir.', 3, 1, 'censo_2024', 40, true, false),
  ('rutas_bus', 'Transporte', 'Rutas de bus que pasan', 'rutas', 'Rutas de transporte colectivo que recorren el distrito.', 3, 0, 'vmt_2026', 50, true, false),
  ('via_pavimentada', 'Transporte', 'Red vial nacional pavimentada', '% de la red', 'Parte de la red vial nacional que está pavimentada.', 3, 1, 'mop_2026', 51, true, false),
  ('productores_maiz', 'Producción', 'Productores de maíz', 'productores', 'Productores de maíz, personas y empresas.', 1, 0, 'agro_2025', 60, false, false),
  ('maiz_por_mil', 'Producción', 'Presencia de productores de maíz', 'productores por cada mil habitantes', 'Se calcula con los productores de maíz y la población del censo.', 1, 1, 'agro_2025', 61, true, true);

-- El valor más reciente de cada indicador, junto con los que se calculan a partir de otros.
create view privado.valores_vigentes with (security_invoker = true) as
  with u as (select distinct on (indicador, territorio) indicador, territorio, periodo, valor from privado.valores order by indicador, territorio, periodo desc),
  gente as (select t.padre as municipio, d.padre as departamento, u.territorio, u.valor from u join privado.territorios t on t.codigo = u.territorio join privado.territorios d on d.codigo = t.padre where u.indicador = 'poblacion')
  select indicador, territorio, periodo, valor from u
  union all
  select 'densidad', p.territorio, p.periodo, p.valor / a.valor from u p join u a on a.territorio = p.territorio and a.indicador = 'area_km2' and a.valor > 0 where p.indicador = 'poblacion'
  union all
  select 'maiz_por_mil', m.territorio, m.periodo, 1000 * m.valor / g.total from u m join (select departamento, sum(valor) as total from gente group by 1) g on g.departamento = m.territorio and g.total > 0 where m.indicador = 'productores_maiz';

create function api.indicadores() returns table (codigo text, tema text, nombre text, unidad text, descripcion text, nivel smallint, decimales smallint, en_mapa boolean, calculado boolean,
  periodo smallint, fuente text, institucion text, enlace text, nota text)
language sql stable security definer set search_path = '' as $$
  select i.codigo, i.tema, i.nombre, i.unidad, i.descripcion, i.nivel, i.decimales, i.en_mapa, i.calculado, v.periodo, f.nombre, f.institucion, f.enlace, f.nota
  from privado.indicadores i join privado.fuentes f on f.codigo = i.fuente
  join (select indicador, max(periodo) as periodo from privado.valores_vigentes group by 1) v on v.indicador = i.codigo
  order by i.orden
$$;

create function api.valores_indicador(p_indicador text) returns table (territorio text, valor numeric)
language sql stable security definer set search_path = '' as $$
  select v.territorio, round(v.valor, i.decimales) from privado.valores_vigentes v join privado.indicadores i on i.codigo = v.indicador
  where v.indicador = p_indicador order by 1
$$;

-- Lo que dicen las capas de un distrito, junto al valor de la mitad de los distritos del país, para poder comparar.
create function api.contexto(p_territorio text) returns table (indicador text, valor numeric, mediana numeric)
language sql stable security definer set search_path = '' as $$
  select i.codigo, round(v.valor, i.decimales), round(m.mediana::numeric, i.decimales)
  from privado.valores_vigentes v join privado.indicadores i on i.codigo = v.indicador
  join (select x.indicador, percentile_cont(0.5) within group (order by x.valor) as mediana from privado.valores_vigentes x group by 1) m on m.indicador = v.indicador
  where v.territorio = p_territorio and i.nivel = 3 order by i.orden
$$;

-- Lagos y embalses, y los distritos que llegan a menos de 500 metros de su orilla.
create table privado.cuerpos_agua (
  nombre text primary key check (length(nombre) between 3 and 80),
  tipo text not null check (tipo in ('lago', 'embalse')),
  km2 numeric not null check (km2 > 0)
);
create table privado.orillas (
  cuerpo text not null references privado.cuerpos_agua (nombre) on update cascade on delete cascade,
  territorio text not null references privado.territorios (codigo),
  primary key (cuerpo, territorio)
);
create index on privado.orillas (territorio);
alter table privado.cuerpos_agua enable row level security;
alter table privado.orillas enable row level security;

-- Presión de la población sobre cada lago o embalse. Se calcula en el momento con los valores vigentes.
create function api.presion_agua() returns table (nombre text, tipo text, km2 numeric, distritos text[], personas numeric, densidad numeric, sin_sanitario numeric, recoleccion_basura numeric, sin_dato int)
language sql stable security definer set search_path = '' as $$
  with v as (select territorio, max(valor) filter (where indicador = 'poblacion') as gente, max(valor) filter (where indicador = 'area_km2') as area,
    max(valor) filter (where indicador = 'sin_sanitario') as sanitario, max(valor) filter (where indicador = 'recoleccion_basura') as basura
    from privado.valores_vigentes group by 1)
  select c.nombre, c.tipo, c.km2, array_agg(o.territorio order by o.territorio), sum(v.gente), round(sum(v.gente) / nullif(sum(v.area) filter (where v.gente is not null), 0)),
    round(sum(v.gente * v.sanitario) / nullif(sum(v.gente) filter (where v.sanitario is not null), 0), 1), round(sum(v.gente * v.basura) / nullif(sum(v.gente) filter (where v.basura is not null), 0), 1),
    (count(*) filter (where v.gente is null))::int
  from privado.cuerpos_agua c join privado.orillas o on o.cuerpo = c.nombre left join v on v.territorio = o.territorio
  group by c.nombre, c.tipo, c.km2 order by c.km2 desc
$$;

-- Corrige el dato más reciente de un territorio. Lo que se calcula con él cambia en el momento.
create function api.corregir_valor(p_indicador text, p_territorio text, p_valor numeric, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_periodo smallint; v_antes numeric;
begin
  perform privado.exigir_superadministrador();
  if length(coalesce(trim(p_motivo), '')) < 10 then perform privado.fallar('Explique de dónde sale el dato corregido.'); end if;
  if p_valor is null then perform privado.fallar('Escriba el valor.'); end if;
  select max(periodo) into v_periodo from privado.valores where indicador = p_indicador;
  if exists (select 1 from privado.indicadores where codigo = p_indicador and calculado) then perform privado.fallar('Ese dato se calcula solo a partir de otros.'); end if;
  if v_periodo is null then perform privado.fallar('Esa capa todavía no tiene datos cargados.'); end if;
  select valor into v_antes from privado.valores where indicador = p_indicador and territorio = p_territorio and periodo = v_periodo;
  insert into privado.valores (indicador, territorio, periodo, valor) values (p_indicador, p_territorio, v_periodo, p_valor)
  on conflict (indicador, territorio, periodo) do update set valor = excluded.valor;
  perform privado.registrar(null, 'corregir_valor', p_indicador || ' ' || p_territorio, jsonb_build_object('antes', v_antes, 'ahora', p_valor, 'motivo', left(trim(p_motivo), 300)));
end $$;

create or replace function puerta.publicas() returns text[] language sql immutable set search_path = '' as
$$ select '{categorias,mapa_publico,gestiones_publicas,enviar_solicitud,casos_prensa,indicadores,valores_indicador,contexto,presion_agua}'::text[] $$;

revoke all on privado.fuentes, privado.indicadores, privado.valores, privado.valores_vigentes, privado.cuerpos_agua, privado.orillas from public;
revoke all on function privado.revisar_valor(), api.indicadores(), api.valores_indicador(text), api.contexto(text), api.presion_agua(),
  api.corregir_valor(text, text, numeric, text) from public;
