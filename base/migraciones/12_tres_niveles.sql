-- Los datos de un distrito también se leen por municipio y por departamento, y se agregan educación, salud, riesgo, ingresos y remesas.
update privado.indicadores set orden = orden * 10;

alter table privado.indicadores
  -- Cómo se junta en los niveles de arriba: los conteos se suman y los porcentajes se promedian según a cuántos representa cada distrito.
  -- Si queda vacío, el dato no se puede juntar: una ruta de bus que pasa por dos distritos es una sola.
  add column agrega text check (agrega in ('suma', 'promedio')),
  add column peso text references privado.indicadores (codigo),
  -- Los auxiliares solo sirven para calcular otros. No se muestran.
  add column auxiliar boolean not null default false,
  add constraint peso_del_promedio check ((coalesce(agrega, '') = 'promedio') = (peso is not null));
create index on privado.indicadores (peso);

insert into privado.fuentes (codigo, nombre, institucion, enlace, consultado, nota) values
  ('escuelas_2024', 'Centros escolares de El Salvador', 'Protección Civil, con datos del Ministerio de Educación', 'https://www.arcgis.com/home/item.html?id=05995612ce7a4ee7b39b551c4000062e', '2026-12-26',
    'Datos de abril de 2024. Son 4,991 centros públicos; cuatro no tienen ubicación y no se cuentan por territorio. No incluye colegios privados.'),
  ('minsal_2020', 'Hospitales y unidades de salud', 'Ministerio de Salud', 'https://www.arcgis.com/home/item.html?id=9fcf670217854ccf8c3a0733a403428c', '2026-12-26',
    'Datos de octubre de 2020. Cuenta hospitales, unidades de salud y casas de salud. No incluye el Seguro Social ni clínicas privadas.'),
  ('asa_2026', 'Sistemas de agua comunitarios y juntas de agua', 'Autoridad Salvadoreña del Agua', 'https://www.arcgis.com/home/item.html?id=ed5a06a900d84675b64ba76de19d621c', '2026-12-26',
    'Registro publicado en noviembre de 2026. Incluye algunos sistemas de empresas. Solo aparecen los sistemas registrados.'),
  ('emergencias_2025', 'Registro Nacional de Emergencias', 'Protección Civil', 'https://www.arcgis.com/home/item.html?id=772002e743ac44ae866d32a483426fac', '2026-12-26',
    'Emergencias atendidas de 2023 a 2025. Los registros sin distrito no se cuentan. Donde hay más oficinas o más reportes puede haber más registros, no más emergencias.'),
  ('inform_2021', 'Índice de riesgo de desastres INFORM', 'Protección Civil', 'https://www.arcgis.com/home/item.html?id=2f90f5a97cda467db0113e7358308a28', '2026-12-26',
    'Índice de 2021, de 0 a 10. Compara territorios; no predice desastres ni sustituye un estudio del terreno.'),
  ('areas_protegidas', 'Áreas naturales protegidas declaradas', 'Ministerio de Medio Ambiente', 'https://www.arcgis.com/home/item.html?id=6624b8006c004d2d8aea15178463db37', '2026-12-26',
    'Capa actualizada en junio de 2026. Cuenta solo la parte en tierra. Metapán y Santa Ana quedan sin dato: a la capa le falta el contorno de Montecristo.'),
  ('remesas_2025', 'Remesas familiares', 'Banco Central de Reserva', 'https://portalmacro.bcr.gob.sv/#/remesa/dashboard/grafica', '2026-12-26',
    'Remesas recibidas en 2025 según el departamento registrado. Cerca del 5% del total nacional no tiene departamento.'),
  ('ehpm_2025', 'Encuesta de Hogares de Propósitos Múltiples 2025', 'Banco Central de Reserva', 'https://www.bcr.gob.sv/documental/Inicio/descarga/c83cbb604cab34ee0d69ccaa7296bc73.pdf', '2026-12-26',
    'Son estimaciones de una encuesta y tienen margen de error. Solo se publican por departamento.');

