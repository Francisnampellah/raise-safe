# Raise Safe

Mobile-first AI parenting coach MVP.

## Development

1. Install dependencies: `pnpm install`
2. Start the Worker API: `pnpm dev:api`
3. Start the Expo app: `pnpm dev:mobile`

The API uses Cloudflare D1 through Prisma ORM during development. Prisma's schema is in `apps/api/prisma/schema.prisma`; Wrangler owns applying D1 SQL migrations. Do not add real secrets to source control; use `apps/api/.dev.vars` locally and Wrangler secrets after deployment.
