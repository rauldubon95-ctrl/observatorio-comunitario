-- Casos ambientales ubicados, datos tomados de satélite y datos del Viceministerio de Transporte.

-- Los casos viven solo en la base. El punto marca la obra, el río, el lago o el cerro de que se trata, nunca una vivienda ni a una persona.
create table privado.ambientales (
  codigo text primary key check (codigo ~ '^[a-z0-9][a-z0-9-]{2,59}$'),
  nombre text not null check (length(nombre) between 3 and 120),
  tipo text not null check (tipo in ('agua', 'vertidos', 'mineria', 'energia', 'agro', 'desechos', 'bosque', 'obras')),
  estado text not null default 'abierto' check (estado in ('abierto', 'detenido', 'resuelto')),
  desde smallint check (desde between 1900 and 2100),
  territorio text not null references privado.territorios (codigo),
  lugar text not null default '' check (length(lugar) <= 160),
  lon numeric check (lon between -90.2 and -87.6),
  lat numeric check (lat between 13.1 and 14.5),
  resumen text not null check (length(resumen) between 20 and 600),
  situacion text not null default '' check (length(situacion) <= 400),
  nota text not null default '' check (length(nota) <= 400),
  -- Se carga oculto: publicarlo es una decisión aparte.
  visible boolean not null default false,
  check ((lon is null) = (lat is null))
);
create index on privado.ambientales (territorio);
create table privado.ambientales_fuentes (
  caso text not null references privado.ambientales (codigo) on update cascade on delete cascade,
  orden smallint not null check (orden between 1 and 12),
  nombre text not null check (length(nombre) between 2 and 120),
  titulo text not null check (length(titulo) between 3 and 250),
  enlace text not null check (enlace ~ '^https://[^\s"<>]+$' and length(enlace) <= 500),
  publicado date check (publicado >= date '1980-01-01'),
  primary key (caso, orden)
);
alter table privado.ambientales enable row level security;
alter table privado.ambientales_fuentes enable row level security;

create function privado.un_ambiental(a privado.ambientales) returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(a) || jsonb_build_object(
    'precision', case when a.lon is not null then 'lugar' else (select case t.nivel when 3 then 'distrito' when 2 then 'municipio' else 'departamento' end from privado.territorios t where t.codigo = a.territorio) end,
    'fuentes', coalesce((select jsonb_agg(jsonb_build_object('nombre', f.nombre, 'titulo', f.titulo, 'enlace', f.enlace, 'publicado', f.publicado) order by f.orden) from privado.ambientales_fuentes f where f.caso = a.codigo), '[]'))
$$;
create function api.ambiente() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(privado.un_ambiental(a) - 'visible' order by a.nombre, a.codigo), '[]') from privado.ambientales a where a.visible
$$;
create function api.casos_ambientales() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_superadministrador();
  return (select coalesce(jsonb_agg(privado.un_ambiental(a) order by a.visible, a.nombre, a.codigo), '[]') from privado.ambientales a);
