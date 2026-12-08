-- Las categorías personales se pueden crear pero no borrar (solo las de grupo, por su admin).
drop policy cat_delete on categories;
create policy cat_delete on categories for delete using (owner_id is null and is_group_admin(group_id));
