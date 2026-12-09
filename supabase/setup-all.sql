-- Trackify: esquema completo (0001 a 0021 en orden). Pégalo entero en Supabase > SQL Editor.
-- Requiere que pg_net y pg_cron estén habilitadas (Database > Extensions).

-- ===== 0001_init.sql =====
-- Trackify: esquema inicial. Ejecutar en Supabase > SQL Editor (o `supabase db push`).
-- Todo el acceso se controla con Row Level Security (RLS).

create extension if not exists pgcrypto;

-- ───────── Tipos ─────────
create type member_role as enum ('admin', 'member', 'viewer');
create type account_type as enum ('cash', 'bank', 'card', 'savings');
create type tx_type as enum ('income', 'expense', 'transfer');
create type recur_freq as enum ('daily', 'weekly', 'monthly', 'yearly');

-- ───────── Perfiles ─────────
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  avatar_url text,
  currency char(3) not null default 'PEN',
  created_at timestamptz not null default now()
);

create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ───────── Grupos ─────────
create table groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique default encode(gen_random_bytes(5), 'hex'),
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);

create table group_members (
  group_id uuid not null references groups(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role member_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- Funciones auxiliares (security definer evita recursión de RLS)
create function is_group_member(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid());
$$;
create function can_write_group(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members
    where group_id = gid and user_id = auth.uid() and role in ('admin','member'));
$$;
create function is_group_admin(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members
    where group_id = gid and user_id = auth.uid() and role = 'admin');
$$;

-- El creador queda como admin automáticamente
create function add_creator_as_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into group_members (group_id, user_id, role) values (new.id, new.created_by, 'admin');
  return new;
end $$;
create trigger on_group_created after insert on groups
  for each row execute function add_creator_as_admin();

-- Unirse con código de invitación
create function join_group(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select id into gid from groups where invite_code = code;
  if gid is null then raise exception 'Código de invitación inválido'; end if;
  insert into group_members (group_id, user_id, role) values (gid, auth.uid(), 'member')
    on conflict do nothing;
  return gid;
end $$;

-- ───────── Datos financieros ─────────
-- scope: pertenece a un usuario (owner_id) O a un grupo (group_id), nunca ambos.
create table accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references profiles(id) on delete cascade,
  group_id uuid references groups(id) on delete cascade,
  name text not null,
  type account_type not null default 'cash',
  initial_balance numeric(14,2) not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  check ((owner_id is null) <> (group_id is null))
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references profiles(id) on delete cascade,
  group_id uuid references groups(id) on delete cascade,
  name text not null,
  icon text not null default 'tag',
  color text not null default '#6366F1',
  kind tx_type not null default 'expense',
  parent_id uuid references categories(id) on delete set null,
  check ((owner_id is null) <> (group_id is null))
);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  to_account_id uuid references accounts(id) on delete cascade, -- solo transferencias
  category_id uuid references categories(id) on delete set null,
  type tx_type not null,
  amount numeric(14,2) not null check (amount > 0),
  occurred_on date not null default current_date,
  note text,
  receipt_path text,
  created_by uuid not null default auth.uid() references profiles(id),
  created_at timestamptz not null default now(),
  check (type <> 'transfer' or to_account_id is not null)
);
create index on transactions (account_id, occurred_on desc);

-- Reparto de un gasto de grupo entre miembros
create table transaction_splits (
  transaction_id uuid not null references transactions(id) on delete cascade,
  user_id uuid not null references profiles(id),
  share numeric(14,2) not null check (share >= 0),
  settled boolean not null default false,
  primary key (transaction_id, user_id)
);

create table budgets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references profiles(id) on delete cascade,
  group_id uuid references groups(id) on delete cascade,
  category_id uuid references categories(id) on delete cascade,
  amount numeric(14,2) not null check (amount > 0),
  month date not null, -- primer día del mes
  check ((owner_id is null) <> (group_id is null))
);

create table goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references profiles(id) on delete cascade,
  group_id uuid references groups(id) on delete cascade,
  name text not null,
  target numeric(14,2) not null check (target > 0),
  saved numeric(14,2) not null default 0,
  deadline date,
  check ((owner_id is null) <> (group_id is null))
);

