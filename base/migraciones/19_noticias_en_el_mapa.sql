-- Dónde queda cada noticia. El punto es el centro del cantón, caserío o colonia que nombra la nota, o su escuela: nunca una vivienda.
-- Se guardan tres decimales a propósito, unos cien metros: dice la zona, no la puerta.
alter table privado.casos_prensa add column longitud numeric(6, 3) check (longitud between -93 and -77), add column latitud numeric(5, 3) check (latitud between 7 and 19),
  add constraint casos_prensa_punto_check check ((longitud is null) = (latitud is null));

create or replace function privado.revisar_caso_prensa() returns trigger language plpgsql set search_path = '' as $$
declare c privado.categorias; v_nivel smallint;
begin
  select * into c from privado.categorias where codigo = new.categoria;
  select nivel into v_nivel from privado.territorios where codigo = new.territorio;
  if v_nivel < 1 or v_nivel > c.detalle_maximo then perform privado.fallar('Este tema se publica como máximo a nivel de municipio.'); end if;
  if c.sensible and new.lugar <> '' then perform privado.fallar('En los temas sensibles no se escribe el lugar.'); end if;
  if c.sensible and new.longitud is not null then perform privado.fallar('En los temas sensibles no se marca ningún punto.'); end if;
  if new.longitud is not null and new.lugar = '' then perform privado.fallar('Para marcar un punto, escriba el cantón, caserío o colonia que menciona la nota.'); end if;
  perform privado.exigir_sin_datos_personales(new.resumen || ' ' || new.lugar);
  return new;
end $$;

drop function api.casos_prensa();
create function api.casos_prensa()
returns table (codigo text, categoria text, territorio text, nivel smallint, lugar text, publicado date, hogares text, resumen text, gestion text,
  medio text, titulo text, enlace text, consultado date, lon numeric, lat numeric)
language sql stable security definer set search_path = '' as $$
  select p.codigo, p.categoria, p.territorio, t.nivel, p.lugar, p.publicado, p.hogares, p.resumen, p.gestion, p.medio, p.titulo, p.enlace, p.consultado, p.longitud, p.latitud
  from privado.casos_prensa p join privado.territorios t on t.codigo = p.territorio
  where p.visible order by p.publicado desc, p.codigo limit 5000
$$;
revoke all on function api.casos_prensa() from public;

create or replace function api.guardar_prensa(p jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare v_codigo text := nullif(p ->> 'codigo', ''); v_lugar text := trim(coalesce(p ->> 'lugar', ''));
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
      and lugar = v_lugar and codigo is distinct from v_codigo) then
    perform privado.fallar('Esa noticia ya está registrada con ese tema y ese lugar.');
  end if;
  if v_codigo is null then
    insert into privado.casos_prensa (categoria, territorio, lugar, longitud, latitud, hogares, resumen, gestion, medio, titulo, enlace, publicado, consultado, visible)
    values (p ->> 'categoria', p ->> 'territorio', v_lugar, (p ->> 'longitud')::numeric, (p ->> 'latitud')::numeric, coalesce(p ->> 'hogares', 'no_se'), trim(p ->> 'resumen'), coalesce(p ->> 'gestion', 'sin_gestion'),
      trim(p ->> 'medio'), trim(p ->> 'titulo'), trim(p ->> 'enlace'), (p ->> 'publicado')::date, current_date, coalesce((p ->> 'visible')::boolean, false))
    returning codigo into v_codigo;
  else
    update privado.casos_prensa set categoria = p ->> 'categoria',
      -- Si no se dice nada del punto, se conserva; pero solo mientras la noticia siga en el mismo lugar.
      longitud = case when p ? 'longitud' then (p ->> 'longitud')::numeric when (territorio, lugar) is not distinct from (p ->> 'territorio', v_lugar) then longitud end,
      latitud = case when p ? 'longitud' then (p ->> 'latitud')::numeric when (territorio, lugar) is not distinct from (p ->> 'territorio', v_lugar) then latitud end,
      territorio = p ->> 'territorio', lugar = v_lugar, hogares = coalesce(p ->> 'hogares', 'no_se'),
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
