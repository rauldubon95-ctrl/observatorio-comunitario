-- Invitar en un solo paso: el mismo formulario crea el espacio y genera el código al azar.
-- Quien invita no escribe el correo de nadie: cada persona pone el suyo al crear su cuenta.

alter table privado.organizaciones alter column correo drop not null;
alter table privado.organizaciones drop constraint organizaciones_tipo_check,
  add constraint organizaciones_tipo_check check (tipo in ('ong', 'adesco', 'universidad', 'otra', 'colaborar'));

create or replace function api.crear_organizacion(p_nombre text, p_tipo text, p_correo text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_correo text := nullif(lower(trim(p_correo)), '');
begin
  perform privado.exigir_superadministrador();
  if length(coalesce(trim(p_nombre), '')) not between 3 and 120 then perform privado.fallar('Escriba el nombre, de 3 a 120 letras.'); end if;
  if coalesce(p_tipo, '') not in ('ong', 'adesco', 'universidad', 'otra', 'colaborar') then perform privado.fallar('Elija a quién invita.'); end if;
  if v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_correo) > 160 then perform privado.fallar('Revise el correo.'); end if;
  if exists (select 1 from privado.organizaciones where lower(nombre) = lower(trim(p_nombre))) then
    perform privado.fallar('Ya existe un espacio con ese nombre. Búsquelo en la lista y toque «Accesos» para invitar a otra persona.');
  end if;
  insert into privado.organizaciones (nombre, tipo, correo) values (trim(p_nombre), p_tipo, v_correo) returning id into v_id;
  perform privado.registrar(v_id, 'crear_organizacion', trim(p_nombre));
  return v_id;
end $$;

-- Todo o nada: si el código no se puede generar, tampoco queda el espacio a medias.
create function api.invitar_organizacion(p_nombre text, p_tipo text, p_etiqueta text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform privado.exigir_superadministrador();
  v_id := api.crear_organizacion(p_nombre, p_tipo);
  return jsonb_build_object('organizacion', v_id, 'codigo',
    api.crear_invitacion(v_id, 'administrador', coalesce(nullif(trim(p_etiqueta), ''), case when p_tipo = 'colaborar' then 'Colaboración' end)));
end $$;

-- Dice para qué sirve un código antes de pedir datos. No dice de qué organización es ni a quién se le dio:
-- una tarjeta perdida no debe señalar a nadie. Adivinar uno es inviable: son 100 bits al azar.
create function api.revisar_codigo(p_codigo text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tipo', coalesce(
    (select case when i.rol = 'recolector' then 'recolectar' else 'invitacion' end
     from privado.invitaciones i join privado.organizaciones o on o.id = i.organizacion and o.activa
     where i.huella = privado.huella(coalesce(p_codigo, '')) and not i.usada and not i.revocada and i.vence > now()),
    (select 'acceso' from cuentas.accesos a where a.huella = privado.huella(coalesce(p_codigo, '')) and a.vence > now())))
$$;

create or replace function puerta.publicas() returns text[] language sql immutable set search_path = '' as
$$ select '{categorias,mapa_publico,gestiones_publicas,enviar_solicitud,casos_prensa,indicadores,valores_indicador,contexto,presion_agua,datos_mapa,historia,ambiente,estudios,revisar_codigo}'::text[] $$;

revoke all on function api.invitar_organizacion(text, text, text), api.revisar_codigo(text) from public;
