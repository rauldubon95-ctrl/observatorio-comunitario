-- Puerta de entrada. Cada función se ejecuta con los permisos del dueño y por eso
-- lo primero que hace es comprobar quién llama.

------------------------------------------------------------------ público

create function api.categorias() returns table (codigo text, nombre text, ayuda text, sensible boolean)
language sql stable security definer set search_path = '' as
$$ select codigo, nombre, ayuda, sensible from privado.categorias where activa order by orden $$;

-- Si una zona tiene menos publicaciones que el mínimo, se muestra la zona mayor que la contiene.
create function api.mapa_publico()
returns table (codigo text, categoria text, territorio text, nivel smallint, periodo date, hogares text, resumen text, gestion text)
language sql stable security definer set search_path = '' as $$
  with visibles as (
    select p.*, privado.ruta(p.territorio) as ruta from privado.publicaciones p where p.visible
  ), conteo as (
    select zona, count(*) as n from visibles v, unnest(v.ruta) as zona group by zona
  )
  select v.codigo, v.categoria, z.codigo, z.nivel, v.periodo, v.hogares, v.resumen,
    coalesce((select g.resultado from privado.gestiones g where g.publicacion = v.codigo order by g.fecha desc, g.id desc limit 1), 'sin_gestion')
  from visibles v
  cross join lateral (
    select t.codigo, t.nivel from privado.territorios t
    where t.codigo = any (v.ruta) and t.nivel >= 1
      and (t.nivel = 1 or (select n from conteo c where c.zona = t.codigo) >= privado.minimo_por_zona())
    order by t.nivel desc limit 1
  ) z
  order by v.periodo desc, v.codigo
  limit 5000
$$;

create function api.gestiones_publicas(p_codigo text)
returns table (institucion text, fecha date, resultado text, nota text)
language sql stable security definer set search_path = '' as $$
  select g.institucion, g.fecha, g.resultado, g.nota from privado.gestiones g
  join privado.publicaciones p on p.codigo = g.publicacion and p.visible
  where g.publicacion = p_codigo order by g.fecha desc, g.id desc
$$;

