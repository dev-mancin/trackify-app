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
