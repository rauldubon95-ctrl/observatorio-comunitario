-- Cada cuánto llega el agua, producción agrícola, y fórmulas en una tabla: agregar un cálculo es agregar una fila.
update privado.fuentes set enlace = 'https://poblacion.bcr.gob.sv/pages/teg-base-de-datos-y-tabulados', consultado = '2026-12-25',
  nota = 'Tabulados oficiales por distrito. Los 262 distritos suman 5,922,921 personas. El total nacional es 6,029,976: el Banco registra a las otras 107,055 como «No especificado», sin distrito.'
where codigo = 'censo_2024';
update privado.fuentes set nota = 'Tabulados oficiales por departamento. Granos básicos: mayo de 2024 a abril de 2025. Café: octubre de 2023 a septiembre de 2024. Quien siembra en dos departamentos se cuenta en ambos.'
where codigo = 'agro_2025';

insert into privado.indicadores (codigo, tema, nombre, unidad, descripcion, nivel, decimales, fuente, orden, en_mapa, calculado) values
  ('agua_diaria', 'Agua y saneamiento', 'Viviendas que reciben agua todos los días', '% de viviendas con suministro', 'Reciben agua a diario, aunque sea pocas horas. Cuenta las que se abastecen por cañería, chorro público, vecino o pipa; no las que usan pozo, río o lluvia.', 3, 1, 'censo_2024', 23, true, false),
  ('agua_escasa', 'Agua y saneamiento', 'Viviendas que reciben agua cada tres días o menos', '% de viviendas con suministro', 'Reciben agua cada tres días, una vez a la semana o de vez en cuando. Cuenta las que se abastecen por cañería, chorro público, vecino o pipa.', 3, 1, 'censo_2024', 24, true, false),
  ('maiz_qq', 'Producción', 'Producción de maíz', 'quintales', 'Quintales cosechados, entre grano y semilla.', 1, 0, 'agro_2025', 62, false, false),
  ('maiz_mz', 'Producción', 'Área cosechada de maíz', 'manzanas', 'Manzanas cosechadas, para grano y semilla.', 1, 0, 'agro_2025', 63, false, false),
  ('maiz_km2', 'Producción', 'Producción de maíz según el tamaño del departamento', 'quintales por km²', 'Muestra dónde se concentra la producción. Se calcula con los quintales cosechados y la superficie.', 1, 0, 'agro_2025', 64, true, true),
  ('rendimiento_maiz', 'Producción', 'Rendimiento del maíz', 'quintales por manzana', 'Se calcula con los quintales y las manzanas cosechadas.', 1, 1, 'agro_2025', 65, true, true),
  ('frijol_qq', 'Producción', 'Producción de frijol', 'quintales', 'Quintales cosechados, entre grano y semilla.', 1, 0, 'agro_2025', 66, false, false),
  ('frijol_mz', 'Producción', 'Área cosechada de frijol', 'manzanas', 'Manzanas cosechadas, para grano y semilla.', 1, 0, 'agro_2025', 67, false, false),
  ('frijol_km2', 'Producción', 'Producción de frijol según el tamaño del departamento', 'quintales por km²', 'Muestra dónde se concentra la producción. Se calcula con los quintales cosechados y la superficie.', 1, 0, 'agro_2025', 68, true, true),
  ('rendimiento_frijol', 'Producción', 'Rendimiento del frijol', 'quintales por manzana', 'Se calcula con los quintales y las manzanas cosechadas.', 1, 1, 'agro_2025', 69, true, true),
  ('cafe_mz', 'Producción', 'Área cultivada de café', 'manzanas', 'Manzanas cultivadas, con plantas en producción y nuevas.', 1, 0, 'agro_2025', 70, false, false);

-- Resultado = factor × arriba / abajo, en el mismo territorio. La población y la superficie de un departamento son la suma de sus distritos.
create table privado.formulas (
  indicador text primary key references privado.indicadores (codigo) on delete cascade,
  arriba text not null references privado.indicadores (codigo),
  abajo text not null references privado.indicadores (codigo),
  factor numeric not null default 1 check (factor > 0)
);
create index on privado.formulas (arriba);
create index on privado.formulas (abajo);
alter table privado.formulas enable row level security;
insert into privado.formulas (indicador, arriba, abajo, factor) values
  ('densidad', 'poblacion', 'area_km2', 1), ('maiz_por_mil', 'productores_maiz', 'poblacion', 1000), ('maiz_km2', 'maiz_qq', 'area_km2', 1), ('frijol_km2', 'frijol_qq', 'area_km2', 1),
  ('rendimiento_maiz', 'maiz_qq', 'maiz_mz', 1), ('rendimiento_frijol', 'frijol_qq', 'frijol_mz', 1);

create or replace view privado.valores_vigentes with (security_invoker = true) as
  with u as (select distinct on (indicador, territorio) indicador, territorio, periodo, valor from privado.valores order by indicador, territorio, periodo desc),
  partes as (
    select indicador, territorio, valor from u
    union all
    select u.indicador, m.padre, sum(u.valor) from u join privado.territorios d on d.codigo = u.territorio join privado.territorios m on m.codigo = d.padre
    where u.indicador in ('poblacion', 'area_km2') group by 1, 2)
  select indicador, territorio, periodo, valor from u
  union all
  select f.indicador, a.territorio, a.periodo, f.factor * a.valor / b.valor from privado.formulas f join u a on a.indicador = f.arriba join partes b on b.indicador = f.abajo and b.territorio = a.territorio and b.valor > 0;

revoke all on privado.formulas, privado.valores_vigentes from public;