insert into privado.indicadores (codigo, tema, nombre, unidad, descripcion, nivel, decimales, fuente, orden, en_mapa, calculado, auxiliar) values
  ('viviendas_ocupadas', 'Vivienda y hogar', 'Viviendas ocupadas con información', 'viviendas', 'Base de los porcentajes de vivienda.', 3, 0, 'censo_2024', 9001, false, false, true),
  ('viviendas_suministro', 'Agua y saneamiento', 'Viviendas con suministro de agua', 'viviendas', 'Base de los porcentajes sobre cada cuánto llega el agua.', 3, 0, 'censo_2024', 9002, false, false, true),
  ('hogares_completos', 'Vivienda y hogar', 'Hogares con información completa', 'hogares', 'Base de los porcentajes sobre lo que tiene cada hogar.', 3, 0, 'censo_2024', 9003, false, false, true),
  ('personas_15', 'Población', 'Personas de 15 años o más', 'personas', 'Base del analfabetismo.', 3, 0, 'censo_2024', 9004, false, false, true),
  ('personas_25', 'Población', 'Personas de 25 años o más', 'personas', 'Base de la educación superior.', 3, 0, 'censo_2024', 9005, false, false, true),
  ('edad_escolar', 'Población', 'Personas de 6 a 17 años', 'personas', 'Base de la asistencia a la escuela.', 3, 0, 'censo_2024', 9006, false, false, true),
  ('ocupadas', 'Trabajo y migración', 'Personas ocupadas', 'personas', 'Base del trabajo en otro municipio.', 3, 0, 'censo_2024', 9007, false, false, true),
  ('mujeres_15_19', 'Población', 'Mujeres de 15 a 19 años', 'personas', 'Base de la maternidad adolescente.', 3, 0, 'censo_2024', 9008, false, false, true),
  ('indigena', 'Población', 'Personas que se identifican como indígenas', '% de personas', 'Quienes respondieron que se consideran de algún pueblo indígena.', 3, 1, 'censo_2024', 190, true, false, false),
  ('sistemas_agua', 'Agua y saneamiento', 'Sistemas de agua de la comunidad', 'sistemas', 'Sistemas que administran juntas, asociaciones y comités locales.', 3, 0, 'asa_2026', 290, false, false, false),
  ('viviendas_sistema', 'Agua y saneamiento', 'Viviendas abastecidas por esos sistemas', 'viviendas', 'Viviendas que declara abastecer cada sistema.', 3, 0, 'asa_2026', 291, false, false, false),
  ('sistemas_sin_cloro', 'Agua y saneamiento', 'Sistemas que no cloran el agua', 'sistemas', 'Sistemas de la comunidad que declararon no clorar.', 3, 0, 'asa_2026', 292, false, false, true),
  ('sin_cloro', 'Agua y saneamiento', 'Sistemas de la comunidad que no cloran', '% de sistemas', 'Se calcula con los sistemas registrados que declararon no clorar el agua.', 3, 0, 'asa_2026', 293, true, true, false),
  ('carencias', 'Vivienda y hogar', 'Hogares con al menos una carencia básica', '% de hogares', 'Cuenta cinco: piso de tierra, sin chorro en la casa ni en el patio, sin servicio sanitario, tres personas o más por dormitorio, y una niña o un niño de 6 a 14 años que no estudia. Es un cálculo propio con el censo, no una medida oficial de pobreza.', 3, 1, 'censo_2024', 300, true, false, false),
  ('carencias_varias', 'Vivienda y hogar', 'Hogares con dos carencias básicas o más', '% de hogares', 'De las mismas cinco: piso de tierra, sin chorro, sin servicio sanitario, tres personas o más por dormitorio, y niñez de 6 a 14 años que no estudia. Cálculo propio con el censo.', 3, 1, 'censo_2024', 301, true, false, false),
  ('computadora', 'Vivienda y hogar', 'Hogares con computadora', '% de hogares', 'Tienen computadora de escritorio o portátil.', 3, 1, 'censo_2024', 371, true, false, false),
  ('jefa_mujer', 'Vivienda y hogar', 'Hogares encabezados por una mujer', '% de hogares', 'El hogar reconoce como jefa a una mujer.', 3, 1, 'censo_2024', 395, true, false, false),
  ('mayores_solos', 'Vivienda y hogar', 'Hogares de una persona mayor que vive sola', '% de hogares', 'Hogares de una sola persona, de 60 años o más.', 3, 1, 'censo_2024', 396, true, false, false),
  ('superior', 'Educación', 'Personas con estudios superiores', '% de personas de 25 años o más', 'Aprobaron al menos un año de técnico universitario, universidad o posgrado.', 3, 1, 'censo_2024', 425, true, false, false),
  ('escuelas', 'Educación', 'Centros escolares públicos', 'centros', 'Escuelas, institutos y complejos educativos públicos.', 3, 0, 'escuelas_2024', 430, true, false, false),
  ('matricula', 'Educación', 'Matrícula en centros públicos', 'estudiantes', 'Estudiantes inscritos en centros escolares públicos.', 3, 0, 'escuelas_2024', 431, true, false, false),
  ('docentes', 'Educación', 'Docentes en centros públicos', 'docentes', 'Docentes de los centros escolares públicos.', 3, 0, 'escuelas_2024', 432, false, false, false),
  ('alumnos_docente', 'Educación', 'Estudiantes por docente', 'estudiantes por docente', 'Se calcula con la matrícula y los docentes de los centros públicos.', 3, 1, 'escuelas_2024', 433, true, true, false),
  ('escuelas_por_mil', 'Educación', 'Centros escolares según la población en edad escolar', 'centros por cada mil personas de 6 a 17 años', 'Se calcula con los centros públicos de 2024 y la población del censo. En zonas rurales hay más centros, pero más pequeños.', 3, 1, 'escuelas_2024', 434, true, true, false),
  ('unidades_salud', 'Salud', 'Establecimientos públicos de salud', 'establecimientos', 'Hospitales, unidades de salud y casas de salud del Ministerio de Salud.', 3, 0, 'minsal_2020', 440, false, false, false),
  ('habitantes_salud', 'Salud', 'Habitantes por establecimiento de salud', 'habitantes por establecimiento', 'Se calcula con la población del censo y los establecimientos públicos. No mide personal, horarios ni medicinas.', 3, 0, 'minsal_2020', 441, true, true, false),
  ('madres_jovenes', 'Salud', 'Madres de 15 a 19 años', '% de mujeres de esa edad', 'Mujeres de 15 a 19 años que han tenido al menos una hija o un hijo.', 3, 1, 'censo_2024', 442, true, false, false),
  ('pobreza', 'Ingresos y pobreza', 'Hogares en pobreza', '% de hogares', 'Hogares cuyo ingreso no alcanza para la canasta ampliada. Suma la pobreza extrema y la relativa.', 1, 1, 'ehpm_2025', 480, true, false, false),
  ('pobreza_extrema', 'Ingresos y pobreza', 'Hogares en pobreza extrema', '% de hogares', 'Hogares cuyo ingreso no alcanza para la canasta básica de alimentos.', 1, 1, 'ehpm_2025', 481, true, false, false),
  ('ingreso_hogar', 'Ingresos y pobreza', 'Ingreso por hogar', 'dólares al mes', 'Ingreso promedio mensual de los hogares.', 1, 0, 'ehpm_2025', 482, true, false, false),
  ('desempleo', 'Ingresos y pobreza', 'Desempleo', '% de quienes trabajan o buscan trabajo', 'Personas que buscaron trabajo y no encontraron.', 1, 1, 'ehpm_2025', 483, true, false, false),
  ('remesas_musd', 'Ingresos y pobreza', 'Remesas recibidas', 'millones de dólares al año', 'Remesas familiares recibidas en el año.', 1, 1, 'remesas_2025', 484, false, false, false),
  ('remesas_persona', 'Ingresos y pobreza', 'Remesas por habitante', 'dólares al año por habitante', 'Se calcula con las remesas de 2025 y la población del censo.', 1, 0, 'remesas_2025', 485, true, true, false),
  ('cana_mz', 'Producción', 'Área plantada de caña de azúcar', 'manzanas', 'Manzanas plantadas, entre plantilla y producción.', 1, 0, 'agro_2025', 701, false, false, false),
  ('cana_area', 'Producción', 'Tierra dedicada a la caña de azúcar', '% del departamento', 'Se calcula con las manzanas plantadas y la superficie.', 1, 1, 'agro_2025', 702, true, true, false),
  ('cafe_area', 'Producción', 'Tierra dedicada al café', '% del departamento', 'Se calcula con las manzanas cultivadas y la superficie.', 1, 1, 'agro_2025', 703, true, true, false),
  ('riesgo', 'Riesgo y ambiente', 'Riesgo de desastres', 'puntos de 0 a 10', 'Reúne los peligros, la vulnerabilidad de la población y la falta de capacidad para responder. Más puntos, más riesgo.', 3, 1, 'inform_2021', 800, true, false, false),
  ('deslizamiento', 'Riesgo y ambiente', 'Amenaza de deslizamientos', 'puntos de 0 a 10', 'Qué tan expuesto está el distrito a deslizamientos de tierra.', 3, 1, 'inform_2021', 801, true, false, false),
  ('inundacion', 'Riesgo y ambiente', 'Amenaza de inundación', 'puntos de 0 a 10', 'Qué tan expuesto está el distrito a inundaciones. Cero significa que el índice no le asigna exposición.', 3, 1, 'inform_2021', 802, true, false, false),
  ('sequia', 'Riesgo y ambiente', 'Amenaza de sequía', 'puntos de 0 a 10', 'Qué tan expuesto está el distrito a la sequía. Cero significa que el índice no le asigna exposición.', 3, 1, 'inform_2021', 803, true, false, false),
  ('emergencias_lluvia', 'Riesgo y ambiente', 'Emergencias por lluvia, viento o deslizamiento', 'emergencias de 2023 a 2025', 'Emergencias atendidas por lluvias, vientos, inundaciones, desbordes, crecidas y movimientos de ladera.', 3, 0, 'emergencias_2025', 804, false, false, false),
  ('emergencias_tasa', 'Riesgo y ambiente', 'Emergencias por lluvia, viento o deslizamiento según la población', 'por cada 10 mil habitantes, de 2023 a 2025', 'Se calcula con las emergencias atendidas en tres años y la población del censo.', 3, 1, 'emergencias_2025', 805, true, true, false),
  ('incendios', 'Riesgo y ambiente', 'Incendios atendidos', 'incendios de 2023 a 2025', 'Incendios de todo tipo que atendió Protección Civil.', 3, 0, 'emergencias_2025', 806, false, false, false),
  ('incendios_tasa', 'Riesgo y ambiente', 'Incendios atendidos según la población', 'por cada 10 mil habitantes, de 2023 a 2025', 'Se calcula con los incendios atendidos en tres años y la población del censo.', 3, 1, 'emergencias_2025', 807, true, true, false),
  ('protegida_km2', 'Riesgo y ambiente', 'Áreas naturales protegidas', 'km²', 'Superficie declarada área natural protegida.', 3, 1, 'areas_protegidas', 808, false, false, false),
  ('protegida_pct', 'Riesgo y ambiente', 'Territorio protegido', '% de la superficie', 'Se calcula con las áreas naturales protegidas declaradas y la superficie.', 3, 1, 'areas_protegidas', 809, true, true, false);

