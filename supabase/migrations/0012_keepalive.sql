-- Trackify: función mínima para generar actividad en la base (evita la pausa del plan gratuito por inactividad).
-- Solo devuelve la hora del servidor; no lee ni escribe datos.
create or replace function keepalive() returns timestamptz
language sql stable security invoker set search_path = public as $$
  select now();
$$;
revoke execute on function keepalive() from public;
grant execute on function keepalive() to anon, authenticated;