end $$;
create function api.guardar_ambiental(p jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare v_codigo text := nullif(p ->> 'codigo', ''); v_nombre text := trim(coalesce(p ->> 'nombre', '')); v_resumen text := trim(coalesce(p ->> 'resumen', '')); f jsonb; n int := 0;
begin
  perform privado.exigir_superadministrador();
  if length(v_nombre) not between 3 and 120 then perform privado.fallar('Escriba con qué nombre se conoce el caso.'); end if;
  if length(v_resumen) not between 20 and 600 then perform privado.fallar('El resumen debe tener entre 20 y 600 letras.'); end if;
  if coalesce(p ->> 'tipo', '') not in ('agua', 'vertidos', 'mineria', 'energia', 'agro', 'desechos', 'bosque', 'obras') then perform privado.fallar('Elija el tipo de caso.'); end if;
  if coalesce(p ->> 'estado', '') not in ('abierto', 'detenido', 'resuelto') then perform privado.fallar('Elija en qué estado está.'); end if;
  if not exists (select 1 from privado.territorios where codigo = p ->> 'territorio' and nivel >= 1) then perform privado.fallar('Elija el lugar.'); end if;
  if jsonb_typeof(p -> 'fuentes') is distinct from 'array' or jsonb_array_length(p -> 'fuentes') not between 1 and 12 then perform privado.fallar('Agregue al menos una fuente.'); end if;
  perform privado.exigir_sin_datos_personales(concat_ws(' ', v_nombre, p ->> 'lugar', v_resumen, p ->> 'situacion', p ->> 'nota'));
  if v_codigo is null then
    v_codigo := 'caso-' || lower(privado.codigo_aleatorio(8));
    insert into privado.ambientales (codigo, nombre, tipo, territorio, resumen) values (v_codigo, v_nombre, p ->> 'tipo', p ->> 'territorio', v_resumen);
  end if;
  update privado.ambientales a set nombre = v_nombre, tipo = p ->> 'tipo', estado = p ->> 'estado', desde = nullif(p ->> 'desde', '')::smallint, lugar = trim(coalesce(p ->> 'lugar', '')), resumen = v_resumen,
    situacion = trim(coalesce(p ->> 'situacion', '')), nota = trim(coalesce(p ->> 'nota', '')), visible = coalesce((p ->> 'visible')::boolean, false),
    -- Al cambiar de territorio, el punto anterior ya no vale.
    lon = case when a.territorio = p ->> 'territorio' then a.lon end, lat = case when a.territorio = p ->> 'territorio' then a.lat end, territorio = p ->> 'territorio'
  where codigo = v_codigo;
  if not found then perform privado.fallar('No existe ese caso.'); end if;
  delete from privado.ambientales_fuentes where caso = v_codigo;
  for f in select * from jsonb_array_elements(p -> 'fuentes') loop
    n := n + 1;
    if length(trim(coalesce(f ->> 'nombre', ''))) not between 2 and 120 or length(trim(coalesce(f ->> 'titulo', ''))) not between 3 and 250 then perform privado.fallar('Escriba quién publica cada fuente y su título.'); end if;
    if coalesce(trim(f ->> 'enlace'), '') !~ '^https://[^\s"<>]+$' then perform privado.fallar('Pegue el enlace completo de cada fuente. Debe empezar con https://'); end if;
    insert into privado.ambientales_fuentes (caso, orden, nombre, titulo, enlace, publicado) values (v_codigo, n, trim(f ->> 'nombre'), trim(f ->> 'titulo'), trim(f ->> 'enlace'), nullif(f ->> 'publicado', '')::date);
  end loop;
  perform privado.registrar(null, 'guardar_ambiental', v_codigo);
  return v_codigo;
end $$;

create or replace function puerta.publicas() returns text[] language sql immutable set search_path = '' as
$$ select '{categorias,mapa_publico,gestiones_publicas,enviar_solicitud,casos_prensa,indicadores,valores_indicador,contexto,presion_agua,datos_mapa,historia,ambiente}'::text[] $$;

create or replace function privado.se_cuenta(p_tipo text, p_detalle text) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_detalle = any (case p_tipo
    when 'visita' then '{sv,centroamerica,otro}'::text[]
    when 'origen' then '{directo,google,buscador,facebook,instagram,youtube,whatsapp,x,ia,rauldubon,otro}'
    when 'pagina' then '{mapa,publicacion,analisis,ambiente,transporte,historia,acerca,privacidad,solicitud}'
    when 'descarga' then '{ficha_pdf,ficha_png,ficha_jpg,mapa_pdf,mapa_png,mapa_jpg,cuadro_pdf,cuadro_png,cuadro_jpg,hecho_pdf,hecho_png,hecho_jpg,informe_pdf,informe_png,informe_jpg,casos_csv,historia_csv,ambiente_csv,transporte_csv,datos_csv,datos_geojson}'
    when 'ia' then '{chatgpt,claude,gemini,perplexity,copilot,meta,mistral,apple,amazon,commoncrawl,otra}'
    when 'buscador' then '{google,bing,duckduckgo,yandex,otro}' end), false)
