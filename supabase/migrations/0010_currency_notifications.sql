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
