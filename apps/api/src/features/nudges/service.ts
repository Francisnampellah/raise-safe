import type { DatabaseClient } from '../../lib/prisma';
import { asLanguage, type Language } from '../../lib/language';
import type { AiRouter } from '../ai/router';
import { buildCoachContext } from '../conversation/context';
import { archiveIfIdle } from '../conversation/archive';
import { composeNudge } from './compose';
import { sendPush } from './push';
import { DEFAULT_TIMEZONE, FOLLOW_UP_EXPIRES_MS, decideNudge, isWakingHour, type NudgeKind, type Rhythm } from './rules';

/**
 * Starts conversations on the coach's side: follow-ups on plans, the weekly check-in, and conversation topics.
 * Runs from the scheduled job. Each message is stored in the chat first and then announced by push, so the chat is
 * always the source of truth and a failed push loses nothing.
 */
export type NudgeDeps = { db: DatabaseClient; d1: D1Database; router: AiRouter; fetchImpl?: typeof fetch };

/** The next follow-up that is ready, dropping ones that are too old or whose plan was already rated. */
async function nextDueFollowUp(db: DatabaseClient, userId: string, now: Date) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const due = await db.nudge.findFirst({ where: { userId, kind: 'followup', status: 'scheduled', dueAt: { lte: now } }, orderBy: { dueAt: 'asc' } });
    if (!due) return null;
    if (now.getTime() - due.dueAt.getTime() > FOLLOW_UP_EXPIRES_MS) { await db.nudge.update({ where: { id: due.id }, data: { status: 'expired' } }); continue; }
    if (due.planId && (await db.activityFeedback.count({ where: { planId: due.planId } })) > 0) { await db.nudge.update({ where: { id: due.id }, data: { status: 'skipped' } }); continue; }
    return due;
  }
  return null;
}

export type NudgeCounts = { considered: number; sent: number };

export async function runNudges(deps: NudgeDeps, now: Date = new Date(), options: { limit?: number } = {}): Promise<NudgeCounts> {
  const { db } = deps;
  const users = await db.user.findMany({ where: { nudgeRhythm: { not: 'off' }, children: { some: {} } }, select: { id: true, language: true, nudgeRhythm: true, createdAt: true }, take: options.limit ?? 500 });
  let sent = 0;
  for (const user of users) {
    try { if (await nudgeOne(deps, user, now)) sent += 1; }
    catch (error) { console.error('nudges.user.failed', { name: error instanceof Error ? error.name : 'unknown' }); }
  }
  return { considered: users.length, sent };
}

async function nudgeOne(deps: NudgeDeps, user: { id: string; language: string; nudgeRhythm: string; createdAt: Date }, now: Date): Promise<boolean> {
  const { db } = deps;
  const weekly = await db.weeklyReminderPreference.findUnique({ where: { userId: user.id } });
  const timezone = weekly && weekly.timezone !== 'UTC' ? weekly.timezone : DEFAULT_TIMEZONE;
  // Cheap checks first: most users, most of the time, have nothing to do.
  if (!isWakingHour(now, timezone)) return false;
  const lastSent = await db.nudge.findFirst({ where: { userId: user.id, status: 'sent' }, orderBy: { sentAt: 'desc' }, select: { sentAt: true } });

  const [lastCheckIn, lastParent, dueFollowUp] = await Promise.all([
    db.nudge.findFirst({ where: { userId: user.id, status: 'sent', kind: 'checkin' }, orderBy: { sentAt: 'desc' }, select: { sentAt: true } }),
    db.conversationMessage.findFirst({ where: { role: 'parent', conversation: { userId: user.id } }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
    nextDueFollowUp(db, user.id, now),
  ]);
  const unanswered = await db.nudge.count({ where: { userId: user.id, status: 'sent', ...(lastParent ? { sentAt: { gt: lastParent.createdAt } } : {}) } });

  const decision = decideNudge({
    now, rhythm: (user.nudgeRhythm === 'light' ? 'light' : 'normal') as Rhythm, timezone, accountCreatedAt: user.createdAt,
    lastSentAt: lastSent?.sentAt ?? null, lastCheckInNudgeAt: lastCheckIn?.sentAt ?? null, unanswered,
    dueFollowUp: dueFollowUp ? { id: dueFollowUp.id } : null,
    weekly: weekly ? { enabled: weekly.enabled, weekday: weekly.weekday, hour: weekly.hour } : null,
  });
  if (!decision) return false;
  return deliver(deps, user, decision.kind, decision.kind === 'followup' ? dueFollowUp : null, now);
}

async function deliver(deps: NudgeDeps, user: { id: string; language: string }, kind: NudgeKind, followUp: { id: string; childId: string; planId: string | null } | null, now: Date): Promise<boolean> {
  const { db, d1, router } = deps;
  const language: Language = asLanguage(user.language);
  // A follow-up is about its plan's child. Otherwise the child talked about most recently, or the first child.
  const lastAbout = await db.conversationMessage.findFirst({ where: { childId: { not: null }, conversation: { userId: user.id } }, orderBy: { createdAt: 'desc' }, select: { childId: true } });
  const childId = followUp?.childId ?? lastAbout?.childId
    ?? (await db.child.findFirst({ where: { userId: user.id }, orderBy: { createdAt: 'asc' }, select: { id: true } }))?.id;
  if (!childId) return false;

  // Claim the slot before doing any slow work, so an overlapping run sees it and stays quiet.
  const nudgeId = followUp?.id ?? crypto.randomUUID();
  if (followUp) await db.nudge.update({ where: { id: nudgeId }, data: { status: 'sent', sentAt: now } });
  else await db.nudge.create({ data: { id: nudgeId, userId: user.id, childId, kind, status: 'sent', dueAt: now, sentAt: now, createdAt: now } });

  try {
    const conversation = await db.conversation.upsert({
      where: { userId: user.id }, create: { id: crypto.randomUUID(), userId: user.id, createdAt: now, updatedAt: now },
      update: {}, select: { id: true, summary: true, summarizedMessages: true },
    });
    // A chat left idle is archived first, so the message opens a fresh one.
    await archiveIfIdle(db, conversation, router.for('summarizer'), (task) => void task.catch(() => undefined));
    const bundle = await buildCoachContext(d1, db, user.id, childId, { language, conversation });
    if (!bundle) throw new Error('child missing');
    const plan = followUp?.planId ? await db.plan.findFirst({ where: { id: followUp.planId }, select: { activity: true, aim: true } }) : null;
    const { text } = await composeNudge(router.for('coach'), { kind, language, context: bundle.context, ...(plan ? { plan: { activity: plan.activity, ...(plan.aim ? { aim: plan.aim } : {}) } } : {}) });
    const message = await db.conversationMessage.create({
      data: { id: crypto.randomUUID(), conversationId: conversation.id, childId, role: 'coach', content: text, source: `nudge:${kind}`, createdAt: now },
      select: { id: true },
    });
    await db.nudge.update({ where: { id: nudgeId }, data: { messageId: message.id } });
    await sendPush(db, user.id, language, { type: 'coach_message', childId, kind }, deps.fetchImpl);
    return true;
  } catch (error) {
    // Nothing reached the parent, so give the slot back.
    console.error('nudges.deliver.failed', { name: error instanceof Error ? error.name : 'unknown' });
    await db.nudge.update({ where: { id: nudgeId }, data: { status: 'skipped' } }).catch(() => undefined);
    return false;
  }
}
