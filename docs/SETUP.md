# Local setup

## API

```powershell
pnpm --filter @raise-safe/api prisma:generate
pnpm --filter @raise-safe/api exec wrangler d1 migrations apply raise-safe-development --local
pnpm dev:api
```

The Worker runs at `http://127.0.0.1:8787`.

## Mobile

```powershell
pnpm dev:mobile
```

The mobile app defaults to the deployed Cloudflare Worker at `https://raise-safe-api.prome.workers.dev`. For local testing, copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL` to a reachable local API URL (for example, `http://10.0.2.2:8787` on an Android emulator).

## Verified baseline

- Local D1 migration `0001_initial.sql` applies.
- `GET /v1/health` returns `ok`.
- Prisma Client is generated from `apps/api/prisma/schema.prisma` and accesses D1 through `@prisma/adapter-d1`.
- Parent signup, login, authenticated child creation, and child listing are implemented and use Prisma ORM.
- The Expo app stores the session token with Expo SecureStore, restores valid sessions when the app opens, and lists the signed-in parent’s children.

## Schema changes

1. Update `apps/api/prisma/schema.prisma`.
2. Generate SQL using `pnpm --filter @raise-safe/api db:diff` and save the reviewed result as the next numbered file under `apps/api/migrations/d1`.
3. Apply that migration with Wrangler locally, then remotely only after review.

Prisma does not apply D1 migrations directly. Wrangler remains the source of truth for applying migration files to Cloudflare D1.
