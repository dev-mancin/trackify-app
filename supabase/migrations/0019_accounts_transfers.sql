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