create table recurring_rules (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  category_id uuid references categories(id) on delete set null,
  type tx_type not null default 'expense',
  amount numeric(14,2) not null check (amount > 0),
  note text,
  frequency recur_freq not null,
  next_date date not null,
  active boolean not null default true
);

-- ───────── Notificaciones ─────────
create table push_tokens (
  user_id uuid not null references profiles(id) on delete cascade,
  token text not null,
  platform text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, token)
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  payload jsonb not null default '{}',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on notifications (user_id, created_at desc);

-- ───────── Saldo de cuentas ─────────
create view account_balances with (security_invoker = true) as
select a.id as account_id,
  a.initial_balance
  + coalesce(sum(case when t.type = 'income' then t.amount
                      when t.type = 'expense' then -t.amount
                      when t.type = 'transfer' then -t.amount end), 0)
  + coalesce((select sum(t2.amount) from transactions t2
              where t2.to_account_id = a.id and t2.type = 'transfer'), 0) as balance
from accounts a
left join transactions t on t.account_id = a.id
group by a.id;

-- ───────── RLS ─────────
alter table profiles enable row level security;
alter table groups enable row level security;
alter table group_members enable row level security;
alter table accounts enable row level security;
alter table categories enable row level security;
alter table transactions enable row level security;
alter table transaction_splits enable row level security;
alter table budgets enable row level security;
alter table goals enable row level security;
alter table recurring_rules enable row level security;
alter table push_tokens enable row level security;
alter table notifications enable row level security;

-- Perfiles: propio, y los de personas con las que compartes grupo
create policy profiles_select on profiles for select using (
  id = auth.uid() or exists (
    select 1 from group_members a join group_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and b.user_id = profiles.id));
create policy profiles_update on profiles for update using (id = auth.uid());

-- Grupos
create policy groups_select on groups for select using (is_group_member(id));
create policy groups_insert on groups for insert with check (created_by = auth.uid());
create policy groups_update on groups for update using (is_group_admin(id));
create policy groups_delete on groups for delete using (is_group_admin(id));

-- Miembros
create policy gm_select on group_members for select using (is_group_member(group_id));
create policy gm_update on group_members for update using (is_group_admin(group_id));
create policy gm_delete on group_members for delete
  using (is_group_admin(group_id) or user_id = auth.uid());

-- Macro para tablas con alcance personal/grupo
-- accounts
create policy accounts_select on accounts for select using (owner_id = auth.uid() or is_group_member(group_id));
create policy accounts_insert on accounts for insert with check (owner_id = auth.uid() or can_write_group(group_id));
create policy accounts_update on accounts for update using (owner_id = auth.uid() or can_write_group(group_id));
create policy accounts_delete on accounts for delete using (owner_id = auth.uid() or is_group_admin(group_id));
-- categories
create policy cat_select on categories for select using (owner_id = auth.uid() or is_group_member(group_id));
create policy cat_insert on categories for insert with check (owner_id = auth.uid() or can_write_group(group_id));
create policy cat_update on categories for update using (owner_id = auth.uid() or can_write_group(group_id));
create policy cat_delete on categories for delete using (owner_id = auth.uid() or is_group_admin(group_id));
-- budgets
create policy bud_select on budgets for select using (owner_id = auth.uid() or is_group_member(group_id));
create policy bud_insert on budgets for insert with check (owner_id = auth.uid() or can_write_group(group_id));
create policy bud_update on budgets for update using (owner_id = auth.uid() or can_write_group(group_id));
create policy bud_delete on budgets for delete using (owner_id = auth.uid() or is_group_admin(group_id));
-- goals
create policy goals_select on goals for select using (owner_id = auth.uid() or is_group_member(group_id));
create policy goals_insert on goals for insert with check (owner_id = auth.uid() or can_write_group(group_id));
create policy goals_update on goals for update using (owner_id = auth.uid() or can_write_group(group_id));
create policy goals_delete on goals for delete using (owner_id = auth.uid() or is_group_admin(group_id));

-- Transacciones: heredan el permiso de su cuenta
create function can_read_account(aid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from accounts a where a.id = aid
    and (a.owner_id = auth.uid() or is_group_member(a.group_id)));
