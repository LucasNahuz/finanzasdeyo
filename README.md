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
