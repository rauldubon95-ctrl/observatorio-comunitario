-- Las fechas se guardan con el día de Centroamérica. En hora universal, lo enviado de noche quedaría con fecha de mañana.
do $$ begin
  execute format('alter database %I set timezone to %L', current_database(), 'America/El_Salvador');
end $$;