$$;
create function can_write_account(aid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from accounts a where a.id = aid
    and (a.owner_id = auth.uid() or can_write_group(a.group_id)));
$$;

create policy tx_select on transactions for select using (can_read_account(account_id));
create policy tx_insert on transactions for insert with check (can_write_account(account_id) and created_by = auth.uid());
create policy tx_update on transactions for update using (can_write_account(account_id));
create policy tx_delete on transactions for delete using (can_write_account(account_id));

create policy splits_select on transaction_splits for select using (
  exists (select 1 from transactions t where t.id = transaction_id and can_read_account(t.account_id)));
create policy splits_write on transaction_splits for all using (
  exists (select 1 from transactions t where t.id = transaction_id and can_write_account(t.account_id)))
  with check (
  exists (select 1 from transactions t where t.id = transaction_id and can_write_account(t.account_id)));

create policy rec_select on recurring_rules for select using (can_read_account(account_id));
create policy rec_write on recurring_rules for all using (can_write_account(account_id))
  with check (can_write_account(account_id));

-- Notificaciones y tokens: solo del propio usuario
create policy tokens_all on push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notif_select on notifications for select using (user_id = auth.uid());
create policy notif_update on notifications for update using (user_id = auth.uid());

-- Realtime para que los grupos se sincronicen al instante
alter publication supabase_realtime add table transactions, transaction_splits, notifications;

-- ===== 0002_groups_rpc.sql =====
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

-- ===== 0003_photos.sql =====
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

-- ===== 0004_personal_setup.sql =====
-- Trackify: cuenta y categorías por defecto para el uso personal (idempotente).
create function ensure_personal_setup() returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); acc uuid;
begin
  if uid is null then raise exception 'Debes iniciar sesión'; end if;
  select id into acc from accounts where owner_id = uid and not archived order by created_at limit 1;
  if acc is null then
    insert into accounts (owner_id, name, type) values (uid, 'Efectivo', 'cash') returning id into acc;
  end if;
  if not exists (select 1 from categories where owner_id = uid) then
    insert into categories (owner_id, name, icon, color, kind) values
      (uid, 'Comida',        'restaurant',      '#F59E0B', 'expense'),
      (uid, 'Transporte',    'car',             '#3B82F6', 'expense'),
      (uid, 'Hogar',         'home',            '#8B5CF6', 'expense'),
      (uid, 'Salud',         'medkit',          '#10B981', 'expense'),
      (uid, 'Suscripciones', 'tv',              '#EC4899', 'expense'),
      (uid, 'Salidas',       'beer',            '#EF4444', 'expense'),
      (uid, 'Otros gastos',  'pricetag',        '#64748B', 'expense'),
      (uid, 'Sueldo',        'cash',            '#16A34A', 'income'),
      (uid, 'Otros ingresos','add-circle',      '#0EA5E9', 'income');
  end if;
  return acc;
end $$;
revoke execute on function ensure_personal_setup() from public, anon;
grant execute on function ensure_personal_setup() to authenticated;

-- ===== 0005_categories_no_delete.sql =====
-- Las categorías personales se pueden crear pero no borrar (solo las de grupo, por su admin).
drop policy cat_delete on categories;
create policy cat_delete on categories for delete using (owner_id is null and is_group_admin(group_id));

-- ===== 0006_tx_audit.sql =====
-- Movimientos: nunca se borran de verdad. Eliminar = marcar; editar = marcar. Todo el grupo lo ve.
alter table transactions
  add column deleted_at timestamptz,
  add column deleted_by uuid references profiles(id),
  add column edited_at timestamptz,
  add column edited_by uuid references profiles(id);

drop policy tx_delete on transactions;

create function tx_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.deleted_at is not null then
    raise exception 'Este movimiento ya fue eliminado';
  end if;
  if new.deleted_at is not null then
    -- eliminar: solo se marca, el contenido no cambia
    new.amount := old.amount; new.category_id := old.category_id; new.note := old.note;
    new.type := old.type; new.occurred_on := old.occurred_on;
    new.deleted_at := now(); new.deleted_by := auth.uid();
  elsif (new.amount, new.category_id, new.note, new.type, new.occurred_on)
        is distinct from (old.amount, old.category_id, old.note, old.type, old.occurred_on) then
    new.edited_at := now(); new.edited_by := auth.uid();
  end if;
  return new;
