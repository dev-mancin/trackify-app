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
