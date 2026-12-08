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
