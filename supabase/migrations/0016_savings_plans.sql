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
