# Seguridad

## Qué es público y qué no
- Este repositorio **no contiene** URL, claves ni datos de ningún proyecto Supabase real. Cada persona usa el suyo.
- La clave `anon` de Supabase está pensada para ir dentro de la app: la protección real son las políticas **Row Level Security** (activas en todas las tablas) y las funciones `security definer` con permisos revocados a `anon`.
- **Nunca** pongas la clave `service_role` en `app/.env` ni en el código: saltaría toda la seguridad.
- El correo del administrador **no** está en el repositorio: se registra solo en tu base con un `insert` manual (ver README).

## Reportar una vulnerabilidad
Abre un aviso privado en la pestaña *Security > Report a vulnerability* de este repositorio. No publiques detalles en un issue abierto.
