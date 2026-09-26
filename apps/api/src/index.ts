import { Hono } from 'hono';
import { authRoutes } from './features/auth/routes';
import { childrenRoutes } from './features/children/routes';
import { conversationRoutes } from './features/conversation/routes';
import { supportRoutes } from './features/support/routes';
import { createPrismaClient, type DatabaseClient } from './lib/prisma';

type Bindings = {
  DB: D1Database;
  AI: Ai;
  AI_PROVIDER?: string;
  AI_MODEL?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  SUPPORT_INBOX?: string;
  ENVIRONMENT?: 'development' | 'staging' | 'production';
};

type Variables = {
  prisma: DatabaseClient;
  userId: string;
};

const app = new Hono<{ Bindings: Bindings; Variables: Variables }>();

app.use('*', async (c, next) => {
  const prisma = createPrismaClient(c.env.DB);
  c.set('prisma', prisma);
  try {
    await next();
  } finally {
    await prisma.$disconnect();
  }
});

app.get('/', (c) => c.json({ name: 'Raise Safe API', status: 'ok' }));

app.get('/v1/health', async (c) => {
  try {
    await c.get('prisma').$queryRaw`SELECT 1`;
    return c.json({ status: 'ok' });
  } catch {
    return c.json({ status: 'degraded' }, 503);
  }
});

app.route('/v1/auth', authRoutes);
app.route('/v1/children', childrenRoutes);
app.route('/v1/children', conversationRoutes);
app.route('/v1/support', supportRoutes);

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, _env: Bindings, _ctx: ExecutionContext) {
    // Week 2: enqueue due weekly check-ins. Keep this handler idempotent.
  },
} satisfies ExportedHandler<Bindings>;