insert into privado.formulas (indicador, arriba, abajo, factor) values
  ('sin_cloro', 'sistemas_sin_cloro', 'sistemas_agua', 100), ('alumnos_docente', 'matricula', 'docentes', 1), ('escuelas_por_mil', 'escuelas', 'edad_escolar', 1000), ('habitantes_salud', 'poblacion', 'unidades_salud', 1),
  ('emergencias_tasa', 'emergencias_lluvia', 'poblacion', 10000), ('incendios_tasa', 'incendios', 'poblacion', 10000), ('protegida_pct', 'protegida_km2', 'area_km2', 100), ('remesas_persona', 'remesas_musd', 'poblacion', 1000000),
  -- Una manzana son 0.0069896 km².
  ('cana_area', 'cana_mz', 'area_km2', 0.69896), ('cafe_area', 'cafe_mz', 'area_km2', 0.69896);

update privado.indicadores set agrega = 'suma' where codigo in ('poblacion', 'area_km2', 'viviendas', 'hogares', 'viviendas_ocupadas', 'viviendas_suministro', 'hogares_completos', 'personas_15', 'personas_25', 'edad_escolar', 'ocupadas', 'mujeres_15_19',
  'sistemas_agua', 'viviendas_sistema', 'sistemas_sin_cloro', 'escuelas', 'matricula', 'docentes', 'unidades_salud', 'emergencias_lluvia', 'incendios', 'protegida_km2');
