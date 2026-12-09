# Trackify

**Tus gastos, solos o en familia.** App gratuita y de código abierto para Android y iPhone: lleva tus finanzas personales y comparte gastos en grupo con tu pareja, hijos o familia, con avisos en el celular.

> Desarrollado por **dev-mancin**

## Qué hace

- **Gastos e ingresos personales**: registra movimientos con monto, categoría y nota. Ve tu saldo, tus ingresos y gastos del mes y el gasto por categoría.
- **Categorías propias**: crea las que necesites. Una vez creadas no se pueden borrar, para mantener el historial.
- **Grupos familiares**: crea un grupo, invita con un código y registra gastos compartidos en la cuenta del grupo.
- **Notificaciones**: avisos cuando alguien del grupo registra un gasto o ingreso, edita o elimina un movimiento, o se une al grupo.
- **Transparencia**: un movimiento editado o eliminado nunca se borra; queda marcado con una etiqueta (naranja "Editado", roja "Eliminado") visible para todo el grupo.
- **Historial de 4 meses**: los movimientos y avisos se conservan 4 meses y luego se borran solos (el saldo no cambia).
- **Monedas**: 16 monedas (PEN, USD, EUR, CLP, MXN, COP, ARS, BRL…). Todos los montos y los avisos del grupo usan tu moneda; se guarda en tu perfil. No convierte valores.
- **Panel de administrador**: estadísticas de uso, lista de usuarios y avisos. Reportes por día, semana, mes y año, planes de ahorro con fecha meta, presupuestos con alertas, gastos recurrentes automáticos, búsqueda y exportación a CSV. Solo para el correo registrado como administrador.
- **Web instalable (PWA)**: la misma app en navegador, responsiva para celular y PC.
- **Personalización**: modo claro y oscuro, 10 colores de acento, foto de perfil y foto de grupo.

## Tecnología

| Parte | Herramienta |
| --- | --- |
| App móvil | Expo (React Native) + TypeScript, expo-router |
| Animaciones y vidrio | react-native-reanimated, expo-blur, Skia |
| Datos y sesión | TanStack Query + Supabase (Postgres, Auth, Storage, Realtime) |
| Seguridad | Row Level Security en todas las tablas |
| Notificaciones | Notificaciones push de Expo + `pg_net` desde la base de datos |

Todo funciona con planes gratuitos.

## Estructura

```
app/        App móvil y web (Expo)
supabase/   Migraciones SQL (esquema, RLS, funciones, triggers) y setup-all.sql
web/        Sitio web de presentación (HTML estático)
```

## Probarla sin configurar nada (modo demo)

```bash
cd app
npm install
npx expo start        # pulsa "w" para abrir en el navegador
```

Sin archivo `.env` la app arranca en **modo demo** con datos de ejemplo. Nada se guarda ni se conecta a ningún servidor.

## Conectarla a tu propio Supabase

Este repositorio no incluye ninguna base de datos: **tú creas la tuya** (gratis) y la conectas en 6 pasos.

### 1. Crear el proyecto
1. Entra en [supabase.com](https://supabase.com), crea una cuenta y un proyecto nuevo (plan Free). Guarda la contraseña de la base.
2. Espera a que termine de crearse (1-2 minutos).

### 2. Habilitar extensiones
En **Database > Extensions** activa:
- `pg_net`: envía las notificaciones push a Expo desde la base.
- `pg_cron`: borra automáticamente el historial de más de 4 meses.

### 3. Crear las tablas y funciones
En **SQL Editor > New query**:
- Opción rápida: pega todo el contenido de [`supabase/setup-all.sql`](supabase/setup-all.sql) y pulsa **Run**.
- Opción por pasos: ejecuta en orden `supabase/migrations/0001` a `0014`.

Esto crea las 14 tablas con Row Level Security (y una auditoría de movimientos a prueba de manipulación), las funciones, los triggers, el bucket público `photos` para fotos y las reglas de acceso. Si Supabase avisa de "destructive operation" (por los `drop function if exists`), confirma: es seguro en una base nueva.

### 4. Copiar URL y clave
En **Project Settings > API** copia:
- **Project URL** (`https://xxxx.supabase.co`)
- **anon / publishable key**

> Usa solo la clave `anon`. **Nunca** la `service_role`.

### 5. Configurar la app
```bash
cd app
cp .env.example .env      # en PowerShell: Copy-Item .env.example .env
```
Edita `.env`:
```
EXPO_PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=tu-clave-anon
```
Reinicia con `npx expo start -c`. El archivo `.env` está en `.gitignore` y no se sube al repositorio.

### 6. Autenticación (correo)
En **Authentication**:
- **Providers > Email**: déjalo activo. Para probar rápido puedes desactivar *Confirm email*; si lo dejas activo, los usuarios deben abrir el enlace del correo.
- **URL Configuration > Site URL**: pon la dirección donde publiques la versión web (o `http://localhost:8081` en desarrollo) para que el enlace de confirmación apunte bien.

### Administrador (opcional)
El panel de administrador solo lo ve el correo que tú registres. Primero crea esa cuenta desde la app (y confírmala) y luego, en el SQL Editor:

```sql
insert into app_admin_emails (email) values ('tu-correo@ejemplo.com');
```

Se comprueba con el correo confirmado del token, no con datos que el usuario pueda editar.

### Notificaciones push (opcional)
Los avisos con la app abierta funcionan siempre. Para push con la app cerrada necesitas una compilación propia (no Expo Go en Android) y un `projectId` de Expo (`npx eas init`, gratis). En Android también configura FCM según la [guía de Expo](https://docs.expo.dev/push-notifications/overview/).

### Evitar que se pause (plan Free)
Supabase pausa los proyectos gratuitos tras ~7 días sin actividad. La migración `0012` crea la función `keepalive()`; puedes llamarla cada pocos días con un cron externo (por ejemplo GitHub Actions) haciendo `POST {URL}/rest/v1/rpc/keepalive` con las cabeceras `apikey` y `Authorization: Bearer <anon key>`.

## Compilar

**Web (PWA)**
```bash
cd app
npm run export:web      # genera app/dist con la corrección para iPhone
```
Publica `dist/` en Vercel, Netlify o similar. Ojo: el `.env` se incrusta en la compilación, así que **no** subas `dist/` a un repositorio público si usas tus claves.

**Android (APK)**
```bash
cd app
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease
# APK en android/app/build/outputs/apk/release/
```
Requiere JDK 17+ y el SDK de Android. En Windows, compila desde una ruta corta (por ejemplo `C:	k`) para no superar el límite de 260 caracteres.

**iPhone**: el IPA se compila en macOS con Xcode o con EAS Build y requiere cuenta de Apple Developer. Mientras tanto puedes instalar la versión web desde Safari (Compartir > Añadir a pantalla de inicio).

## Seguridad
Lee [SECURITY.md](SECURITY.md). Resumen: la clave `anon` es pública por diseño; la seguridad está en RLS y en funciones con permisos restringidos. No subas tu `.env`.

## Estado del proyecto

En desarrollo activo. Pendientes: presupuestos y metas, reparto de gastos entre miembros, gastos recurrentes y enlace de confirmación de correo.

## Licencia

[GNU AGPL-3.0](LICENSE). Puedes usar, estudiar y mejorar el código; si lo ofreces como servicio en red debes publicar tus cambios.
