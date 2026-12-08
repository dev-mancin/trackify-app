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
