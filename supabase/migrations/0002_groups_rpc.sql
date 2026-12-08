-- Trackify: funciones para crear y listar grupos.
-- create_group evita el problema de RLS al hacer INSERT ... RETURNING antes de que
-- el trigger añada al creador como admin.

create function create_group(group_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  if length(trim(group_name)) < 2 then raise exception 'El nombre es muy corto'; end if;
  insert into groups (name, created_by) values (trim(group_name), auth.uid()) returning id into gid;
  return gid; -- el trigger on_group_created agrega al creador como admin
end $$;

create function my_groups()
returns table (id uuid, name text, invite_code text, role member_role, members bigint)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, g.invite_code, gm.role,
         (select count(*) from group_members m where m.group_id = g.id)
  from groups g
  join group_members gm on gm.group_id = g.id and gm.user_id = auth.uid()
  order by g.created_at desc;
$$;

revoke execute on function create_group(text) from public, anon;
revoke execute on function my_groups() from public, anon;
revoke execute on function join_group(text) from public, anon;
grant execute on function create_group(text) to authenticated;
grant execute on function my_groups() to authenticated;
grant execute on function join_group(text) to authenticated;
