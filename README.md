# Finanzas de yo

App web personal de finanzas (Next.js + Supabase). UI en español rioplatense, mobile-first.

## Requisitos

- Node 22+
- Docker (solo para correr Supabase en local)

## Variables de entorno

Copiá `.env.example` a `.env.local` y completá:

| Variable | De dónde sale |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → Data API (o `npx supabase status` en local) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys → Publishable key |

Las mismas dos variables van en Vercel (Project → Settings → Environment Variables).

## Comandos

```bash
npm install
npx supabase start      # Postgres + Auth locales (necesita Docker)
npm run dev             # http://localhost:3000
npm test                # tests de lib/domain (Vitest)
npm run typecheck
npm run lint
npm run build
```

## Base de datos

Las migraciones están en `supabase/migrations`. Para aplicarlas al proyecto en la nube:

```bash
npx supabase login
npx supabase link --project-ref <ref-del-proyecto>
npx supabase db push
```

Después de cambiar el esquema, regenerá los tipos con
`npx supabase gen types typescript --linked > lib/supabase/database.types.ts`.

## Estructura

- `app/(auth)` login · `app/(app)` pantallas con navegación inferior
- `lib/domain` lógica de negocio pura, con tests
- `lib/supabase` clientes (server / browser), sesión y tipos generados
- `lib/queries` lecturas · `lib/validation` esquemas Zod
- `lib/actions` Server Actions
- `proxy.ts` refresco de sesión y redirección al login
- `supabase/migrations` migraciones SQL versionadas

## Notificaciones y cron diario

La app es una PWA instalable y manda avisos por Web Push una vez por día.

Variables de entorno (en Vercel → Settings → Environment Variables, y en `.env.local` si probás local):

| Variable | Para qué |
| --- | --- |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Clave pública VAPID (la usa el navegador para suscribirse). |
| `VAPID_PRIVATE_KEY` | Clave privada VAPID. Solo servidor. |
| `VAPID_SUBJECT` | Contacto que exige Web Push, por ejemplo `mailto:vos@ejemplo.com`. |
| `CRON_SECRET` | Secreto del cron: Vercel lo manda solo en `Authorization: Bearer …`. |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave secreta de Supabase. Solo servidor: la usa el cron, que corre sin sesión. |

- Las claves VAPID se generan con `npx web-push generate-vapid-keys`.
- El cron está en `vercel.json`: llama a `/api/cron/daily` a las 12:00 UTC (9:00 en Argentina).
- El cron lee con la clave secreta (sin RLS), así que `lib/supabase/admin.ts` filtra cada consulta por `user_id`.
- El service worker (`public/sw.js`) solo maneja notificaciones; no hay modo offline.
- Para probar el cron a mano: `curl -H "Authorization: Bearer $CRON_SECRET" https://TU-APP.vercel.app/api/cron/daily`.

## Exportar y respaldar

En **Más → Datos**:

- **Exportar movimientos (CSV)**: todos los movimientos, con `;` como separador y coma decimal (se abre directo en Excel en español o en Google Sheets).
- **Backup completo (JSON)**: todas tus tablas tal como están en la base (montos en centavos). No incluye las suscripciones de notificaciones. El plan gratis de Supabase no hace copias automáticas, así que conviene bajarlo cada tanto.

Las dos descargas piden sesión y pasan por RLS, igual que el resto de la app.