create function api.enviar_solicitud(p_tipo text, p_mensaje text, p_publicacion text default null, p_contacto text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_vence date := privado.dias_habiles_despues(current_date, 20);
begin
  perform privado.limitar('00000000-0000-0000-0000-000000000000', 'solicitud', 40, interval '1 day');
  if coalesce(p_tipo, '') not in ('retiro', 'correccion', 'acceso', 'otra') or length(coalesce(trim(p_mensaje), '')) not between 10 and 1500
     or length(coalesce(p_contacto, '')) > 160 then
    perform privado.fallar('Elija un tipo y explique su solicitud en al menos 10 letras.');
  end if;
  if p_publicacion is not null and not exists (select 1 from privado.publicaciones where codigo = upper(trim(p_publicacion))) then
    perform privado.fallar('No existe una publicación con ese código.');
  end if;
  insert into privado.solicitudes (tipo, mensaje, publicacion, contacto, vence)
  values (p_tipo, trim(p_mensaje), upper(trim(p_publicacion)), nullif(trim(p_contacto), ''), v_vence);
  return jsonb_build_object('vence', v_vence);
end $$;

-- Lo llama una tarea diaria: mantiene activo el proyecto gratuito y ejecuta la limpieza.
create function api.latido() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform privado.mantenimiento();
  return jsonb_build_object('ok', true);
end $$;

------------------------------------------------------------------ sesión e invitaciones

create function api.mi_sesion() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := privado.exigir_sesion();
begin
  return jsonb_build_object(
    'anonimo', privado.es_anonimo(),
    'segundo_factor', privado.tiene_segundo_factor(),
    'superadministrador', exists (select 1 from privado.superadministradores where usuario = v),
    'membresias', coalesce((
      select jsonb_agg(jsonb_build_object('organizacion', o.id, 'nombre', o.nombre, 'rol', m.rol) order by o.nombre)
      from privado.membresias m join privado.organizaciones o on o.id = m.organizacion
      where m.usuario = v and m.activa and o.activa), '[]'));
end $$;

-- Un código equivocado se responde sin lanzar error, para que el contador de intentos sí quede guardado.
create function api.canjear_invitacion(p_codigo text, p_nombre text default null, p_cargo text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := privado.exigir_sesion(); i privado.invitaciones; v_anonimo boolean := privado.es_anonimo();
begin
  perform privado.limitar(v, 'canjear', 10, interval '1 hour');
  select inv.* into i from privado.invitaciones inv join privado.organizaciones o on o.id = inv.organizacion and o.activa
  where inv.huella = privado.huella(coalesce(p_codigo, '')) and not inv.usada and not inv.revocada and inv.vence > now()
  for update of inv;
  if i.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'El código no es válido, ya se usó o venció. Pida uno nuevo a su organización.');
  end if;
  if (i.rol = 'recolector') <> v_anonimo then
    return jsonb_build_object('ok', false, 'motivo', case when v_anonimo
      then 'Este código es para personal de la organización. Úselo en la entrada de organizaciones.'
      else 'Este código es para recolectar. Úselo en la pantalla de recolección.' end);
  end if;
  if exists (select 1 from privado.membresias where usuario = v and organizacion = i.organizacion) then
    return jsonb_build_object('ok', false, 'motivo', 'Esta cuenta ya pertenece a la organización.');
  end if;
  if i.rol <> 'recolector' then
    if length(coalesce(trim(p_nombre), '')) not between 3 and 120 then
      return jsonb_build_object('ok', false, 'motivo', 'Escriba su nombre: el personal de la organización se identifica.');
    end if;
    insert into privado.personal (usuario, nombre, cargo) values (v, trim(p_nombre), nullif(trim(left(p_cargo, 120)), ''))
    on conflict (usuario) do update set nombre = excluded.nombre, cargo = excluded.cargo;
  end if;
  insert into privado.membresias (usuario, organizacion, rol, etiqueta) values (v, i.organizacion, i.rol, i.etiqueta);
  update privado.invitaciones set usada = true where id = i.id;
  if i.rol <> 'recolector' then perform privado.registrar(i.organizacion, 'entrar_a_organizacion', i.rol::text); end if;
  return jsonb_build_object('ok', true, 'rol', i.rol, 'organizacion', (select nombre from privado.organizaciones where id = i.organizacion));
end $$;

------------------------------------------------------------------ recolección

create function api.mi_trabajo() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := privado.exigir_sesion();
begin
  return jsonb_build_object('aviso', privado.aviso_vigente(), 'levantamientos', coalesce((
    select jsonb_agg(jsonb_build_object('id', l.id, 'nombre', l.nombre, 'descripcion', l.descripcion, 'organizacion', o.nombre,
      'preguntas', l.preguntas, 'categorias', (
        select jsonb_agg(jsonb_build_object('codigo', c.codigo, 'nombre', c.nombre, 'ayuda', c.ayuda, 'sensible', c.sensible) order by c.orden)
        from privado.categorias c where c.codigo = any (l.categorias) and c.activa)) order by l.nombre)
    from privado.membresias m
    join privado.organizaciones o on o.id = m.organizacion and o.activa
    join privado.levantamientos l on l.organizacion = o.id and l.activo
    where m.usuario = v and m.activa and m.rol = 'recolector'
      and (not exists (select 1 from privado.asignaciones a where a.levantamiento = l.id)
        or exists (select 1 from privado.asignaciones a where a.levantamiento = l.id and a.membresia = m.id))), '[]'));
end $$;

-- Comprueba y prepara los campos comunes de un reporte nuevo o corregido.
create function privado.preparar_reporte(p jsonb, p_levantamiento uuid) returns privado.reportes
language plpgsql set search_path = '' as $$
declare r privado.reportes; l privado.levantamientos; c privado.categorias;
begin
  select * into l from privado.levantamientos where id = p_levantamiento;
  select * into c from privado.categorias where codigo = p ->> 'categoria' and activa;
  if c.codigo is null or not c.codigo = any (l.categorias) then perform privado.fallar('Elija una categoría de este levantamiento.'); end if;
  if not exists (select 1 from privado.territorios where codigo = p ->> 'territorio' and nivel >= 2) then
    perform privado.fallar('Elija el municipio o distrito.');
  end if;
  if coalesce(p ->> 'desde', '') not in ('menos_1_mes', '1_a_6_meses', '6_a_12_meses', 'mas_1_anio', 'no_se')
     or coalesce(p ->> 'hogares', '') not in ('1_a_10', '11_a_50', '51_a_200', 'mas_200', 'no_se')
     or coalesce(p ->> 'gestion_previa', '') not in ('si', 'no', 'no_se') then
    perform privado.fallar('Complete desde cuándo ocurre, cuántos hogares afecta y si ya se gestionó.');
  end if;
  if length(coalesce(trim(p ->> 'descripcion'), '')) not between 20 and 1500 then
    perform privado.fallar('La descripción debe tener entre 20 y 1,500 letras.');
  end if;
  perform privado.exigir_sin_datos_personales(p ->> 'descripcion');
  if coalesce(p ->> 'aviso', '') <> privado.aviso_vigente() then
    perform privado.fallar('Lea y acepte el aviso de privacidad vigente antes de enviar.', 'aviso');
  end if;
  r.organizacion := l.organizacion; r.levantamiento := l.id; r.categoria := c.codigo; r.territorio := p ->> 'territorio';
  r.desde := p ->> 'desde'; r.hogares := p ->> 'hogares'; r.gestion_previa := p ->> 'gestion_previa';
  r.descripcion := trim(p ->> 'descripcion'); r.respuestas := privado.validar_respuestas(l.preguntas, p -> 'respuestas');
  r.aviso := p ->> 'aviso';
  if not c.sensible then
    r.foto := privado.leer_foto(p ->> 'foto');
    if r.foto is not null then perform privado.exigir_espacio_para_foto(); end if;
    if p ->> 'latitud' is not null and p ->> 'longitud' is not null then
      if (p ->> 'latitud') !~ '^-?\d{1,2}(\.\d+)?$' or (p ->> 'longitud') !~ '^-?\d{1,3}(\.\d+)?$' then
        perform privado.fallar('La ubicación no es válida.');
      end if;
      -- Cuatro decimales: alrededor de 11 metros. Más precisión no hace falta.
      r.latitud := round((p ->> 'latitud')::numeric, 4); r.longitud := round((p ->> 'longitud')::numeric, 4);
    end if;
  end if;
  return r;
end $$;

create function api.enviar_reporte(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := privado.exigir_sesion(); r privado.reportes; v_levantamiento uuid; v_folio bytea;
begin
  if coalesce(p ->> 'folio', '') !~ '^[0-9A-HJKMNP-TV-Z]{26}$' then perform privado.fallar('El folio no es válido.'); end if;
  begin v_levantamiento := (p ->> 'levantamiento')::uuid; exception when others then v_levantamiento := null; end;
  if not exists (
    select 1 from privado.membresias m join privado.organizaciones o on o.id = m.organizacion and o.activa
    join privado.levantamientos l on l.organizacion = o.id and l.activo
    where m.usuario = v and m.activa and m.rol = 'recolector' and l.id = v_levantamiento
      and (not exists (select 1 from privado.asignaciones a where a.levantamiento = l.id)
        or exists (select 1 from privado.asignaciones a where a.levantamiento = l.id and a.membresia = m.id))
  ) then
    perform privado.fallar('Ya no tiene acceso a este levantamiento. Consulte a su organización.', 'sin_permiso', 'PT403');
  end if;
  v_folio := privado.huella(p ->> 'folio');
  -- Si la señal se cortó después de guardar, el segundo envío no crea otro reporte.
  if exists (select 1 from privado.reportes where huella_folio = v_folio) then
    return jsonb_build_object('ok', true, 'repetido', true);
  end if;
  perform privado.limitar(v, 'enviar', 30, interval '1 hour');
  r := privado.preparar_reporte(p, v_levantamiento);
  insert into privado.reportes (organizacion, levantamiento, categoria, territorio, desde, hogares, gestion_previa, descripcion,
    respuestas, latitud, longitud, foto, huella_folio, aviso)
  values (r.organizacion, r.levantamiento, r.categoria, r.territorio, r.desde, r.hogares, r.gestion_previa, r.descripcion,
    r.respuestas, r.latitud, r.longitud, r.foto, v_folio, r.aviso);
  return jsonb_build_object('ok', true, 'repetido', false);
end $$;

create function api.consultar_folios(p_folios text[])
returns table (folio text, estado text, nota text, codigo_publico text)
language plpgsql security definer set search_path = '' as $$
declare v uuid := privado.exigir_sesion();
begin
  perform privado.limitar(v, 'consultar', 120, interval '1 hour');
  if cardinality(p_folios) > 100 then perform privado.fallar('Consulte hasta 100 folios a la vez.'); end if;
  return query select f, r.estado::text, case when r.estado in ('devuelto', 'rechazado') then r.nota end, p.codigo
  from unnest(p_folios) f join privado.reportes r on r.huella_folio = privado.huella(f)
  left join privado.publicaciones p on p.reporte = r.id and p.visible;
end $$;

-- El teléfono borra el contenido después de enviarlo. Si se lo devuelven, el folio permite recuperarlo para corregir.
create function api.recuperar_devuelto(p_folio text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := privado.exigir_sesion(); r privado.reportes;
begin
  perform privado.limitar(v, 'consultar', 120, interval '1 hour');
  select * into r from privado.reportes where huella_folio = privado.huella(coalesce(p_folio, '')) and estado = 'devuelto';
  if r.id is null then perform privado.fallar('Ese reporte no está esperando correcciones.'); end if;
  return jsonb_build_object('levantamiento', r.levantamiento, 'categoria', r.categoria, 'territorio', r.territorio, 'desde', r.desde,
    'hogares', r.hogares, 'gestion_previa', r.gestion_previa, 'descripcion', r.descripcion, 'respuestas', r.respuestas, 'nota', r.nota);
end $$;

create function api.corregir_reporte(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := privado.exigir_sesion(); a privado.reportes; r privado.reportes;
begin
  perform privado.limitar(v, 'enviar', 30, interval '1 hour');
  select * into a from privado.reportes where huella_folio = privado.huella(coalesce(p ->> 'folio', '')) and estado = 'devuelto' for update;
  if a.id is null then perform privado.fallar('Ese reporte no está esperando correcciones.'); end if;
  if not exists (select 1 from privado.membresias m where m.usuario = v and m.organizacion = a.organizacion and m.activa and m.rol = 'recolector') then
    perform privado.fallar('No tiene permiso para esta acción.', 'sin_permiso', 'PT403');
  end if;
  r := privado.preparar_reporte(p, a.levantamiento);
  update privado.reportes set categoria = r.categoria, territorio = r.territorio, desde = r.desde, hogares = r.hogares,
    gestion_previa = r.gestion_previa, descripcion = r.descripcion, respuestas = r.respuestas, latitud = r.latitud, longitud = r.longitud,
    foto = r.foto, aviso = r.aviso, estado = 'recibido', ronda = a.ronda + 1, nota = null, propuesta_resumen = null, propuesta_territorio = null
  where id = a.id;
  return jsonb_build_object('ok', true);
end $$;

------------------------------------------------------------------ moderación

create function api.bandeja(p_organizacion uuid, p_estado text default 'recibido')
returns table (id uuid, categoria text, sensible boolean, territorio text, recibido date, hogares text, extracto text,
  con_foto boolean, aprobaciones int, requeridas int, revisado_por_mi boolean, codigo text)
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := privado.exigir_personal(p_organizacion, '{administrador,moderador}');
begin
  return query select r.id, r.categoria, c.sensible, r.territorio, r.recibido, r.hogares, left(r.descripcion, 160), r.foto is not null,
    (select count(*)::int from privado.revisiones x where x.reporte = r.id and x.ronda = r.ronda and x.decision = 'aprueba'),
    c.revisiones_requeridas::int,
    exists (select 1 from privado.revisiones x where x.reporte = r.id and x.ronda = r.ronda and x.revisor = v), p.codigo
  from privado.reportes r join privado.categorias c on c.codigo = r.categoria left join privado.publicaciones p on p.reporte = r.id
  where r.organizacion = p_organizacion and r.estado::text = p_estado order by r.recibido, r.id limit 500;
end $$;

create function privado.reporte_para_revisar(p_id uuid) returns privado.reportes
language plpgsql set search_path = '' as $$
declare r privado.reportes;
begin
  select * into r from privado.reportes where id = p_id for update;
  if r.id is null then
    perform privado.exigir_sesion();
    perform privado.fallar('No tiene permiso para esta acción.', 'sin_permiso', 'PT403');
  end if;
  perform privado.exigir_personal(r.organizacion, '{administrador,moderador}');
  return r;
end $$;

create function api.ver_reporte(p_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r privado.reportes := privado.reporte_para_revisar(p_id); c privado.categorias;
begin
  select * into c from privado.categorias where codigo = r.categoria;
  perform privado.registrar(r.organizacion, 'ver_reporte', r.id::text);
  return (to_jsonb(r) - 'foto' - 'huella_folio' - 'organizacion' - 'aviso') || jsonb_build_object(
    'foto', translate(encode(r.foto, 'base64'), E'\n', ''), 'sensible', c.sensible, 'detalle_maximo', c.detalle_maximo, 'requeridas', c.revisiones_requeridas,
    'levantamiento', (select nombre from privado.levantamientos where id = r.levantamiento),
    'preguntas', (select preguntas from privado.levantamientos where id = r.levantamiento),
    'codigo', (select codigo from privado.publicaciones where reporte = r.id),
    'revisiones', coalesce((select jsonb_agg(jsonb_build_object('nombre', coalesce(pe.nombre, 'Cuenta eliminada'), 'decision', x.decision,
        'nota', x.nota, 'ronda', x.ronda, 'mia', x.revisor = auth.uid()) order by x.id)
      from privado.revisiones x left join privado.personal pe on pe.usuario = x.revisor where x.reporte = r.id), '[]'));
end $$;

create function api.aprobar_reporte(p_id uuid, p_resumen text, p_territorio text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r privado.reportes := privado.reporte_para_revisar(p_id); c privado.categorias; v_nivel smallint; v_n int; v_codigo text;
begin
  if r.estado <> 'recibido' then perform privado.fallar('Este reporte ya no está pendiente.'); end if;
  select * into c from privado.categorias where codigo = r.categoria;
  p_resumen := trim(coalesce(p_resumen, ''));
  if length(p_resumen) not between 20 and 600 then perform privado.fallar('El resumen público debe tener entre 20 y 600 letras.'); end if;
  perform privado.exigir_sin_datos_personales(p_resumen);
  select nivel into v_nivel from privado.territorios where codigo = p_territorio;
  if v_nivel is null or v_nivel < 1 or not p_territorio = any (privado.ruta(r.territorio)) then
    perform privado.fallar('La zona pública debe contener el lugar del reporte.');
  end if;
  if v_nivel > c.detalle_maximo then perform privado.fallar('Este tema se publica como máximo a nivel de municipio.'); end if;
  if r.propuesta_resumen is distinct from p_resumen or r.propuesta_territorio is distinct from p_territorio then
    -- Cambiar el texto anula las aprobaciones anteriores: todos deben aprobar lo mismo.
    delete from privado.revisiones where reporte = r.id and ronda = r.ronda and decision = 'aprueba';
    update privado.reportes set propuesta_resumen = p_resumen, propuesta_territorio = p_territorio where id = r.id;
  end if;
  insert into privado.revisiones (reporte, ronda, revisor, decision) values (r.id, r.ronda, auth.uid(), 'aprueba')
  on conflict (reporte, ronda, revisor) do nothing;
  perform privado.registrar(r.organizacion, 'aprobar_reporte', r.id::text);
  select count(distinct revisor) into v_n from privado.revisiones where reporte = r.id and ronda = r.ronda and decision = 'aprueba';
  if v_n < c.revisiones_requeridas then
    return jsonb_build_object('publicado', false, 'faltan', c.revisiones_requeridas - v_n);
  end if;
  v_codigo := 'OBS-' || privado.codigo_aleatorio(8);
  insert into privado.publicaciones (codigo, reporte, categoria, territorio, periodo, hogares, resumen)
  values (v_codigo, r.id, r.categoria, p_territorio,
    date_trunc(case when c.sensible then 'quarter' else 'month' end, r.recibido::timestamp)::date, r.hogares, p_resumen);
  update privado.reportes set estado = 'publicado', cerrado = current_date where id = r.id;
  perform privado.registrar(r.organizacion, 'publicar', v_codigo);
  return jsonb_build_object('publicado', true, 'codigo', v_codigo);
end $$;

create function api.decidir_reporte(p_id uuid, p_decision text, p_nota text) returns void
language plpgsql security definer set search_path = '' as $$
declare r privado.reportes := privado.reporte_para_revisar(p_id);
begin
  if r.estado <> 'recibido' then perform privado.fallar('Este reporte ya no está pendiente.'); end if;
  if coalesce(p_decision, '') not in ('devuelve', 'rechaza') then perform privado.fallar('Decisión desconocida.'); end if;
  if length(coalesce(trim(p_nota), '')) not between 5 and 600 then perform privado.fallar('Explique el motivo en una nota corta.'); end if;
  insert into privado.revisiones (reporte, ronda, revisor, decision, nota) values (r.id, r.ronda, auth.uid(), p_decision, trim(p_nota))
  on conflict (reporte, ronda, revisor) do update set decision = excluded.decision, nota = excluded.nota, fecha = now();
  update privado.reportes set estado = (case p_decision when 'devuelve' then 'devuelto' else 'rechazado' end)::privado.estado_reporte,
    nota = trim(p_nota), cerrado = case p_decision when 'rechaza' then current_date end where id = r.id;
  perform privado.registrar(r.organizacion, p_decision || '_reporte', r.id::text);
end $$;

create function api.retirar_publicacion(p_codigo text, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_organizacion uuid;
begin
  select r.organizacion into v_organizacion from privado.publicaciones p join privado.reportes r on r.id = p.reporte where p.codigo = p_codigo;
  if exists (select 1 from privado.superadministradores where usuario = auth.uid()) then perform privado.exigir_superadministrador();
  else perform privado.exigir_personal(v_organizacion, '{administrador}'); end if;
  if length(coalesce(trim(p_motivo), '')) < 5 then perform privado.fallar('Explique el motivo del retiro.'); end if;
  if v_organizacion is null then perform privado.fallar('No existe esa publicación.'); end if;
  update privado.publicaciones set visible = false where codigo = p_codigo;
  update privado.reportes set estado = 'retirado', cerrado = current_date where id = (select reporte from privado.publicaciones where codigo = p_codigo);
  perform privado.registrar(v_organizacion, 'retirar_publicacion', p_codigo, jsonb_build_object('motivo', left(trim(p_motivo), 300)));
end $$;

create function api.agregar_gestion(p_codigo text, p_institucion text, p_fecha date, p_resultado text, p_nota text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare v_organizacion uuid;
begin
  select r.organizacion into v_organizacion from privado.publicaciones p join privado.reportes r on r.id = p.reporte where p.codigo = p_codigo and p.visible;
  perform privado.exigir_personal(v_organizacion, '{administrador,moderador}');
  if length(coalesce(trim(p_institucion), '')) not between 3 and 160 or p_fecha is null or p_fecha > current_date or p_fecha < date '2000-01-01'
     or coalesce(p_resultado, '') not in ('enviada', 'respondida', 'en_solucion', 'resuelta', 'negada') or length(coalesce(p_nota, '')) > 400 then
    perform privado.fallar('Complete institución, fecha y resultado. La fecha no puede ser futura.');
  end if;
  perform privado.exigir_sin_datos_personales(coalesce(p_institucion, '') || ' ' || coalesce(p_nota, ''));
  insert into privado.gestiones (publicacion, institucion, fecha, resultado, nota)
  values (p_codigo, trim(p_institucion), p_fecha, p_resultado, trim(coalesce(p_nota, '')));
  perform privado.registrar(v_organizacion, 'agregar_gestion', p_codigo);
end $$;

create function api.exportar_reportes(p_organizacion uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_personal(p_organizacion, '{administrador}');
  perform privado.registrar(p_organizacion, 'exportar_reportes');
  return coalesce((select jsonb_agg(jsonb_build_object('levantamiento', l.nombre, 'categoria', r.categoria, 'territorio', r.territorio,
      'mes', to_char(r.recibido, 'YYYY-MM'), 'desde', r.desde, 'hogares', r.hogares, 'gestion_previa', r.gestion_previa, 'estado', r.estado,
      'descripcion', r.descripcion, 'respuestas', r.respuestas) order by r.recibido, r.id)
    from privado.reportes r join privado.levantamientos l on l.id = r.levantamiento where r.organizacion = p_organizacion), '[]');
end $$;

------------------------------------------------------------------ administración de la organización

create function api.levantamientos(p_organizacion uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_personal(p_organizacion, '{administrador,moderador}');
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'nombre', l.nombre, 'descripcion', l.descripcion, 'categorias', l.categorias,
      'preguntas', l.preguntas, 'activo', l.activo, 'reportes', (select count(*) from privado.reportes r where r.levantamiento = l.id),
      'asignados', coalesce((select jsonb_agg(a.membresia) from privado.asignaciones a where a.levantamiento = l.id), '[]')) order by l.activo desc, l.nombre)
    from privado.levantamientos l where l.organizacion = p_organizacion), '[]');
end $$;

create function api.guardar_levantamiento(p_organizacion uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_categorias text[]; v_asignados uuid[];
begin
  perform privado.exigir_personal(p_organizacion, '{administrador}');
  if length(coalesce(trim(p ->> 'nombre'), '')) not between 3 and 120 or length(coalesce(p ->> 'descripcion', '')) > 600 then
    perform privado.fallar('Escriba un nombre de 3 a 120 letras.');
  end if;
  select array_agg(c.codigo) into v_categorias from privado.categorias c where c.activa and coalesce(p -> 'categorias', '[]') ? c.codigo;
  if v_categorias is null then perform privado.fallar('Elija al menos una categoría.'); end if;
  perform privado.validar_preguntas(coalesce(p -> 'preguntas', '[]'));
  if p ->> 'id' is null then
    insert into privado.levantamientos (organizacion, nombre, descripcion, categorias, preguntas)
    values (p_organizacion, trim(p ->> 'nombre'), trim(coalesce(p ->> 'descripcion', '')), v_categorias, coalesce(p -> 'preguntas', '[]'))
    returning id into v_id;
  else
    update privado.levantamientos set nombre = trim(p ->> 'nombre'), descripcion = trim(coalesce(p ->> 'descripcion', '')),
      categorias = v_categorias, preguntas = coalesce(p -> 'preguntas', '[]'), activo = coalesce((p ->> 'activo')::boolean, activo)
    where id = (p ->> 'id')::uuid and organizacion = p_organizacion returning id into v_id;
    if v_id is null then perform privado.fallar('No existe ese levantamiento.'); end if;
  end if;
  delete from privado.asignaciones where levantamiento = v_id;
  insert into privado.asignaciones (levantamiento, membresia)
  select v_id, m.id from privado.membresias m
  where m.organizacion = p_organizacion and m.rol = 'recolector' and coalesce(p -> 'asignados', '[]') ? m.id::text;
  perform privado.registrar(p_organizacion, 'guardar_levantamiento', v_id::text);
  return v_id;
end $$;

create function api.crear_invitacion(p_organizacion uuid, p_rol text, p_etiqueta text, p_dias int default 7) returns text
language plpgsql security definer set search_path = '' as $$
declare v uuid; v_codigo text;
begin
  if coalesce(p_rol, '') not in ('administrador', 'moderador', 'recolector') then perform privado.fallar('Rol desconocido.'); end if;
  -- Solo la plataforma nombra administradores; cada administrador arma su propio equipo.
  if p_rol = 'administrador' then v := privado.exigir_superadministrador();
  else v := privado.exigir_personal(p_organizacion, '{administrador}'); end if;
  perform privado.limitar(v, 'invitar', 100, interval '1 day');
  if length(coalesce(trim(p_etiqueta), '')) not between 1 and 60 then perform privado.fallar('Escriba una etiqueta corta.'); end if;
  if p_rol = 'recolector' then perform privado.exigir_sin_datos_personales(p_etiqueta); end if;
  if p_dias is null or p_dias not between 1 and 30 then perform privado.fallar('La invitación dura entre 1 y 30 días.'); end if;
  if not exists (select 1 from privado.organizaciones where id = p_organizacion and activa) then perform privado.fallar('La organización no está activa.'); end if;
  perform privado.mantenimiento();
  v_codigo := privado.codigo_aleatorio(20);
  insert into privado.invitaciones (organizacion, rol, etiqueta, huella, vence, creada_por)
  values (p_organizacion, p_rol::privado.rol, trim(p_etiqueta), privado.huella(v_codigo), now() + make_interval(days => p_dias), v);
  perform privado.registrar(p_organizacion, 'crear_invitacion', p_rol);
  return regexp_replace(v_codigo, '(.{5})(?=.)', '\1-', 'g');
end $$;

-- La plataforma solo ve a quienes administran; el resto del equipo es asunto de cada organización.
create function api.equipo(p_organizacion uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_plataforma boolean := exists (select 1 from privado.superadministradores where usuario = auth.uid());
begin
  if v_plataforma then perform privado.exigir_superadministrador();
  else perform privado.exigir_personal(p_organizacion, '{administrador}'); end if;
  return jsonb_build_object(
    'miembros', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'rol', m.rol, 'etiqueta', m.etiqueta, 'activa', m.activa,
        'nombre', pe.nombre, 'cargo', pe.cargo, 'yo', m.usuario = auth.uid()) order by m.rol, m.etiqueta)
      from privado.membresias m left join privado.personal pe on pe.usuario = m.usuario
      where m.organizacion = p_organizacion and (m.rol = 'administrador' or not v_plataforma)), '[]'),
    'invitaciones', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'rol', i.rol, 'etiqueta', i.etiqueta, 'vence', i.vence::date) order by i.vence)
      from privado.invitaciones i where i.organizacion = p_organizacion and not i.usada and not i.revocada and i.vence > now()
        and (i.rol = 'administrador' or not v_plataforma)), '[]'));