$$;

-- Una ruta que pasa por tres distritos es una sola en el municipio: ese conteo no se puede sumar y se carga aparte en cada nivel.
alter table privado.indicadores add column cada_nivel boolean not null default false;
create or replace function privado.revisar_valor() returns trigger language plpgsql set search_path = '' as $$
declare i privado.indicadores; v_nivel smallint := (select nivel from privado.territorios where codigo = new.territorio);
begin
  select * into i from privado.indicadores where codigo = new.indicador;
  if v_nivel is distinct from i.nivel and not (i.cada_nivel and v_nivel between 1 and i.nivel) then
    perform privado.fallar('El valor no corresponde al nivel de territorio del indicador.');
  end if;
  if i.calculado then perform privado.fallar('Ese dato se calcula solo a partir de otros.'); end if;
  if new.valor < 0 or (i.unidad like '\%%' and new.valor > 100) then perform privado.fallar('El valor está fuera de lo posible para ese dato.'); end if;
  return new;
end $$;

insert into privado.fuentes (codigo, nombre, institucion, enlace, consultado, nota) values
  ('worldcover_2021', 'WorldCover 2021, versión 200', 'Agencia Espacial Europea', 'https://esa-worldcover.org/en', '2026-12-26',
    'Clasificación automática de imágenes de satélite a 10 metros. «Árboles» no es lo mismo que «bosque»: incluye cafetales con sombra, frutales y árboles dispersos. © Proyecto ESA WorldCover, con datos Copernicus Sentinel modificados.'),
  ('hansen_2025', 'Cambio mundial de los bosques 2000-2025, versión 1.13', 'Universidad de Maryland, Hansen y otros', 'https://storage.googleapis.com/earthenginepartners-hansen/GFC-2025-v1.13/download.html', '2026-12-26',
    'Detecta por satélite, a 30 metros, dónde desaparecieron los árboles. No dice la causa: puede ser tala, incendio, renovación de cafetales, una obra o un embalse. No resta lo que volvió a crecer.'),
  ('ramsar_2026', 'Contornos de los sitios Ramsar', 'Autoridad Salvadoreña del Agua y Ministerio de Medio Ambiente', 'https://services8.arcgis.com/8C5rJdvqUvN2f8rY/arcgis/rest/services/RAMSAR_declarados/FeatureServer', '2026-12-26',
    'El número, la fecha y la superficie de cada sitio son los de la lista oficial de la Convención de Ramsar. Parte de cuatro sitios está en el mar o en lagos y no cuenta en ningún distrito.'),
  ('vmt_flota', 'Rutas, unidades y parque vehicular por departamento', 'Viceministerio de Transporte', 'https://services9.arcgis.com/4ZwMO9wShTnUDuWy/arcgis/rest/services/RUTAS_DPTO_PUBLISH/FeatureServer', '2026-12-26',
    'Capa publicada en diciembre de 2020: es el último desglose por departamento que se encontró. Las unidades cuentan en el departamento donde está registrada la ruta. Desde entonces la flota del país bajó de 10,553 a 9,092 unidades con permiso vigente, según cifras del Viceministerio que publicó la prensa en 2026.'),
  ('vmt_amss', 'Unidades de transporte colectivo en el área metropolitana', 'Viceministerio de Transporte', 'https://services9.arcgis.com/4ZwMO9wShTnUDuWy/arcgis/rest/services/PARQUE_VEH_AMSS_PUBLISH/FeatureServer', '2026-12-26',
    'Capa publicada en octubre de 2019. Solo existe para 14 distritos del área metropolitana de San Salvador. Un cero significa que ninguna ruta tiene allí su registro, no que no pasen buses.'),
  ('vmt_fallecidos', 'Personas fallecidas en siniestros viales', 'Viceministerio de Transporte, Observatorio Nacional de Seguridad Vial', 'https://services9.arcgis.com/4ZwMO9wShTnUDuWy/arcgis/rest/services/Tabla_New_Fallecidos/FeatureServer', '2026-12-26',
    'Suma de 2021 a 2025. Se tomaron solo los totales por distrito, sin ningún dato de las personas. Cuenta dónde ocurrió el siniestro, no dónde vivía la persona: los distritos cruzados por carreteras muy transitadas tienen tasas altas.');

