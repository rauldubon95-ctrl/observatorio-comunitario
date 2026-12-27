-- Estudios académicos sobre los casos ambientales, uso de internet por persona y ofrecimientos para colaborar.

------------------------------------------------------------------ estudios
-- Un estudio puede tratar varios casos y un caso puede tener varios estudios. Sin ningún caso, el estudio habla de todo el país.
create table privado.estudios (
  codigo text primary key check (codigo ~ '^[a-z0-9][a-z0-9-]{2,60}$'),
  autores text not null check (length(autores) between 3 and 300),
  anio smallint not null check (anio between 1900 and 2100),
  titulo text not null check (length(titulo) between 5 and 400),
  publicado_en text not null check (length(publicado_en) between 2 and 200),
  tipo text not null check (tipo in ('articulo', 'tesis', 'libro', 'ponencia')),
  enlace text not null unique check (enlace ~ '^https://[^\s"<>]+$'),
  -- Se puede leer completo sin pagar.
  abierto boolean not null default false,
  resumen text not null check (length(resumen) between 20 and 700),
  visible boolean not null default false
);
create table privado.estudios_casos (
  estudio text not null references privado.estudios (codigo) on update cascade on delete cascade,
  caso text not null references privado.ambientales (codigo) on update cascade on delete cascade,
  primary key (estudio, caso)
);
create index on privado.estudios_casos (caso);
alter table privado.estudios enable row level security;
alter table privado.estudios_casos enable row level security;

create function api.estudios() returns jsonb language sql stable security definer set search_path = '' as $$
  -- Si un estudio solo trata casos que no están publicados, tampoco se publica: su resumen los delataría.
  select coalesce(jsonb_agg(to_jsonb(e) - 'visible' || jsonb_build_object('casos', coalesce(x.casos, '[]')) order by e.anio desc, e.autores), '[]')
  from privado.estudios e
  cross join lateral (select jsonb_agg(c.caso order by c.caso) filter (where a.visible) as casos, count(c.caso) as todos
    from privado.estudios_casos c join privado.ambientales a on a.codigo = c.caso where c.estudio = e.codigo) x
  where e.visible and (x.todos = 0 or x.casos is not null)
$$;
create function api.estudios_todos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_superadministrador();
  return (select coalesce(jsonb_agg(to_jsonb(e) || jsonb_build_object('casos', coalesce((select jsonb_agg(c.caso order by c.caso) from privado.estudios_casos c where c.estudio = e.codigo), '[]')) order by e.visible, e.anio desc, e.autores), '[]') from privado.estudios e);
