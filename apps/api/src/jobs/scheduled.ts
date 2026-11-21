import { createAiRouter, type AiEnv } from '../features/ai/router';
import { processPending, processScreenRetries } from '../features/conversation/pending';
import { runNudges } from '../features/nudges/service';
import { sendWeeklyCheckInReminders } from '../features/reminders/weekly';
import { purgeRateLimits } from '../lib/rateLimit';
import { createPrismaClient } from '../lib/prisma';

/**
 * Everything that runs on a timer. The Worker's cron trigger calls this every five minutes; on another host
 * any scheduler (cron, a queue worker) can call the same function. It needs only the database and the
 * environment, not the HTTP layer.
 */
export type JobEnv = { DB: D1Database; RESEND_API_KEY?: string; EMAIL_FROM?: string; SUPPORT_INBOX?: string } & AiEnv;

export async function runScheduledJobs(env: JobEnv, now: Date = new Date()) {
  const db = createPrismaClient(env.DB);
  const results: Record<string, unknown> = {};
  try {
    // Messages the coach could not answer yet. Cheap when there are none.
    const deps = { db, d1: env.DB, router: createAiRouter(env), defer: (task: Promise<unknown>) => void task.catch(() => undefined), supportEnv: env };
    try { results.pending = await processPending(deps); }
    catch (error) { console.error('job.pending.failed', { name: error instanceof Error ? error.name : 'unknown' }); }
    // Messages whose safety and fact screening failed the first time.
    try { results.screenRetries = await processScreenRetries(deps); }
    catch (error) { console.error('job.screen-retry.failed', { name: error instanceof Error ? error.name : 'unknown' }); }

    // Conversations the coach starts: plan follow-ups, the weekly check-in, conversation topics.
    try { results.nudges = await runNudges(deps); }
    catch (error) { console.error('job.nudges.failed', { name: error instanceof Error ? error.name : 'unknown' }); }

    // The weekly email and housekeeping only need to run once an hour.
    if (now.getUTCMinutes() < 5) {
      try { await sendWeeklyCheckInReminders(env); }
      catch (error) { console.error('job.reminders.failed', { name: error instanceof Error ? error.name : 'unknown' }); }
      try { results.purged = await purgeRateLimits(db); }
      catch (error) { console.error('job.purge.failed', { name: error instanceof Error ? error.name : 'unknown' }); }
    }
  } finally {
    await db.$disconnect();
  }
  return results;
}
