-- Observatorio Comunitario: estructura.
-- Regla de diseño: el esquema «privado» no se expone por la API. Todo acceso pasa por
-- funciones del esquema «api», que revisan permisos una por una.

create extension if not exists pgcrypto with schema extensions;

create schema privado;
create schema api;

comment on schema privado is 'Tablas internas. Nunca debe aparecer en la lista de esquemas expuestos.';
comment on schema api is 'Única puerta de entrada: solo funciones, sin tablas.';

create type privado.rol as enum ('administrador', 'moderador', 'recolector');
create type privado.estado_reporte as enum ('recibido', 'devuelto', 'publicado', 'rechazado', 'retirado');

-- Territorio de cualquier país: cada fila apunta a su nivel superior.
create table privado.territorios (
  codigo text primary key check (codigo ~ '^[A-Z0-9-]{2,80}$'),
  pais   text not null check (pais ~ '^[A-Z]{2}$'),
  nombre text not null check (length(nombre) between 2 and 80),
  nivel  smallint not null check (nivel between 0 and 3),
  padre  text references privado.territorios (codigo),
  check ((nivel = 0) = (padre is null))
);
create index on privado.territorios (padre);

create table privado.categorias (
  codigo text primary key check (codigo ~ '^[a-z_]{3,40}$'),
  nombre text not null,
  ayuda  text not null,
  orden  smallint not null,
  -- Sensible: no guarda ubicación ni foto, exige dos revisiones y se publica con menos detalle.
  sensible boolean not null default false,
  detalle_maximo smallint not null default 3 check (detalle_maximo between 1 and 3),
  revisiones_requeridas smallint not null default 1 check (revisiones_requeridas between 1 and 3),
  activa boolean not null default true,
  check (not sensible or (detalle_maximo <= 2 and revisiones_requeridas >= 2))
);

create table privado.organizaciones (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique check (length(nombre) between 3 and 120),
  tipo text not null check (tipo in ('ong', 'adesco', 'universidad', 'otra')),
  correo text not null check (correo ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(correo) <= 160),
  activa boolean not null default true,
  creada date not null default current_date
);

-- Quienes administran la plataforma. No pertenecen a ninguna organización y no ven reportes sin publicar.
create table privado.superadministradores (
  usuario uuid primary key references auth.users (id) on delete cascade,
  creado date not null default current_date
);

-- Solo administradores y moderadores dan su nombre. Quien recolecta nunca aparece aquí.
create table privado.personal (
  usuario uuid primary key references auth.users (id) on delete cascade,
  nombre text not null check (length(nombre) between 3 and 120),
  cargo text check (length(cargo) <= 120)
);

create table privado.membresias (
  id uuid primary key default gen_random_uuid(),
  usuario uuid not null references auth.users (id) on delete cascade,
  organizacion uuid not null references privado.organizaciones (id) on delete cascade,
  rol privado.rol not null,
  etiqueta text not null check (length(etiqueta) between 1 and 60),
  activa boolean not null default true,
  creada date not null default current_date,
  unique (usuario, organizacion)
);
create index on privado.membresias (organizacion);

create table privado.invitaciones (
  id uuid primary key default gen_random_uuid(),
  organizacion uuid not null references privado.organizaciones (id) on delete cascade,
  rol privado.rol not null,
  etiqueta text not null check (length(etiqueta) between 1 and 60),
  huella bytea not null unique,          -- solo se guarda la huella del código
  vence timestamptz not null,
  usada boolean not null default false,
  revocada boolean not null default false,
  creada_por uuid references auth.users (id) on delete set null
);
create index on privado.invitaciones (organizacion);
create index on privado.invitaciones (creada_por);

create table privado.levantamientos (
  id uuid primary key default gen_random_uuid(),
  organizacion uuid not null references privado.organizaciones (id) on delete cascade,
  nombre text not null check (length(nombre) between 3 and 120),
  descripcion text not null default '' check (length(descripcion) <= 600),
  categorias text[] not null check (cardinality(categorias) between 1 and 30),
  preguntas jsonb not null default '[]' check (jsonb_typeof(preguntas) = 'array'),
  activo boolean not null default true,
  creado date not null default current_date
);
create index on privado.levantamientos (organizacion);

-- Sin filas: el levantamiento está abierto a todo recolector de la organización.
create table privado.asignaciones (
  levantamiento uuid not null references privado.levantamientos (id) on delete cascade,
  membresia uuid not null references privado.membresias (id) on delete cascade,
  primary key (levantamiento, membresia)
);
create index on privado.asignaciones (membresia);

-- No hay columna de autor, ni hora: solo la fecha. El teléfono conserva un folio secreto
-- y aquí se guarda su huella, que basta para consultar el estado o corregir.
create table privado.reportes (
  id uuid primary key default gen_random_uuid(),
  organizacion uuid not null references privado.organizaciones (id) on delete cascade,
  levantamiento uuid not null references privado.levantamientos (id) on delete cascade,
  categoria text not null references privado.categorias (codigo),
  territorio text not null references privado.territorios (codigo),
  desde text not null check (desde in ('menos_1_mes', '1_a_6_meses', '6_a_12_meses', 'mas_1_anio', 'no_se')),
  hogares text not null check (hogares in ('1_a_10', '11_a_50', '51_a_200', 'mas_200', 'no_se')),
  gestion_previa text not null check (gestion_previa in ('si', 'no', 'no_se')),
  descripcion text not null check (length(descripcion) between 20 and 1500),
  respuestas jsonb not null default '{}' check (jsonb_typeof(respuestas) = 'object'),
  latitud numeric(7, 4) check (latitud between -90 and 90),
  longitud numeric(8, 4) check (longitud between -180 and 180),
  foto bytea check (octet_length(foto) <= 350000),
  estado privado.estado_reporte not null default 'recibido',
  ronda smallint not null default 1,
  nota text check (length(nota) <= 600),
  propuesta_resumen text check (length(propuesta_resumen) between 20 and 600),
  propuesta_territorio text references privado.territorios (codigo),
  huella_folio bytea not null unique,
  aviso text not null,
  recibido date not null default current_date,
  cerrado date,
  check ((latitud is null) = (longitud is null))
);
create index on privado.reportes (organizacion, estado, recibido);
create index on privado.reportes (levantamiento);
create index on privado.reportes (categoria);
create index on privado.reportes (territorio);
create index on privado.reportes (propuesta_territorio);

