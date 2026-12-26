-- Más datos del censo por distrito, y una sola consulta con todo lo que el mapa necesita.
update privado.fuentes set nota = 'Tabulados y bases de datos oficiales. Los 262 distritos suman 5,922,921 personas. El total nacional es 6,029,976: el Banco registra a las otras 107,055 como «No especificado», sin distrito. En los porcentajes, quienes no respondieron cuentan en el total.'
where codigo = 'censo_2024';
update privado.indicadores set tema = 'Vivienda y hogar' where tema = 'Vivienda';

insert into privado.indicadores (codigo, tema, nombre, unidad, descripcion, nivel, decimales, fuente, orden, en_mapa, calculado) values
  ('mujeres', 'Población', 'Mujeres', '% de la población', 'Mujeres entre todas las personas del distrito.', 3, 1, 'censo_2024', 13, false, false),
  ('ninez', 'Población', 'Niñas y niños menores de 15 años', '% de la población', 'Personas de 0 a 14 años.', 3, 1, 'censo_2024', 14, true, false),
  ('juventud', 'Población', 'Jóvenes de 15 a 29 años', '% de la población', 'Personas de 15 a 29 años.', 3, 1, 'censo_2024', 15, true, false),
  ('mayores', 'Población', 'Personas de 60 años o más', '% de la población', 'Personas de 60 años o más.', 3, 1, 'censo_2024', 16, true, false),
  ('rural', 'Población', 'Población rural', '% de la población', 'Según el grado de urbanización que usa el censo 2024: solo cuenta zonas dispersas y aldeas. Los alrededores poblados de una ciudad cuentan como urbanos.', 3, 1, 'censo_2024', 17, true, false),
  ('discapacidad', 'Población', 'Personas con discapacidad', '% de personas de 3 años o más', 'Tienen mucha dificultad, o no pueden, en al menos una actividad: caminar, usar las manos, recordar, cuidarse, comunicarse, ver u oír.', 3, 1, 'censo_2024', 18, true, false),
  ('agua_anda', 'Agua y saneamiento', 'Viviendas con agua de ANDA', '% de viviendas', 'Su principal suministro es el servicio público de ANDA.', 3, 1, 'censo_2024', 25, true, false),
  ('agua_comunal', 'Agua y saneamiento', 'Viviendas con agua de un sistema comunal', '% de viviendas', 'Su principal suministro es un sistema de la comunidad.', 3, 1, 'censo_2024', 26, true, false),
  ('aguas_grises', 'Agua y saneamiento', 'Viviendas que tiran aguas grises al ambiente', '% de viviendas', 'Botan el agua sucia de lavaderos o pilas a la calle, al aire libre o a una quebrada, río o lago.', 3, 1, 'censo_2024', 27, true, false),
  ('quema_basura', 'Agua y saneamiento', 'Viviendas que queman la basura', '% de viviendas', 'Quemar es la forma principal en que se deshacen de la basura.', 3, 1, 'censo_2024', 28, true, false),
  ('viviendas', 'Vivienda y hogar', 'Viviendas', 'viviendas particulares', 'Viviendas particulares, ocupadas y desocupadas.', 3, 0, 'censo_2024', 32, false, false),
  ('hogares', 'Vivienda y hogar', 'Hogares', 'hogares', 'Hogares censados.', 3, 0, 'censo_2024', 33, false, false),
  ('personas_hogar', 'Vivienda y hogar', 'Personas por hogar', 'personas en promedio', 'Promedio de personas que viven en cada hogar.', 3, 1, 'censo_2024', 34, true, false),
  ('hacinamiento', 'Vivienda y hogar', 'Hogares con tres personas o más por dormitorio', '% de hogares', 'Se calcula con las personas y los dormitorios de cada hogar. Si no hay un cuarto solo para dormir, se cuenta uno.', 3, 1, 'censo_2024', 35, true, false),
  ('cocina_lena', 'Vivienda y hogar', 'Viviendas que cocinan con leña', '% de viviendas', 'La leña es el combustible principal para cocinar.', 3, 1, 'censo_2024', 36, true, false),
  ('internet', 'Vivienda y hogar', 'Hogares con internet residencial', '% de hogares', 'Tienen servicio de internet en la casa. No cuenta los datos del celular.', 3, 1, 'censo_2024', 37, true, false),
  ('vivienda_alquilada', 'Vivienda y hogar', 'Viviendas alquiladas', '% de viviendas', 'Quienes viven ahí pagan alquiler.', 3, 1, 'censo_2024', 38, true, false),
  ('vivienda_desocupada', 'Vivienda y hogar', 'Viviendas desocupadas', '% de viviendas particulares', 'Sin residentes al momento del censo. Incluye las de uso ocasional, en venta, en alquiler, en construcción y abandonadas.', 3, 1, 'censo_2024', 39, true, false),
  ('escolaridad', 'Educación', 'Años de estudio', 'años en promedio', 'Promedio de años aprobados por las personas de 10 años o más.', 3, 1, 'censo_2024', 41, true, false),
  ('fuera_escuela', 'Educación', 'Fuera de la escuela, de 6 a 17 años', '% de esa edad', 'Niñas, niños y adolescentes de 6 a 17 años que no estudiaban en un centro educativo.', 3, 1, 'censo_2024', 42, true, false),
  ('trabaja_fuera', 'Trabajo y migración', 'Personas que trabajan en otro municipio', '% de personas ocupadas', 'Su lugar de trabajo está en otro municipio o en otro país.', 3, 1, 'censo_2024', 45, true, false),
  ('remesas', 'Trabajo y migración', 'Hogares que reciben remesas', '% de hogares', 'Alguien del hogar recibió dinero del extranjero en los doce meses anteriores al censo.', 3, 1, 'censo_2024', 46, true, false),
  ('emigracion', 'Trabajo y migración', 'Hogares con alguien que emigró', '% de hogares', 'Alguien del hogar se fue a vivir a otro país desde 2014. No cuenta los hogares que se fueron completos.', 3, 1, 'censo_2024', 47, true, false);

-- Todos los valores vigentes en una respuesta corta: la lista de indicadores y, por territorio, sus valores en ese mismo orden. Lo que falta va vacío.
create function api.datos_mapa() returns jsonb language sql stable security definer set search_path = '' as $$
  with v as materialized (select v.indicador, v.territorio, round(v.valor, i.decimales) as valor, i.orden from privado.valores_vigentes v join privado.indicadores i on i.codigo = v.indicador),
  i as (select distinct indicador, orden from v),
  t as (select distinct territorio from v),
  filas as (select t.territorio, jsonb_agg(v.valor order by i.orden, i.indicador) as valores from t cross join i left join v on v.territorio = t.territorio and v.indicador = i.indicador group by 1)
  select jsonb_build_object('indicadores', coalesce((select jsonb_agg(indicador order by orden, indicador) from i), '[]'), 'valores', coalesce((select jsonb_object_agg(territorio, valores) from filas), '{}'))
$$;
revoke all on function api.datos_mapa() from public;

create or replace function puerta.publicas() returns text[] language sql immutable set search_path = '' as
$$ select '{categorias,mapa_publico,gestiones_publicas,enviar_solicitud,casos_prensa,indicadores,valores_indicador,contexto,presion_agua,datos_mapa}'::text[] $$;
