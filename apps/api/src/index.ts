import { Hono } from 'hono';
import { authRoutes } from './features/auth/routes';
import { childrenRoutes } from './features/children/routes';
import { conversationRoutes } from './features/conversation/routes';
import { supportRoutes } from './features/support/routes';
import { reminderRoutes } from './features/reminders/routes';
import { sendWeeklyCheckInReminders } from './features/reminders/weekly';
import { memoryRoutes } from './features/memory/routes';
import { behaviorRoutes } from './features/behavior/routes';
import { createPrismaClient, type DatabaseClient } from './lib/prisma';

type Bindings = {
  DB: D1Database;
  AI: Ai;
  AI_PROVIDER?: string;
  AI_MODEL?: string;
  GEMINI_API_KEY?: string;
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

app.onError((error, c) => {
  console.error('request.failed', { name: error instanceof Error ? error.name : 'unknown' });
  return c.json({ error: 'Something went wrong. Please try again.' }, 500);
});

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
app.route('/v1/children', memoryRoutes);
app.route('/v1/children', behaviorRoutes);
app.route('/v1/support', supportRoutes);
app.route('/v1/reminders', reminderRoutes);

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    ctx.waitUntil(sendWeeklyCheckInReminders(env));
  },
} satisfies ExportedHandler<Bindings>;
