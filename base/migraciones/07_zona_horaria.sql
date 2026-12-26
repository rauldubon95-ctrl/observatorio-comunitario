-- Las fechas se guardan con el día de Centroamérica. En hora universal, lo enviado de noche quedaría con fecha de mañana.
-- Se fija en cada función y no en la base: Neon comparte conexiones y les impone su propia zona horaria.
do $$
declare f regprocedure;
begin
  for f in select p.oid from pg_catalog.pg_proc p where p.pronamespace = 'puerta'::regnamespace and has_function_privilege('puerta', p.oid, 'execute') loop
    execute format('alter function %s set timezone to %L', f, 'America/El_Salvador');
  end loop;
end $$;
