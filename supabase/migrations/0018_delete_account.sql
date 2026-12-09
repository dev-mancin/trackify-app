-- Trackify: borrar mi cuenta y mis datos (lo exigen las tiendas de apps).
-- Los grupos con más personas pasan a otro miembro; los que quedan vacíos se eliminan.
create function delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); g record; heir uuid;
begin
  if uid is null then raise exception 'Debes iniciar sesión'; end if;
  if is_app_admin() then raise exception 'La cuenta de administrador no se puede eliminar desde la app'; end if;

  for g in select group_id from group_members where user_id = uid loop
    select user_id into heir from group_members
      where group_id = g.group_id and user_id <> uid
      order by (role = 'admin') desc, joined_at limit 1;
    if heir is null then
      delete from groups where id = g.group_id;
    else
      if not exists (select 1 from group_members where group_id = g.group_id and user_id <> uid and role = 'admin') then
        update group_members set role = 'admin' where group_id = g.group_id and user_id = heir;
      end if;
      update groups set created_by = heir where id = g.group_id and created_by = uid;
    end if;
  end loop;

  -- La auditoría impide tocar autoría: se pausa solo durante este borrado.
  alter table transactions disable trigger tx_audit_trg;
  update transactions set created_by = coalesce(
      (select m.user_id from accounts a join group_members m on m.group_id = a.group_id and m.user_id <> uid
         where a.id = transactions.account_id order by (m.role = 'admin') desc, m.joined_at limit 1), created_by)
    where created_by = uid and account_id in (select id from accounts where group_id is not null);
  update transactions set edited_by = null where edited_by = uid;
  update transactions set deleted_by = null where deleted_by = uid;
  alter table transactions enable trigger tx_audit_trg;

  update goals set created_by = null where created_by = uid;
  delete from transaction_splits where user_id = uid;
  delete from goal_contributions where user_id = uid;
  delete from auth.users where id = uid;
end $$;
revoke execute on function delete_my_account() from public, anon;
grant execute on function delete_my_account() to authenticated;
