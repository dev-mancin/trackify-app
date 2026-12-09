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
