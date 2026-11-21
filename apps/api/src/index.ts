import { Hono } from 'hono';
import { authRoutes } from './features/auth/routes';
import { childrenRoutes } from './features/children/routes';
import { conversationRoutes, familyConversationRoutes } from './features/conversation/routes';
import { planRoutes } from './features/guidance/routes';
import { supportRoutes } from './features/support/routes';
import { reminderRoutes } from './features/reminders/routes';
import { notificationRoutes } from './features/nudges/routes';
import { runScheduledJobs } from './jobs/scheduled';
import { memoryRoutes } from './features/memory/routes';
import { behaviorRoutes } from './features/behavior/routes';
import { createAiRouter } from './features/ai/router';
import { createPrismaClient, type DatabaseClient } from './lib/prisma';

type Bindings = {
  DB: D1Database;
  AI_PROVIDER?: string;
  OPENAI_API_KEY?: string;
  AI_COACH_MODEL?: string;
  AI_SCREENER_MODEL?: string;
  AI_PLAN_MODEL?: string;
  AI_SUMMARIZER_MODEL?: string;
  AI_COACH_FALLBACK_MODEL?: string;
  AI_SCREENER_FALLBACK_MODEL?: string;
  AI_PLAN_FALLBACK_MODEL?: string;
  AI_SUMMARIZER_FALLBACK_MODEL?: string;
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
    // Whether the coach has a model to talk to. Only yes or no: the key itself is never reported.
    return c.json({ status: 'ok', ai: createAiRouter(c.env).configured });
  } catch {
    return c.json({ status: 'degraded' }, 503);
  }
});

app.route('/v1/auth', authRoutes);
app.route('/v1/children', childrenRoutes);
app.route('/v1/children', conversationRoutes);
app.route('/v1/conversation', familyConversationRoutes);
app.route('/v1/children', planRoutes);
app.route('/v1/children', memoryRoutes);
app.route('/v1/children', behaviorRoutes);
app.route('/v1/support', supportRoutes);
app.route('/v1/reminders', reminderRoutes);
app.route('/v1/notifications', notificationRoutes);

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    ctx.waitUntil(runScheduledJobs(env, new Date(_controller.scheduledTime)));
  },
} satisfies ExportedHandler<Bindings>;