end $$;
create trigger tx_audit_trg before update on transactions
  for each row execute function tx_audit();

-- Los saldos ignoran los eliminados.
drop view account_balances;
create view account_balances with (security_invoker = true) as
select a.id as account_id,
  a.initial_balance
  + coalesce(sum(case when t.type = 'income' then t.amount
                      when t.type = 'expense' then -t.amount
                      when t.type = 'transfer' then -t.amount end), 0)
  + coalesce((select sum(t2.amount) from transactions t2
              where t2.to_account_id = a.id and t2.type = 'transfer' and t2.deleted_at is null), 0) as balance
from accounts a
left join transactions t on t.account_id = a.id and t.deleted_at is null
group by a.id;

-- ===== 0007_notifications.sql =====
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

-- ===== 0008_purge_history.sql =====
-- El historial se conserva 4 meses. Cada día se borran los movimientos y avisos más antiguos.
-- El saldo no cambia: antes de borrar, el neto de lo borrado se suma al saldo inicial de la cuenta.
create extension if not exists pg_cron;

create function purge_old_history() returns void
language plpgsql security definer set search_path = public as $$
declare cutoff date := (current_date - interval '4 months')::date;
begin
  update accounts a set initial_balance = a.initial_balance + x.d
  from (
    select acc, sum(d) as d from (
      select account_id as acc,
             sum(case type when 'income' then amount when 'expense' then -amount when 'transfer' then -amount end) as d
        from transactions where occurred_on < cutoff and deleted_at is null group by account_id
      union all
      select to_account_id, sum(amount)
        from transactions where occurred_on < cutoff and deleted_at is null and type = 'transfer' group by to_account_id
    ) t group by acc
  ) x
  where a.id = x.acc;

  delete from transactions where occurred_on < cutoff;
  delete from notifications where created_at < now() - interval '4 months';
end $$;
revoke execute on function purge_old_history() from public, anon, authenticated;

select cron.schedule('purge-old-history', '0 4 * * *', 'select purge_old_history()');

-- ===== 0009_admin.sql =====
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

-- ===== 0010_currency_notifications.sql =====
-- Trackify: los avisos de movimientos usan la moneda de quien registra (la guardada en su perfil).
create or replace function currency_symbol(code text) returns text language sql immutable as $$
  select case code
    when 'PEN' then 'S/' when 'USD' then 'US$' when 'EUR' then '€' when 'CLP' then 'CLP$'
    when 'MXN' then 'MX$' when 'COP' then 'COL$' when 'ARS' then 'AR$' when 'BRL' then 'R$'
    when 'UYU' then '$U' when 'BOB' then 'Bs' when 'GBP' then '£' when 'JPY' then '¥'
    when 'CNY' then 'CN¥' when 'CAD' then 'CA$' when 'CHF' then 'CHF' when 'INR' then '₹'
    else code end;
$$;

drop function if exists money_text(numeric);
create or replace function money_text(n numeric, uid uuid default auth.uid()) returns text
language sql stable security definer set search_path = public as $$
  select currency_symbol(coalesce((select currency from profiles where id = uid), 'PEN')) || ' ' ||
         case when coalesce((select currency from profiles where id = uid), 'PEN') in ('CLP','COP','JPY')
              then to_char(n, 'FM999G999G999G990') else to_char(n, 'FM999G999G990D00') end;
$$;

create or replace function on_tx_notify() returns trigger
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

-- ===== 0011_admin_series.sql =====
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

-- ===== 0012_keepalive.sql =====
-- Trackify: función mínima para generar actividad en la base (evita la pausa del plan gratuito por inactividad).
-- Solo devuelve la hora del servidor; no lee ni escribe datos.
create or replace function keepalive() returns timestamptz
language sql stable security invoker set search_path = public as $$
  select now();
$$;
revoke execute on function keepalive() from public;
grant execute on function keepalive() to anon, authenticated;

