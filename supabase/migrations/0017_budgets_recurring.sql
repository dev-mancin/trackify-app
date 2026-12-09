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
