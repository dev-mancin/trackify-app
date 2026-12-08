-- Notificaciones: gastos/ingresos del grupo y nuevos miembros.
-- Guarda la notificación (centro de avisos + realtime) y envía el push vía Expo (pg_net).
create extension if not exists pg_net;

create function notify_users(uids uuid[], k text, t text, b text, pl jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if uids is null or array_length(uids, 1) is null then return; end if;
  insert into notifications (user_id, kind, title, body, payload)
    select u, k, t, b, pl from unnest(uids) as u;
  begin
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := (select jsonb_agg(jsonb_build_object(
                 'to', p.token, 'title', t, 'body', b, 'sound', 'default',
                 'channelId', 'default', 'data', pl))
               from push_tokens p where p.user_id = any(uids))
    );
  exception when others then
    null; -- un fallo de envío nunca debe impedir guardar el movimiento
  end;
end $$;
revoke execute on function notify_users(uuid[], text, text, text, jsonb) from public, anon, authenticated;

create function money_text(n numeric) returns text language sql immutable as $$
  select 'S/ ' || to_char(n, 'FM999G999G990D00');
$$;

-- Movimientos en cuentas de grupo
create function on_tx_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare gid uuid; gname text; who text; verb text; recipients uuid[];
begin
  select a.group_id, g.name into gid, gname from accounts a left join groups g on g.id = a.group_id where a.id = new.account_id;
  if gid is null then return new; end if;
  select coalesce(nullif(display_name, ''), 'Alguien') into who from profiles where id = auth.uid();
  select array_agg(user_id) into recipients from group_members where group_id = gid and user_id <> auth.uid();
  if tg_op = 'INSERT' then
    verb := case new.type when 'income' then 'registró un ingreso de ' else 'registró un gasto de ' end || money_text(new.amount);
  elsif new.deleted_at is not null and old.deleted_at is null then
    verb := 'eliminó un movimiento de ' || money_text(new.amount);
  elsif new.edited_at is distinct from old.edited_at then
    verb := 'editó un movimiento (' || money_text(new.amount) || ')';
  else
    return new;
  end if;
  perform notify_users(recipients, 'transaction', gname, who || ' ' || verb,
    jsonb_build_object('group_id', gid, 'transaction_id', new.id));
  return new;
end $$;
create trigger tx_notify_ins after insert on transactions for each row execute function on_tx_notify();
create trigger tx_notify_upd after update on transactions for each row execute function on_tx_notify();

-- Alguien entra al grupo
create function on_member_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare gname text; who text; recipients uuid[];
begin
  select name into gname from groups where id = new.group_id;
  select coalesce(nullif(display_name, ''), 'Alguien') into who from profiles where id = new.user_id;
  select array_agg(user_id) into recipients from group_members where group_id = new.group_id and user_id <> new.user_id;
  perform notify_users(recipients, 'member', gname, who || ' se unió al grupo', jsonb_build_object('group_id', new.group_id));
  return new;
end $$;
create trigger member_notify after insert on group_members for each row execute function on_member_notify();

-- Cuenta compartida del grupo (se crea la primera vez que se usa)
create function ensure_group_account(gid uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare acc uuid;
begin
  if not can_write_group(gid) then raise exception 'No tienes permiso en este grupo'; end if;
  select id into acc from accounts where group_id = gid and not archived order by created_at limit 1;
  if acc is null then
    insert into accounts (group_id, name, type) values (gid, 'Gastos del grupo', 'cash') returning id into acc;
  end if;
  return acc;
end $$;
revoke execute on function ensure_group_account(uuid) from public, anon;
grant execute on function ensure_group_account(uuid) to authenticated;
