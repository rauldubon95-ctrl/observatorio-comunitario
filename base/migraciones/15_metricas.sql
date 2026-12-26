-- Cuántas visitas y descargas hay por día. Solo totales: ninguna fila habla de una persona ni de una visita,
-- y los totales no se relacionan entre sí. No se guarda dirección IP, dispositivo, ni qué territorio se miró.
create table privado.metricas (
  dia date not null,
  tipo text not null,
  detalle text not null,
  cantidad int not null check (cantidad between 1 and 100000000),
  primary key (dia, tipo, detalle)
);
alter table privado.metricas enable row level security;
revoke all on privado.metricas from public;

-- Lista cerrada de lo que se cuenta. Lo que no está aquí se ignora: nadie puede llenar la tabla con textos propios.
create function privado.se_cuenta(p_tipo text, p_detalle text) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_detalle = any (case p_tipo
    when 'visita' then '{sv,centroamerica,otro}'::text[]
    when 'origen' then '{directo,google,buscador,facebook,instagram,youtube,whatsapp,x,ia,rauldubon,otro}'
    when 'pagina' then '{mapa,publicacion,analisis,historia,acerca,privacidad,solicitud}'
    when 'descarga' then '{ficha_pdf,ficha_png,ficha_jpg,mapa_pdf,mapa_png,mapa_jpg,cuadro_pdf,cuadro_png,cuadro_jpg,hecho_pdf,hecho_png,hecho_jpg,casos_csv,historia_csv,datos_csv,datos_geojson}'
    when 'ia' then '{chatgpt,claude,gemini,perplexity,copilot,meta,mistral,apple,amazon,commoncrawl,otra}'
    when 'buscador' then '{google,bing,duckduckgo,yandex,otro}' end), false)
$$;

-- Solo la llama el servidor web, con lo que juntó en unos segundos: [["pagina","mapa",3], …].
create function puerta.contar(p_totales text) returns text language plpgsql security definer set search_path = '' set timezone = 'America/El_Salvador' as $$
begin
  if length(coalesce(p_totales, '')) > 8000 then return 'null'; end if;
  insert into privado.metricas as m (dia, tipo, detalle, cantidad)
  select current_date, x ->> 0, x ->> 1, sum(least((x ->> 2)::int, 5000))
  from jsonb_array_elements(p_totales::jsonb) x
  where privado.se_cuenta(x ->> 0, x ->> 1) and x ->> 2 ~ '^[1-9][0-9]{0,5}$' group by 2, 3
  on conflict (dia, tipo, detalle) do update set cantidad = least(m.cantidad + excluded.cantidad, 100000000);
  return 'null';
end $$;

-- Lo que ve la plataforma: los totales y el estado general. No incluye el contenido de ningún reporte.
create function api.metricas(p_dias int default 30) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_hoy date := current_date; v_desde date; v_dias int := least(greatest(coalesce(p_dias, 30), 7), 366);
begin
  perform privado.exigir_superadministrador();
  v_desde := v_hoy - (v_dias - 1);
  return jsonb_build_object('desde', v_desde, 'hasta', v_hoy, 'inicio', (select min(dia) from privado.metricas),
    'dias', coalesce((select jsonb_agg(to_jsonb(d) order by d.dia) from (
      select g::date as dia, coalesce(sum(m.cantidad) filter (where m.tipo = 'visita'), 0) as visitas, coalesce(sum(m.cantidad) filter (where m.tipo = 'pagina'), 0) as paginas,
        coalesce(sum(m.cantidad) filter (where m.tipo = 'descarga'), 0) as descargas, coalesce(sum(m.cantidad) filter (where m.tipo = 'ia'), 0) as ia
      from generate_series(v_desde, v_hoy, interval '1 day') g left join privado.metricas m on m.dia = g::date group by 1) d), '[]'),
    'totales', coalesce((select jsonb_agg(to_jsonb(t) order by t.tipo, t.actual desc, t.detalle) from (
      select tipo, detalle, coalesce(sum(cantidad) filter (where dia >= v_desde), 0) as actual, coalesce(sum(cantidad) filter (where dia < v_desde), 0) as anterior
      from privado.metricas where dia between v_desde - v_dias and v_hoy group by 1, 2) t), '[]'),
    'estado', jsonb_build_object(
      'organizaciones', (select count(*) from privado.organizaciones where activa),
      'levantamientos', (select count(*) from privado.levantamientos),
      'por_revisar', (select count(*) from privado.reportes where estado = 'recibido'),
      'publicados', (select count(*) from privado.publicaciones where visible),
      'noticias', (select count(*) from privado.casos_prensa where visible),
      'hechos', (select count(*) from privado.hechos where visible),
      'solicitudes', (select count(*) from privado.solicitudes where resuelta is null),
      'vence', (select min(vence) from privado.solicitudes where resuelta is null),
      'bytes', pg_database_size(current_database())));
end $$;

-- Cambiar la contraseña desde el panel. Pide la actual y un código nuevo del teléfono, y cierra las demás sesiones.
create function puerta.cambiar_clave(p_ficha text, p_llave text, p_actual text, p_nueva text, p_codigo text) returns text
language plpgsql security definer set search_path = '' set timezone = 'America/El_Salvador' as $$
declare u cuentas.usuarios; v_ahora bigint := floor(extract(epoch from clock_timestamp()) / 30); v_paso bigint;
begin
  perform cuentas.reconocer(p_ficha);
  perform privado.exigir_sesion();
  if cuentas.es_anonimo() or not cuentas.con_factor() then perform privado.fallar('Confirme su segundo factor para continuar.', 'falta_segundo_factor', 'PT403'); end if;
  if not puerta.intento(cuentas.yo()::text, 'cambiar_clave', 10, interval '15 minutes') then return puerta.negar('Demasiados intentos. Espere quince minutos.', 'limite'); end if;
  if coalesce(p_nueva, '') !~ '^[0-9a-f]{64}$' then return puerta.negar('Revise la contraseña nueva.'); end if;
  select * into u from cuentas.usuarios where id = cuentas.yo() for update;
  if extensions.crypt(coalesce(p_actual, ''), u.clave) is distinct from u.clave then return puerta.negar('La contraseña actual no es correcta.'); end if;
  if p_nueva = p_actual then return puerta.negar('La contraseña nueva es igual a la actual. Elija otra.'); end if;
  select n into v_paso from generate_series(v_ahora - 1, v_ahora + 1) n
  where n > u.factor_paso and cuentas.codigo_temporal(extensions.pgp_sym_decrypt_bytea(u.factor, p_llave), n) = p_codigo order by n limit 1;
  if v_paso is null then return puerta.negar('El código no es correcto o ya se usó. Espere el siguiente y escríbalo.'); end if;
  update cuentas.usuarios set clave = extensions.crypt(p_nueva, extensions.gen_salt('bf', 10)), factor_paso = v_paso where id = u.id;
  delete from cuentas.sesiones where usuario = u.id;
  delete from privado.uso where sujeto = md5(u.id::text)::uuid and accion = 'cambiar_clave';
  perform privado.registrar(null, 'cambiar_clave');
  return puerta.aceptar(cuentas.abrir_sesion(u.id, true));
end $$;

revoke all on function privado.se_cuenta(text, text), puerta.contar(text), api.metricas(int), puerta.cambiar_clave(text, text, text, text, text) from public;
grant execute on function puerta.contar(text), puerta.cambiar_clave(text, text, text, text, text) to puerta;
