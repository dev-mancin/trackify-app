-- Trackify: fotos de perfil y de grupo.
-- Bucket público "photos": u/<user_id>/... (perfil) y g/<group_id>/... (grupo).

alter table groups add column photo_url text;

insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do nothing;

create policy photos_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'photos' and (
    ((storage.foldername(name))[1] = 'u' and (storage.foldername(name))[2] = auth.uid()::text)
    or ((storage.foldername(name))[1] = 'g' and is_group_admin(((storage.foldername(name))[2])::uuid))
  ));
create policy photos_update on storage.objects for update to authenticated using (
  bucket_id = 'photos' and (
    ((storage.foldername(name))[1] = 'u' and (storage.foldername(name))[2] = auth.uid()::text)
    or ((storage.foldername(name))[1] = 'g' and is_group_admin(((storage.foldername(name))[2])::uuid))
  ));
create policy photos_delete on storage.objects for delete to authenticated using (
  bucket_id = 'photos' and (
    ((storage.foldername(name))[1] = 'u' and (storage.foldername(name))[2] = auth.uid()::text)
    or ((storage.foldername(name))[1] = 'g' and is_group_admin(((storage.foldername(name))[2])::uuid))
  ));

-- Solo admins cambian la foto del grupo.
create function set_group_photo(gid uuid, url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_group_admin(gid) then raise exception 'Solo un admin puede cambiar la foto'; end if;
  update groups set photo_url = url where id = gid;
end $$;
revoke execute on function set_group_photo(uuid, text) from public, anon;
grant execute on function set_group_photo(uuid, text) to authenticated;

-- my_groups ahora devuelve también la foto.
drop function my_groups();
create function my_groups()
returns table (id uuid, name text, invite_code text, role member_role, members bigint, photo_url text)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, g.invite_code, gm.role,
         (select count(*) from group_members m where m.group_id = g.id), g.photo_url
  from groups g
  join group_members gm on gm.group_id = g.id and gm.user_id = auth.uid()
  order by g.created_at desc;
$$;
revoke execute on function my_groups() from public, anon;
grant execute on function my_groups() to authenticated;