end $$;

create function api.revocar_invitacion(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare i privado.invitaciones;
begin
  select * into i from privado.invitaciones where id = p_id;
  if exists (select 1 from privado.superadministradores where usuario = auth.uid()) then perform privado.exigir_superadministrador();
  else perform privado.exigir_personal(i.organizacion, '{administrador}');
    if i.rol = 'administrador' then perform privado.fallar('No tiene permiso para esta acción.', 'sin_permiso', 'PT403'); end if;
  end if;
  update privado.invitaciones set revocada = true where id = p_id;
  perform privado.registrar(i.organizacion, 'revocar_invitacion', i.rol::text);
end $$;

-- Dar de baja a quien recolecta borra su cuenta y sus sesiones: no queda rastro de que participó.
create function api.dar_de_baja(p_membresia uuid) returns void language plpgsql security definer set search_path = '' as $$
declare m privado.membresias;
begin
  select * into m from privado.membresias where id = p_membresia;
  if exists (select 1 from privado.superadministradores where usuario = auth.uid()) then perform privado.exigir_superadministrador();
  else perform privado.exigir_personal(m.organizacion, '{administrador}');
    if m.rol = 'administrador' then perform privado.fallar('Solo la plataforma puede dar de baja a un administrador.', 'sin_permiso', 'PT403'); end if;
  end if;
  if m.id is null then perform privado.fallar('No existe esa persona en el equipo.'); end if;
  if m.rol = 'recolector' then
    delete from auth.users where id = m.usuario and is_anonymous;
  else
    delete from privado.membresias where id = m.id;
  end if;
  perform privado.registrar(m.organizacion, 'dar_de_baja', m.rol::text);
end $$;

create function api.bitacora(p_organizacion uuid) returns table (fecha timestamptz, persona text, accion text, objeto text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_personal(p_organizacion, '{administrador}');
  return query select b.fecha, coalesce(pe.nombre, case when s.usuario is null then 'Cuenta eliminada' else 'Plataforma' end), b.accion, b.objeto from privado.bitacora b
    left join privado.personal pe on pe.usuario = b.actor left join privado.superadministradores s on s.usuario = b.actor
    where b.organizacion = p_organizacion order by b.id desc limit 300;
end $$;

------------------------------------------------------------------ administración de la plataforma

create function api.organizaciones() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_superadministrador();
  return coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'nombre', o.nombre, 'tipo', o.tipo, 'correo', o.correo, 'activa', o.activa,
      'administradores', (select count(*) from privado.membresias m where m.organizacion = o.id and m.rol = 'administrador' and m.activa),
      'publicados', (select count(*) from privado.reportes r where r.organizacion = o.id and r.estado = 'publicado')) order by o.nombre)
    from privado.organizaciones o), '[]');
