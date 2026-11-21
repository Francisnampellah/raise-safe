# Moving off Cloudflare

The API is planned to move from a Cloudflare Worker with D1 to an ordinary REST API project. This note lists what is tied to Cloudflare today so the move is a checklist, and the rules new code follows so the list does not grow.

## Rules for new code

- Put logic in plain functions that take a Prisma `db` (and small interfaces), not `c.env.DB`, `c.executionCtx` or a binding.
- Keep Cloudflare entry points thin: `fetch`, `scheduled` and `waitUntil` only call into shared functions.
- Prefer Prisma over raw D1 SQL. Keep state such as rate limits in database tables, not Workers KV or rate-limit bindings.
- Read configuration only by environment variable name. No model names or secrets in feature code.

## Already portable

- `features/ai/` (model router, OpenAI adapter): plain `fetch`, no bindings.
- `features/conversation/turn.ts`, `pending.ts`, `context.ts`, `summary.ts`: take a Prisma client and a router. The only exception is the `d1` handle noted below.
- `features/guidance/`: Prisma only.
- `jobs/scheduled.ts`: `runScheduledJobs(env, now)` has no HTTP or Worker types in its logic. Any scheduler can call it every five minutes.
- `lib/rateLimit.ts`: counters in the `rate_limits` table, client address from standard headers.

## Still tied to Cloudflare

| Where | What | What to do on the new host |
| --- | --- | --- |
| `lib/prisma.ts` | `PrismaD1` adapter and a per-request client | Use the normal Prisma client for the new database (the schema is already SQLite or Postgres compatible). |
| `index.ts` | Worker `fetch` and `scheduled` exports, `Bindings` type | Replace with the framework's server start and a scheduler that calls `runScheduledJobs`. Hono itself runs on Node. |
| `deferrer` in `conversation/routes.ts` | `c.executionCtx.waitUntil` | Run the task without awaiting it, or use a job queue. |
| Raw SQL via `env.DB.prepare` | `auth/service.ts`, `behavior/service.ts`, `children/service.ts`, `memory/routes.ts`, `reminders/*`, `support/routes.ts` (about 30 statements) | Convert to Prisma calls. Do this before the move; it is the main piece of work. |
| `d1` argument in `TurnDeps` and `buildCoachContext` | Passes the raw handle to the raw-SQL helpers above | Disappears once those helpers use Prisma. |
| `wrangler.jsonc`, `src/env.d.ts` | Worker config, generated binding types | Replace with `.env` and a typed config module. |
| `migrations/d1/*.sql` | Applied by `wrangler d1 migrations` | Apply the same SQL with the new database's migration tool. The generated Prisma client is committed. |
| Secrets | `wrangler secret put` | Environment variables or the host's secret store. |

## Order of work when the time comes

1. Convert the remaining raw SQL to Prisma and drop the `d1` handle.
2. Swap `lib/prisma.ts` for a normal client.
3. Add a server entry point and call `runScheduledJobs` from a scheduler.
4. Move configuration to environment variables and apply the migrations.