create table privado.revisiones (
  id bigint generated always as identity primary key,
  reporte uuid not null references privado.reportes (id) on delete cascade,
  ronda smallint not null,
  revisor uuid references auth.users (id) on delete set null,
  decision text not null check (decision in ('aprueba', 'devuelve', 'rechaza')),
  nota text check (length(nota) <= 600),
  fecha timestamptz not null default now()
);
create unique index on privado.revisiones (reporte, ronda, revisor);
create index on privado.revisiones (revisor);

create table privado.publicaciones (
  codigo text primary key check (codigo ~ '^OBS-[0-9A-Z]{8}$'),
  reporte uuid not null unique references privado.reportes (id) on delete cascade,
  categoria text not null references privado.categorias (codigo),
  territorio text not null references privado.territorios (codigo),
  periodo date not null,
  hogares text not null,
  resumen text not null check (length(resumen) between 20 and 600),
  visible boolean not null default true
);
create index on privado.publicaciones (categoria);
create index on privado.publicaciones (territorio);

create table privado.gestiones (
  id bigint generated always as identity primary key,
  publicacion text not null references privado.publicaciones (codigo) on delete cascade,
  institucion text not null check (length(institucion) between 3 and 160),
  fecha date not null check (fecha >= date '2000-01-01'),
  resultado text not null check (resultado in ('enviada', 'respondida', 'en_solucion', 'resuelta', 'negada')),
  nota text not null default '' check (length(nota) <= 400)
);
create index on privado.gestiones (publicacion);

create table privado.solicitudes (
  id uuid primary key default gen_random_uuid(),
  publicacion text,
  tipo text not null check (tipo in ('retiro', 'correccion', 'acceso', 'otra')),
  mensaje text not null check (length(mensaje) between 10 and 1500),
  contacto text check (length(contacto) <= 160),
  recibida date not null default current_date,
  vence date not null,
  resuelta date,
  resolucion text check (length(resolucion) <= 1500)
);

-- Solo registra acciones de personal identificado, nunca de quien recolecta.
create table privado.bitacora (
  id bigint generated always as identity primary key,
  fecha timestamptz not null default now(),
  actor uuid,
  organizacion uuid,
  accion text not null,
  objeto text,
  detalle jsonb not null default '{}'
);
create index on privado.bitacora (organizacion, id desc);

-- Contadores para frenar abusos. Se borran al día siguiente.
create table privado.uso (
  sujeto uuid not null,
  accion text not null,
  ventana timestamptz not null,
  veces int not null default 0,
  primary key (sujeto, accion, ventana)
);

create table privado.mantenimientos (
  unico boolean primary key default true check (unico),
  ultimo timestamptz not null default '2000-01-01'
);
insert into privado.mantenimientos default values;

-- Segunda barrera: aunque alguien otorgara permisos por error, RLS sin políticas niega todo.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'privado' loop
    execute format('alter table privado.%I enable row level security', t.tablename);
  end loop;
end $$;

insert into privado.categorias (codigo, nombre, ayuda, orden, sensible, detalle_maximo, revisiones_requeridas) values
  ('agua', 'Agua y saneamiento', 'Falta de agua, mala calidad, fugas, aguas negras o letrinas.', 1, false, 3, 1),
  ('caminos', 'Calles, puentes y transporte', 'Caminos dañados, puentes en riesgo o falta de transporte.', 2, false, 3, 1),
  ('energia', 'Energía y alumbrado', 'Zonas sin energía, apagones frecuentes o calles sin luz.', 3, false, 3, 1),
  ('desechos', 'Basura y desechos', 'Botaderos, falta de recolección o quema de basura.', 4, false, 3, 1),
  ('salud', 'Infraestructura de salud', 'Unidades de salud cerradas, dañadas o sin insumos.', 5, false, 3, 1),
  ('educacion', 'Infraestructura educativa', 'Escuelas dañadas, sin servicios o sin acceso.', 6, false, 3, 1),
  ('riesgos', 'Riesgos y desastres', 'Inundaciones, deslizamientos, sequía o marejadas.', 7, false, 3, 1),
  ('espacios', 'Espacios comunitarios', 'Canchas, parques o casas comunales dañadas o cerradas.', 8, false, 3, 1),
  ('tierra', 'Conflicto de tierra o desalojo', 'Describa la situación y a cuántos hogares afecta. No escriba nombres ni señale a nadie.', 9, true, 2, 2),
  ('ambiental', 'Conflicto ambiental', 'Tala, contaminación, minería o proyectos que afectan a la comunidad. No señale a personas.', 10, true, 2, 2),
  ('convivencia', 'Seguridad y convivencia', 'Describa cómo se vive el problema en la comunidad. No es una denuncia: no nombre personas, grupos ni autoridades.', 11, true, 2, 2);