end $$;

create function api.crear_organizacion(p_nombre text, p_tipo text, p_correo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform privado.exigir_superadministrador();
  if length(coalesce(trim(p_nombre), '')) not between 3 and 120 or coalesce(p_tipo, '') not in ('ong', 'adesco', 'universidad', 'otra')
     or coalesce(trim(p_correo), '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    perform privado.fallar('Complete nombre, tipo y correo institucional.');
  end if;
  if exists (select 1 from privado.organizaciones where lower(nombre) = lower(trim(p_nombre))) then perform privado.fallar('Ya existe una organización con ese nombre.'); end if;
  insert into privado.organizaciones (nombre, tipo, correo) values (trim(p_nombre), p_tipo, lower(trim(p_correo))) returning id into v_id;
  perform privado.registrar(v_id, 'crear_organizacion', trim(p_nombre));
  return v_id;
end $$;

create function api.activar_organizacion(p_id uuid, p_activa boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_superadministrador();
  update privado.organizaciones set activa = p_activa where id = p_id;
  perform privado.registrar(p_id, case when p_activa then 'activar_organizacion' else 'suspender_organizacion' end);
end $$;

create function api.solicitudes() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_superadministrador();
  return coalesce((select jsonb_agg(to_jsonb(s) order by s.resuelta nulls first, s.vence) from privado.solicitudes s), '[]');
end $$;

create function api.resolver_solicitud(p_id uuid, p_resolucion text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_superadministrador();
  if length(coalesce(trim(p_resolucion), '')) not between 10 and 1500 then perform privado.fallar('Escriba el criterio con que se resolvió.'); end if;
  -- El contacto ya no hace falta después de responder.
  update privado.solicitudes set resuelta = current_date, resolucion = trim(p_resolucion), contacto = null where id = p_id and resuelta is null;
  if not found then perform privado.fallar('Esa solicitud ya se resolvió.'); end if;
  perform privado.registrar(null, 'resolver_solicitud', p_id::text);
end $$;

-- Se ejecuta una sola vez desde el editor SQL de Supabase. No está expuesta por la API.
create function privado.nombrar_superadministrador(p_correo text) returns text language plpgsql set search_path = '' as $$
declare v uuid;
begin
  select id into v from auth.users where lower(email) = lower(trim(p_correo)) and not is_anonymous;
  if v is null then return 'Primero cree la cuenta con ese correo en la aplicación.'; end if;
  insert into privado.superadministradores (usuario) values (v) on conflict do nothing;
  return 'Listo.';
end $$;

------------------------------------------------------------------ permisos

revoke all on schema privado from public, anon, authenticated;
revoke all on all tables in schema privado from public, anon, authenticated, service_role;
revoke all on all functions in schema privado from public, anon, authenticated, service_role;
revoke all on all functions in schema api from public, anon, authenticated, service_role;

grant usage on schema api to anon, authenticated;

grant execute on function api.categorias(), api.mapa_publico(), api.gestiones_publicas(text),
  api.enviar_solicitud(text, text, text, text), api.latido() to anon, authenticated;

grant execute on function
  api.mi_sesion(), api.canjear_invitacion(text, text, text), api.mi_trabajo(), api.enviar_reporte(jsonb),
  api.consultar_folios(text[]), api.recuperar_devuelto(text), api.corregir_reporte(jsonb), api.bandeja(uuid, text), api.ver_reporte(uuid),
  api.aprobar_reporte(uuid, text, text), api.decidir_reporte(uuid, text, text), api.retirar_publicacion(text, text),
  api.agregar_gestion(text, text, date, text, text), api.exportar_reportes(uuid), api.levantamientos(uuid),
  api.guardar_levantamiento(uuid, jsonb), api.crear_invitacion(uuid, text, text, int), api.equipo(uuid),
  api.revocar_invitacion(uuid), api.dar_de_baja(uuid), api.bitacora(uuid), api.organizaciones(),
  api.crear_organizacion(text, text, text), api.activar_organizacion(uuid, boolean), api.solicitudes(),
  api.resolver_solicitud(uuid, text)
to authenticated;

-- PostgreSQL permite a todos ejecutar cada función nueva. Aquí se apaga para que abrir algo sea siempre una decisión escrita.
alter default privileges revoke execute on functions from public;
alter default privileges in schema api revoke execute on functions from anon, authenticated, service_role;
alter default privileges in schema privado revoke all on tables from public, anon, authenticated;
