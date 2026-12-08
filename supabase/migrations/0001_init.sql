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