-- ===== 0013_harden_money_text.sql =====
-- Trackify: endurece money_text(numeric, uuid). Es security definer y lee la moneda de un perfil,
-- por lo que no debe poder llamarse directamente desde la API con el uuid de otra persona.
-- Solo la usan los triggers (que corren con los privilegios del propietario).
revoke execute on function money_text(numeric, uuid) from public, anon, authenticated;
revoke execute on function currency_symbol(text) from public, anon, authenticated;

-- ===== 0014_hardening.sql =====
-- Trackify: endurecimiento adicional.

-- 1) Fotos: el bucket público solo acepta imágenes de hasta 5 MB (evita usarlo como almacenamiento libre).
update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/jpeg','image/png','image/webp']
 where id = 'photos';

-- 2) Auditoría a prueba de manipulación: nadie puede falsear quién creó, editó o eliminó un movimiento.
create or replace function tx_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.deleted_at is not null then
    raise exception 'Este movimiento ya fue eliminado';
  end if;
  -- campos de auditoría y autoría: solo los fija este trigger
  new.created_by := old.created_by;
  new.edited_at := old.edited_at; new.edited_by := old.edited_by;
  new.deleted_by := null;
  if new.deleted_at is not null then
    new.amount := old.amount; new.category_id := old.category_id; new.note := old.note;
    new.type := old.type; new.occurred_on := old.occurred_on;
    new.deleted_at := now(); new.deleted_by := auth.uid();
  elsif (new.amount, new.category_id, new.note, new.type, new.occurred_on)
        is distinct from (old.amount, old.category_id, old.note, old.type, old.occurred_on) then
    new.edited_at := now(); new.edited_by := auth.uid();
  end if;
  return new;
end $$;

-- ===== 0015_admin_users.sql =====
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

-- ===== 0016_savings_plans.sql =====
-- Trackify: planes de ahorro (personales o de grupo) con fecha meta y aportes.
-- La tabla goals ya existe (0001): name, target, saved, deadline, owner_id / group_id.
alter table goals add column if not exists created_by uuid default auth.uid() references profiles(id);
alter table goals add column if not exists start_date date not null default current_date;

