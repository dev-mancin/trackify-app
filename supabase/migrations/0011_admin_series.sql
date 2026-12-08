-- Trackify: serie diaria de movimientos (últimos 14 días) para la gráfica del panel de administrador.
create or replace function admin_movements_daily() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_app_admin();
  return coalesce((
    select jsonb_agg(row_to_json(d) order by d.sort) from (
      select g.day::date as sort, to_char(g.day, 'MM-DD') as day, count(t.id) as n
      from generate_series(current_date - 13, current_date, interval '1 day') g(day)
      left join transactions t on t.created_at::date = g.day::date and t.deleted_at is null
      group by g.day) d), '[]'::jsonb);
end $$;
revoke execute on function admin_movements_daily() from public, anon;
grant execute on function admin_movements_daily() to authenticated;