insert into privado.indicadores (codigo, tema, nombre, unidad, descripcion, nivel, decimales, fuente, orden, en_mapa, calculado, auxiliar) values
  ('rutas_autobus', 'Transporte', 'Rutas de autobús que pasan', 'rutas', 'Rutas autorizadas de autobús que recorren al menos 300 metros del territorio.', 3, 0, 'vmt_2026', 501, true, false, false),
  ('rutas_microbus', 'Transporte', 'Rutas de microbús que pasan', 'rutas', 'Rutas autorizadas de microbús que recorren al menos 300 metros del territorio.', 3, 0, 'vmt_2026', 502, true, false, false),
  ('flota', 'Transporte', 'Flota de transporte colectivo', 'autobuses y microbuses', 'Unidades autorizadas de las rutas registradas en el departamento.', 1, 0, 'vmt_flota', 520, false, false, false),
  ('flota_autobuses', 'Transporte', 'Autobuses', 'autobuses', 'Autobuses autorizados de las rutas registradas en el departamento.', 1, 0, 'vmt_flota', 521, false, false, false),
  ('flota_microbuses', 'Transporte', 'Microbuses', 'microbuses', 'Microbuses autorizados de las rutas registradas en el departamento.', 1, 0, 'vmt_flota', 522, false, false, false),
  ('flota_tasa', 'Transporte', 'Flota de transporte colectivo según la población', 'autobuses y microbuses por cada 10 mil habitantes', 'Se calcula con la flota de 2020 y la población del censo de 2024.', 1, 1, 'vmt_flota', 523, true, true, false),
  ('flota_local', 'Transporte', 'Flota registrada en el distrito', 'autobuses y microbuses', 'Unidades de las rutas registradas en el distrito. Solo hay datos del área metropolitana de San Salvador.', 3, 0, 'vmt_amss', 524, true, false, false),
  ('vehiculos', 'Transporte', 'Vehículos registrados', 'vehículos', 'Vehículos de todo tipo registrados en el departamento.', 1, 0, 'vmt_flota', 530, false, false, false),
  ('vehiculos_tasa', 'Transporte', 'Vehículos registrados según la población', 'por cada 100 habitantes', 'Se calcula con los vehículos de 2020 y la población del censo de 2024.', 1, 1, 'vmt_flota', 531, true, true, false),
  ('viales_fallecidos', 'Transporte', 'Personas fallecidas en siniestros viales', 'personas, de 2021 a 2025', 'Personas que murieron en siniestros de tránsito ocurridos en el territorio.', 3, 0, 'vmt_fallecidos', 540, false, false, false),
  ('viales_tasa', 'Transporte', 'Fallecidos en siniestros viales según la población', 'al año por cada 100 mil habitantes', 'Promedio anual de 2021 a 2025, dividido entre la población del censo.', 3, 1, 'vmt_fallecidos', 541, true, true, false),
  ('arboles_ha', 'Riesgo y ambiente', 'Superficie con árboles', 'hectáreas', 'Superficie cubierta por árboles, manglar incluido.', 3, 0, 'worldcover_2021', 820, false, false, false),
  ('arboles_pct', 'Riesgo y ambiente', 'Territorio con árboles', '% de la superficie', 'Parte del territorio cubierta por árboles: bosque, cafetal con sombra, manglar, frutales y árboles dispersos.', 3, 1, 'worldcover_2021', 821, true, true, false),
  ('arboles2000_ha', 'Riesgo y ambiente', 'Superficie con árboles en 2000', 'hectáreas', 'Base para calcular la pérdida.', 3, 0, 'hansen_2025', 822, false, false, true),
  ('perdida_ha', 'Riesgo y ambiente', 'Árboles perdidos desde 2001', 'hectáreas, de 2001 a 2025', 'Superficie donde el satélite dejó de ver árboles entre 2001 y 2025.', 3, 0, 'hansen_2025', 823, false, false, false),
  ('perdida_pct', 'Riesgo y ambiente', 'Pérdida de árboles desde 2001', '% de lo que había en 2000', 'Parte de la superficie con árboles del año 2000 que se perdió entre 2001 y 2025. No resta lo que volvió a crecer.', 3, 1, 'hansen_2025', 824, true, true, false),
  ('construido_ha', 'Riesgo y ambiente', 'Superficie construida', 'hectáreas', 'Edificios, calles y otras superficies construidas.', 3, 0, 'worldcover_2021', 825, false, false, false),
  ('construido_pct', 'Riesgo y ambiente', 'Territorio construido', '% de la superficie', 'Parte del territorio cubierta por edificios, calles y otras construcciones.', 3, 1, 'worldcover_2021', 826, true, true, false),
  ('ramsar_km2', 'Riesgo y ambiente', 'Superficie en sitio Ramsar', 'km²', 'Superficie del territorio dentro de un humedal de importancia internacional.', 3, 1, 'ramsar_2026', 830, false, false, false),
  ('ramsar_pct', 'Riesgo y ambiente', 'Territorio en sitio Ramsar', '% de la superficie', 'Parte del territorio dentro de un humedal de importancia internacional.', 3, 1, 'ramsar_2026', 831, true, true, false);