update privado.indicadores i set agrega = 'promedio', peso = x.peso from (values
  ('poblacion', '{mujeres,ninez,juventud,mayores,rural,discapacidad,indigena}'::text[]),
  ('viviendas_ocupadas', '{agua_chorro,sin_sanitario,recoleccion_basura,agua_anda,agua_comunal,aguas_grises,quema_basura,electricidad,piso_tierra,cocina_lena,vivienda_alquilada}'),
  ('viviendas_suministro', '{agua_diaria,agua_escasa}'), ('viviendas', '{vivienda_desocupada}'),
  ('hogares', '{personas_hogar,remesas,emigracion,jefa_mujer,mayores_solos}'), ('hogares_completos', '{internet,hacinamiento,computadora,carencias,carencias_varias}'),
  ('personas_15', '{analfabetismo,escolaridad}'), ('personas_25', '{superior}'), ('edad_escolar', '{fuera_escuela}'), ('ocupadas', '{trabaja_fuera}'), ('mujeres_15_19', '{madres_jovenes}')) x (peso, datos)
where i.codigo = any (x.datos);

-- El valor más reciente de cada dato en su nivel, lo que resulta al juntar los distritos y lo que se calcula con ambos.
-- Un municipio o un departamento solo tiene valor si lo tienen todos sus distritos: con una parte, el resultado engañaría.
create or replace view privado.valores_vigentes with (security_invoker = true) as
  with u as (select distinct on (indicador, territorio) indicador, territorio, periodo, valor from privado.valores order by indicador, territorio, periodo desc),
  cadena as (
    select d.codigo as distrito, z.zona from privado.territorios d join privado.territorios m on m.codigo = d.padre cross join lateral (values (m.codigo), (m.padre)) z (zona) where d.nivel = 3),
  juntos as (
    select i.codigo as indicador, c.zona as territorio, max(u.periodo) as periodo, case i.agrega when 'suma' then sum(u.valor) else sum(u.valor * p.valor) / nullif(sum(p.valor), 0) end as valor
    from privado.indicadores i cross join cadena c
    left join u on u.indicador = i.codigo and u.territorio = c.distrito
    left join u p on p.indicador = i.peso and p.territorio = c.distrito
    where i.nivel = 3 and i.agrega is not null
    group by i.codigo, i.agrega, c.zona having count(u.valor) = count(*) and (i.agrega = 'suma' or count(p.valor) = count(*))),
  todo as (select indicador, territorio, periodo, valor from u union all select indicador, territorio, periodo, valor from juntos where valor is not null)
  select indicador, territorio, periodo, valor from todo
  union all
  select f.indicador, a.territorio, a.periodo, f.factor * a.valor / b.valor from privado.formulas f join todo a on a.indicador = f.arriba join todo b on b.indicador = f.abajo and b.territorio = a.territorio and b.valor > 0;
