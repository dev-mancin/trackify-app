-- Trackify: panel de administrador (estadísticas de uso, monedas y avisos a todos los usuarios).
-- El administrador se define por correo CONFIRMADO en la tabla app_admin_emails. Esa tabla no es
-- accesible desde la app; se llena una sola vez desde el SQL Editor (no se guarda en este repositorio).

create table if not exists app_admin_emails (email text primary key);
alter table app_admin_emails enable row level security;
revoke all on app_admin_emails from anon, authenticated;

create or replace function is_app_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1 from app_admin_emails e
    where lower(e.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke execute on function is_app_admin() from public, anon;
grant execute on function is_app_admin() to authenticated;

-- Cada persona elige su moneda (se guarda en el perfil para las estadísticas).
create or replace function set_my_currency(code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if code !~ '^[A-Z]{3}$' then raise exception 'Moneda inválida'; end if;
  update profiles set currency = code where id = auth.uid();
end $$;
revoke execute on function set_my_currency(text) from public, anon;
grant execute on function set_my_currency(text) to authenticated;

create or replace function require_app_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_app_admin() then raise exception 'Solo el administrador' using errcode = '42501'; end if;
end $$;
revoke execute on function require_app_admin() from public, anon, authenticated;

-- Resumen general: uso, familias, personas y ahorro por moneda.
create or replace function admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  perform require_app_admin();
  select jsonb_build_object(
    'users', (select count(*) from profiles),
    'confirmed', (select count(*) from auth.users where email_confirmed_at is not null),
    'new_7d', (select count(*) from profiles where created_at > now() - interval '7 days'),
    'active_30d', (select count(distinct created_by) from transactions where created_at > now() - interval '30 days'),
    'groups', (select count(*) from groups),
    'families', (select count(*) from groups g where (select count(*) from group_members m where m.group_id = g.id) >= 2),
    'members', (select count(*) from group_members),
    'avg_members', (select coalesce(round(avg(c), 1), 0) from (select count(*) c from group_members group by group_id) x),
    'movements', (select count(*) from transactions where deleted_at is null),
    'movements_30d', (select count(*) from transactions where deleted_at is null and created_at > now() - interval '30 days'),
    'edited', (select count(*) from transactions where edited_at is not null and deleted_at is null),
    'deleted', (select count(*) from transactions where deleted_at is not null),
    'push_devices', (select count(*) from push_tokens),
    'currencies', coalesce((
      select jsonb_agg(row_to_json(c) order by c.saved desc) from (
        select p.currency as code,
               count(distinct p.id) as users,
               coalesce(sum(t.amount) filter (where t.type = 'income'), 0) as income,
               coalesce(sum(t.amount) filter (where t.type = 'expense'), 0) as expense,
               coalesce(sum(t.amount) filter (where t.type = 'income'), 0)
                 - coalesce(sum(t.amount) filter (where t.type = 'expense'), 0) as saved
        from profiles p
        left join accounts a on a.owner_id = p.id
        left join transactions t on t.account_id = a.id and t.deleted_at is null
        group by p.currency
      ) c), '[]'::jsonb),
    'signups', coalesce((
      select jsonb_agg(row_to_json(d) order by d.day) from (
        select to_char(g.day, 'MM-DD') as day, count(p.id) as n
        from generate_series(current_date - 13, current_date, interval '1 day') g(day)
        left join profiles p on p.created_at::date = g.day::date
        group by g.day) d), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke execute on function admin_overview() from public, anon;
grant execute on function admin_overview() to authenticated;

-- Historial de avisos enviados por el administrador.
create table if not exists admin_broadcasts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  body text not null check (char_length(body) between 1 and 400),
  audience text not null default 'all',
  recipients int not null default 0,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table admin_broadcasts enable row level security;
revoke all on admin_broadcasts from anon, authenticated;

create or replace function admin_list_broadcasts() returns setof admin_broadcasts
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_app_admin();
  return query select * from admin_broadcasts order by created_at desc limit 30;
end $$;
revoke execute on function admin_list_broadcasts() from public, anon;
grant execute on function admin_list_broadcasts() to authenticated;

-- Envía un aviso (notificación en la app + push) a todos, solo a familias o solo a quienes no están en un grupo.
create or replace function admin_send_broadcast(t text, b text, aud text default 'all') returns int
language plpgsql security definer set search_path = public as $$
declare uids uuid[];
begin
  perform require_app_admin();
  if aud not in ('all', 'families', 'solo') then raise exception 'Audiencia inválida'; end if;
  select array_agg(p.id) into uids from profiles p
  where aud = 'all'
     or (aud = 'families' and exists (select 1 from group_members m where m.user_id = p.id))
     or (aud = 'solo' and not exists (select 1 from group_members m where m.user_id = p.id));
  perform notify_users(coalesce(uids, '{}'), 'admin', t, b, jsonb_build_object('from', 'admin'));
  insert into admin_broadcasts (title, body, audience, recipients)
    values (t, b, aud, coalesce(array_length(uids, 1), 0));
  return coalesce(array_length(uids, 1), 0);
end $$;
revoke execute on function admin_send_broadcast(text, text, text) from public, anon;
grant execute on function admin_send_broadcast(text, text, text) to authenticated;
