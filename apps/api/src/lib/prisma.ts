import { PrismaD1 } from '@prisma/adapter-d1';
import { PrismaClient } from '../generated/prisma/client';

/**
 * Creates a request-scoped client. D1 bindings belong to the active Worker
 * request, so do not cache this client in module scope.
 */
export function createPrismaClient(database: D1Database) {
  return new PrismaClient({ adapter: new PrismaD1(database) });
}

export type DatabaseClient = ReturnType<typeof createPrismaClient>;