update privado.indicadores set descripcion = 'Rutas autorizadas de transporte colectivo que recorren al menos 300 metros del territorio.' where codigo = 'rutas_bus';
update privado.indicadores set cada_nivel = true where codigo in ('rutas_bus', 'rutas_autobus', 'rutas_microbus');
update privado.fuentes set consultado = '2026-12-26', nota = 'Capa actualizada en septiembre de 2026, con 1,198 rutas. No mide frecuencia ni horarios. Apaneca y Salcoatitán quedan sin dato: a la capa le falta una ruta que sí aparecía en 2022.' where codigo = 'vmt_2026';
update privado.indicadores set agrega = 'suma' where codigo in ('viales_fallecidos', 'arboles_ha', 'arboles2000_ha', 'perdida_ha', 'construido_ha', 'ramsar_km2');
-- Un kilómetro cuadrado son 100 hectáreas: hectáreas entre kilómetros cuadrados ya es un porcentaje. Los fallecidos son de cinco años.
insert into privado.formulas (indicador, arriba, abajo, factor) values
  ('flota_tasa', 'flota', 'poblacion', 10000), ('vehiculos_tasa', 'vehiculos', 'poblacion', 100), ('viales_tasa', 'viales_fallecidos', 'poblacion', 20000),
  ('arboles_pct', 'arboles_ha', 'area_km2', 1), ('perdida_pct', 'perdida_ha', 'arboles2000_ha', 100), ('construido_pct', 'construido_ha', 'area_km2', 1), ('ramsar_pct', 'ramsar_km2', 'area_km2', 100);

revoke all on privado.ambientales, privado.ambientales_fuentes from public;
revoke all on function privado.revisar_valor(), privado.un_ambiental(privado.ambientales), privado.se_cuenta(text, text), api.ambiente(), api.casos_ambientales(), api.guardar_ambiental(jsonb) from public;