revoke all on privado.valores_vigentes from public;

drop function api.indicadores();
create function api.indicadores() returns table (codigo text, tema text, nombre text, unidad text, descripcion text, nivel smallint, decimales smallint, en_mapa boolean, calculado boolean,
  periodo smallint, niveles smallint[], fuente text, institucion text, enlace text, nota text)
language sql stable security definer set search_path = '' as $$
  select i.codigo, i.tema, i.nombre, i.unidad, i.descripcion, i.nivel, i.decimales, i.en_mapa, i.calculado, v.periodo, v.niveles, f.nombre, f.institucion, f.enlace, f.nota
  from privado.indicadores i join privado.fuentes f on f.codigo = i.fuente
  join (select x.indicador, max(x.periodo) as periodo, array_agg(distinct t.nivel order by t.nivel) as niveles
    from privado.valores_vigentes x join privado.territorios t on t.codigo = x.territorio group by 1) v on v.indicador = i.codigo
  where not i.auxiliar order by i.orden, i.codigo
$$;

create or replace function api.datos_mapa() returns jsonb language sql stable security definer set search_path = '' as $$
  with v as materialized (select v.indicador, v.territorio, round(v.valor, i.decimales) as valor, i.orden from privado.valores_vigentes v join privado.indicadores i on i.codigo = v.indicador where not i.auxiliar),
  i as (select distinct indicador, orden from v),
  t as (select distinct territorio from v),
  filas as (select t.territorio, jsonb_agg(v.valor order by i.orden, i.indicador) as valores from t cross join i left join v on v.territorio = t.territorio and v.indicador = i.indicador group by 1)
  select jsonb_build_object('indicadores', coalesce((select jsonb_agg(indicador order by orden, indicador) from i), '[]'), 'valores', coalesce((select jsonb_object_agg(territorio, valores) from filas), '{}'))
$$;

-- Los datos de un territorio junto al valor de la mitad de los territorios de su mismo nivel.
create or replace function api.contexto(p_territorio text) returns table (indicador text, valor numeric, mediana numeric)
language sql stable security definer set search_path = '' as $$
  with v as materialized (select x.indicador, x.territorio, x.valor from privado.valores_vigentes x join privado.territorios t on t.codigo = x.territorio
    where t.nivel = (select nivel from privado.territorios where codigo = p_territorio))
  select i.codigo, round(v.valor, i.decimales), round(m.mediana::numeric, i.decimales)
  from v join privado.indicadores i on i.codigo = v.indicador and not i.auxiliar
  join (select x.indicador, percentile_cont(0.5) within group (order by x.valor) as mediana from v x group by 1) m on m.indicador = v.indicador
  where v.territorio = p_territorio order by i.orden, i.codigo
$$;
revoke all on function api.indicadores(), api.datos_mapa(), api.contexto(text) from public;