end $$;
create function api.guardar_estudio(p jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare v_codigo text := nullif(p ->> 'codigo', ''); v_autores text := trim(coalesce(p ->> 'autores', '')); v_titulo text := trim(coalesce(p ->> 'titulo', '')); v_en text := trim(coalesce(p ->> 'publicado_en', ''));
  v_enlace text := trim(coalesce(p ->> 'enlace', '')); v_resumen text := trim(coalesce(p ->> 'resumen', '')); v_anio text := coalesce(p ->> 'anio', '');
begin
  perform privado.exigir_superadministrador();
  if length(v_autores) not between 3 and 300 then perform privado.fallar('Escriba quiénes lo hicieron.'); end if;
  if v_anio !~ '^(19|20)\d\d$' then perform privado.fallar('Escriba el año, con cuatro cifras.'); end if;
  if length(v_titulo) not between 5 and 400 then perform privado.fallar('Escriba el título del estudio.'); end if;
  if length(v_en) not between 2 and 200 then perform privado.fallar('Escriba en qué revista, universidad o editorial se publicó.'); end if;
  if coalesce(p ->> 'tipo', '') not in ('articulo', 'tesis', 'libro', 'ponencia') then perform privado.fallar('Elija de qué tipo es.'); end if;
  if v_enlace !~ '^https://[^\s"<>]+$' then perform privado.fallar('Pegue el enlace completo. Debe empezar con https://'); end if;
  if length(v_resumen) not between 20 and 700 then perform privado.fallar('El resumen debe tener entre 20 y 700 letras.'); end if;
  if jsonb_typeof(p -> 'casos') is distinct from 'array' or jsonb_array_length(p -> 'casos') > 30 then perform privado.fallar('Revise los casos que eligió.'); end if;
  if exists (select 1 from jsonb_array_elements_text(p -> 'casos') c where not exists (select 1 from privado.ambientales a where a.codigo = c)) then perform privado.fallar('Uno de los casos no existe.'); end if;
  if exists (select 1 from privado.estudios where enlace = v_enlace and codigo is distinct from v_codigo) then perform privado.fallar('Ya hay un estudio con ese enlace.'); end if;
  perform privado.exigir_sin_datos_personales(v_resumen);
  if v_codigo is null then
    v_codigo := 'estudio-' || lower(privado.codigo_aleatorio(8));
    insert into privado.estudios (codigo, autores, anio, titulo, publicado_en, tipo, enlace, resumen) values (v_codigo, v_autores, v_anio::smallint, v_titulo, v_en, p ->> 'tipo', v_enlace, v_resumen);
  end if;
  update privado.estudios set autores = v_autores, anio = v_anio::smallint, titulo = v_titulo, publicado_en = v_en, tipo = p ->> 'tipo', enlace = v_enlace, resumen = v_resumen,
    abierto = coalesce((p ->> 'abierto')::boolean, false), visible = coalesce((p ->> 'visible')::boolean, false) where codigo = v_codigo;
  if not found then perform privado.fallar('No existe ese estudio.'); end if;
  delete from privado.estudios_casos where estudio = v_codigo;
  insert into privado.estudios_casos (estudio, caso) select distinct v_codigo, c from jsonb_array_elements_text(p -> 'casos') c;
  perform privado.registrar(null, 'guardar_estudio', v_codigo);
  return v_codigo;
end $$;

------------------------------------------------------------------ colaborar
-- Quien quiere ayudar escribe por el mismo formulario. Lleva su propio tope: si llegan muchos, nadie se queda sin poder pedir una corrección.
alter table privado.solicitudes drop constraint solicitudes_tipo_check, add constraint solicitudes_tipo_check check (tipo in ('retiro', 'correccion', 'acceso', 'otra', 'colaborar'));
create or replace function api.enviar_solicitud(p_tipo text, p_mensaje text, p_publicacion text default null, p_contacto text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_vence date := privado.dias_habiles_despues(current_date, 20); v_codigo text := upper(trim(p_publicacion)); v_ofrece boolean := coalesce(p_tipo, '') = 'colaborar';
begin
  perform privado.limitar('00000000-0000-0000-0000-000000000000', case when v_ofrece then 'colaborar' else 'solicitud' end, case when v_ofrece then 100 else 40 end, interval '1 day');
  if coalesce(p_tipo, '') not in ('retiro', 'correccion', 'acceso', 'otra', 'colaborar') or length(coalesce(trim(p_mensaje), '')) not between 10 and 1500
     or length(coalesce(p_contacto, '')) > 160 then
    perform privado.fallar('Elija un tipo y explique su solicitud en al menos 10 letras.');
  end if;
  if v_ofrece and length(coalesce(trim(p_contacto), '')) < 5 then perform privado.fallar('Deje un correo o un teléfono para poder responderle.'); end if;
  if p_publicacion is not null and not exists (select 1 from privado.publicaciones where codigo = v_codigo)
     and not exists (select 1 from privado.casos_prensa where codigo = v_codigo) then
    perform privado.fallar('No existe una publicación con ese código.');
  end if;
  insert into privado.solicitudes (tipo, mensaje, publicacion, contacto, vence)
  values (p_tipo, trim(p_mensaje), v_codigo, nullif(trim(p_contacto), ''), v_vence);
  return jsonb_build_object('vence', v_vence);
end $$;

------------------------------------------------------------------ internet
insert into privado.indicadores (codigo, tema, nombre, unidad, descripcion, nivel, decimales, fuente, orden, en_mapa, calculado, auxiliar, agrega, peso) values
  ('personas_3', 'Población', 'Personas de 3 años o más con respuesta', 'personas', 'Personas a las que el censo preguntó si usan internet. Base de ese porcentaje.', 3, 0, 'censo_2024', 19, false, false, false, 'suma', null),
  ('uso_internet', 'Vivienda y hogar', 'Personas que usan internet', '% de personas de 3 años o más', 'Usaron internet en los tres meses anteriores al censo, en cualquier lugar y con cualquier aparato, también con datos del celular.', 3, 1, 'censo_2024', 372, true, false, false, 'promedio', 'personas_3'),
  ('sin_conexion', 'Vivienda y hogar', 'Hogares sin internet residencial ni computadora', '% de hogares', 'No tienen servicio de internet en la casa ni computadora. Pueden conectarse con el celular.', 3, 1, 'censo_2024', 373, true, false, false, 'promedio', 'hogares_completos');
-- La base de los porcentajes de internet se publica: sin ella no se puede repetir la cuenta.
update privado.indicadores set auxiliar = false, orden = 335, descripcion = 'Hogares que respondieron todo el censo. Base de los porcentajes sobre lo que tiene cada hogar.' where codigo = 'hogares_completos';

------------------------------------------------------------------ lo público y lo que se cuenta
create or replace function puerta.publicas() returns text[] language sql immutable set search_path = '' as
$$ select '{categorias,mapa_publico,gestiones_publicas,enviar_solicitud,casos_prensa,indicadores,valores_indicador,contexto,presion_agua,datos_mapa,historia,ambiente,estudios}'::text[] $$;

create or replace function privado.se_cuenta(p_tipo text, p_detalle text) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_detalle = any (case p_tipo
    when 'visita' then '{sv,centroamerica,otro}'::text[]
    when 'origen' then '{directo,google,buscador,facebook,instagram,youtube,whatsapp,x,ia,rauldubon,otro}'
    when 'pagina' then '{mapa,publicacion,analisis,ambiente,transporte,historia,acerca,privacidad,solicitud,colaborar}'
    when 'descarga' then '{ficha_pdf,ficha_png,ficha_jpg,mapa_pdf,mapa_png,mapa_jpg,cuadro_pdf,cuadro_png,cuadro_jpg,hecho_pdf,hecho_png,hecho_jpg,informe_pdf,informe_png,informe_jpg,casos_csv,historia_csv,ambiente_csv,estudios_csv,transporte_csv,datos_csv,datos_geojson}'
    when 'ia' then '{chatgpt,claude,gemini,perplexity,copilot,meta,mistral,apple,amazon,commoncrawl,otra}'
    when 'buscador' then '{google,bing,duckduckgo,yandex,otro}' end), false)
$$;

revoke all on privado.estudios, privado.estudios_casos from public;
revoke all on function api.estudios(), api.estudios_todos(), api.guardar_estudio(jsonb) from public;