create table goal_contributions (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references goals(id) on delete cascade,
  user_id uuid not null default auth.uid() references profiles(id),
  amount numeric(14,2) not null check (amount > 0),
  note text,
  contributed_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index on goal_contributions (goal_id, contributed_on desc);
alter table goal_contributions enable row level security;

create function can_read_goal(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from goals g where g.id = gid and (g.owner_id = auth.uid() or is_group_member(g.group_id)));
$$;
create function can_write_goal(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from goals g where g.id = gid and (g.owner_id = auth.uid() or can_write_group(g.group_id)));
$$;
revoke execute on function can_read_goal(uuid), can_write_goal(uuid) from public, anon;
grant execute on function can_read_goal(uuid), can_write_goal(uuid) to authenticated;

create policy gc_select on goal_contributions for select using (can_read_goal(goal_id));
create policy gc_insert on goal_contributions for insert with check (can_write_goal(goal_id) and user_id = auth.uid());
create policy gc_delete on goal_contributions for delete using (user_id = auth.uid() and can_write_goal(goal_id));

-- goals.saved siempre es la suma de los aportes: nadie lo edita a mano.
create function sync_goal_saved() returns trigger
language plpgsql security definer set search_path = public as $$
declare gid uuid := coalesce(new.goal_id, old.goal_id);
begin
  update goals set saved = coalesce((select sum(amount) from goal_contributions where goal_id = gid), 0) where id = gid;
  return null;
end $$;
create trigger goal_contrib_sync after insert or delete on goal_contributions
  for each row execute function sync_goal_saved();

create function lock_goal_saved() returns trigger
language plpgsql as $$
begin
  if pg_trigger_depth() = 1 then new.saved := old.saved; end if;
  return new;
end $$;
create trigger goal_lock_saved before update on goals
  for each row execute function lock_goal_saved();

-- ===== 0017_budgets_recurring.sql =====
-- Trackify: presupuestos por categoría (con alertas) y gastos recurrentes automáticos.

-- ───────── Presupuestos ─────────
-- Un presupuesto vale desde el mes en que se guarda hasta que se cambie (se usa el más reciente <= mes actual).
create unique index if not exists budgets_owner_cat_month on budgets (owner_id, category_id, month) where owner_id is not null;
create unique index if not exists budgets_group_cat_month on budgets (group_id, category_id, month) where group_id is not null;

-- Avisa a la persona cuando un gasto suyo lleva una categoría al 80 % o al 100 % del presupuesto.
create function on_budget_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare uid uuid; cat_name text; limit_amt numeric; spent numeric; prev numeric; m date := date_trunc('month', new.occurred_on)::date;
begin
  begin
    if new.type <> 'expense' or new.category_id is null then return new; end if;
    select owner_id into uid from accounts where id = new.account_id;
    if uid is null then return new; end if;
    select b.amount into limit_amt from budgets b
      where b.owner_id = uid and b.category_id = new.category_id and b.month <= m
      order by b.month desc limit 1;
    if limit_amt is null or limit_amt <= 0 then return new; end if;
    select coalesce(sum(t.amount), 0) into spent from transactions t join accounts a on a.id = t.account_id
      where a.owner_id = uid and t.category_id = new.category_id and t.type = 'expense' and t.deleted_at is null
        and date_trunc('month', t.occurred_on) = date_trunc('month', new.occurred_on);
    prev := spent - new.amount;
    select name into cat_name from categories where id = new.category_id;
    if prev < limit_amt and spent >= limit_amt then
      perform notify_users(array[uid], 'budget', 'Presupuesto superado', 'Llegaste al 100% del presupuesto de ' || coalesce(cat_name, 'una categoría') || ' (' || money_text(limit_amt, uid) || ').', jsonb_build_object('category_id', new.category_id));
    elsif prev < limit_amt * 0.8 and spent >= limit_amt * 0.8 then
      perform notify_users(array[uid], 'budget', 'Vas por el 80% del presupuesto', 'Ya usaste el 80% del presupuesto de ' || coalesce(cat_name, 'una categoría') || ' (' || money_text(limit_amt, uid) || ').', jsonb_build_object('category_id', new.category_id));
    end if;
  exception when others then
    null; -- una alerta fallida nunca debe impedir guardar el movimiento
  end;
  return new;
end $$;
create trigger tx_budget_check after insert on transactions for each row execute function on_budget_check();

-- ───────── Gastos recurrentes ─────────
-- Crea los movimientos vencidos de las reglas activas y adelanta su próxima fecha. Corre cada día (pg_cron).
create function run_recurring() returns integer
language plpgsql security definer set search_path = public as $$
declare r record; n integer := 0; own uuid; guard integer;
begin
  for r in select * from recurring_rules where active and next_date <= current_date loop
    select coalesce(a.owner_id, g.created_by) into own from accounts a left join groups g on g.id = a.group_id where a.id = r.account_id;
    guard := 0;
    while r.next_date <= current_date and guard < 400 loop
      insert into transactions (account_id, category_id, type, amount, note, occurred_on, created_by)
        values (r.account_id, r.category_id, r.type, r.amount, coalesce(r.note, 'Recurrente'), r.next_date, own);
      n := n + 1; guard := guard + 1;
      r.next_date := case r.frequency
        when 'daily' then r.next_date + 1
        when 'weekly' then r.next_date + 7
        when 'monthly' then (r.next_date + interval '1 month')::date
        else (r.next_date + interval '1 year')::date end;
    end loop;
    update recurring_rules set next_date = r.next_date where id = r.id;
  end loop;
  return n;
end $$;
revoke execute on function run_recurring() from public, anon, authenticated;
select cron.schedule('run-recurring', '10 4 * * *', 'select run_recurring()');

-- ===== 0018_delete_account.sql =====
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

-- ===== 0019_accounts_transfers.sql =====
-- Trackify: varias cuentas personales (efectivo, banco, tarjeta, ahorros) y transferencias entre ellas.
-- Una transferencia solo puede mover dinero entre cuentas de la misma persona, y solo ella puede crearla.
alter policy tx_insert on transactions with check (
  can_write_account(account_id)
  and created_by = auth.uid()
  and (type = 'transfer') = (to_account_id is not null)
  and (
    to_account_id is null
    or (
      to_account_id <> account_id
      and exists (
        select 1 from accounts a join accounts b on b.owner_id = a.owner_id
        where a.id = transactions.account_id and b.id = transactions.to_account_id and a.owner_id = auth.uid()
      )
    )
  )
);

-- ===== 0020_tx_integrity.sql =====
-- Trackify: un movimiento nunca cambia de cuenta (lo personal se queda personal y lo de la familia, en la familia),
-- y una transferencia nunca cambia de origen ni destino. Solo se pueden editar monto, nota, categoría y fecha.
create or replace function tx_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.deleted_at is not null then
    raise exception 'Este movimiento ya fue eliminado';
  end if;
  -- campos de auditoría, autoría y cuentas: solo los fija este trigger
  new.created_by := old.created_by;
  new.account_id := old.account_id;
  new.to_account_id := old.to_account_id;
  new.edited_at := old.edited_at; new.edited_by := old.edited_by;
  new.deleted_by := null;
  if new.deleted_at is not null then
    new.amount := old.amount; new.category_id := old.category_id; new.note := old.note;
    new.type := old.type; new.occurred_on := old.occurred_on;
    new.deleted_at := now(); new.deleted_by := auth.uid();
  elsif (new.amount, new.category_id, new.note, new.type, new.occurred_on)
        is distinct from (old.amount, old.category_id, old.note, old.type, old.occurred_on) then
    new.edited_at := now(); new.edited_by := auth.uid();
  end if;
  return new;
end $$;

-- ===== 0021_monthly_totals.sql =====
-- Trackify: totales mensuales para que el reporte anual sobreviva a la limpieza de 4 meses.
-- Antes de borrar movimientos viejos, su suma por mes, tipo y categoría se guarda aquí (solo cifras, sin notas).
create table monthly_totals (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  month date not null,
  type tx_type not null,
  category_id uuid references categories(id) on delete set null,
  total numeric(14,2) not null
);
create unique index monthly_totals_key on monthly_totals (account_id, month, type, (coalesce(category_id, '00000000-0000-0000-0000-000000000000'::uuid)));
alter table monthly_totals enable row level security;
create policy monthly_totals_select on monthly_totals for select using (can_read_account(account_id));
revoke all on monthly_totals from anon, authenticated;
grant select on monthly_totals to authenticated;

create or replace function purge_old_history() returns void
language plpgsql security definer set search_path = public as $$
declare cutoff date := (current_date - interval '4 months')::date;
begin
  -- 1) se guarda el resumen mensual de lo que se va a borrar
  insert into monthly_totals (account_id, month, type, category_id, total)
    select account_id, date_trunc('month', occurred_on)::date, type, category_id, sum(amount)
      from transactions
     where occurred_on < cutoff and deleted_at is null and type in ('income', 'expense')
     group by 1, 2, 3, 4
  on conflict (account_id, month, type, (coalesce(category_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  do update set total = monthly_totals.total + excluded.total;

  -- 2) el saldo no cambia: el neto de lo borrado pasa al saldo inicial de la cuenta
  update accounts a set initial_balance = a.initial_balance + x.d
  from (
    select acc, sum(d) as d from (
      select account_id as acc,
             sum(case type when 'income' then amount when 'expense' then -amount when 'transfer' then -amount end) as d
        from transactions where occurred_on < cutoff and deleted_at is null group by account_id
      union all
      select to_account_id, sum(amount)
        from transactions where occurred_on < cutoff and deleted_at is null and type = 'transfer' group by to_account_id
    ) t group by acc
  ) x
  where a.id = x.acc;

  delete from transactions where occurred_on < cutoff;
  delete from notifications where created_at < now() - interval '4 months';
  delete from monthly_totals where month < (current_date - interval '3 years')::date;
end $$;
revoke execute on function purge_old_history() from public, anon, authenticated;

-- Nadie borra movimientos "de verdad" desde la app: se marcan como Eliminado (queda el registro).
revoke delete on transactions from anon, authenticated;
