-- Trackify: endurece money_text(numeric, uuid). Es security definer y lee la moneda de un perfil,
-- por lo que no debe poder llamarse directamente desde la API con el uuid de otra persona.
-- Solo la usan los triggers (que corren con los privilegios del propietario).
revoke execute on function money_text(numeric, uuid) from public, anon, authenticated;
revoke execute on function currency_symbol(text) from public, anon, authenticated;
