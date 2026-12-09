-- Trackify: lista de usuarios registrados para el panel de administrador (nombre, correo y fecha de alta).
-- Solo el administrador puede llamarla; los correos viven en auth.users, que la app no puede leer directamente.
create or replace function admin_list_users()
returns table (id uuid, name text, email text, created_at timestamptz, confirmed boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_app_admin();
  return query
    select u.id,
           coalesce(nullif(p.display_name, ''), split_part(u.email, '@', 1)),
           u.email::text,
           u.created_at,
           u.email_confirmed_at is not null
      from auth.users u
      left join profiles p on p.id = u.id
     order by u.created_at desc;
end $$;
revoke execute on function admin_list_users() from public, anon;
grant execute on function admin_list_users() to authenticated;
