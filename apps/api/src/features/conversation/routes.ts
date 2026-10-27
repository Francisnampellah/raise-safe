import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import * as childrenService from '../children/service';
import { requireSession } from '../auth/session';
import type { DatabaseClient } from '../../lib/prisma';
import { coachResponder, createConfiguredProvider, createGeminiProvider, summarizeConversation, type ChatAttachment, type CoachingContext } from './responder';
import { createSafetyEscalationReply, isUrgentSafetyConcern } from '../safety/escalation';
import { applyProfileUpdate, findChildByName, screenMessage } from './screen';
import { stageChange } from '../development/stage';
import { listBehaviors, recordBehavior, trackedLabelsByChild, trendOf } from '../behavior/service';

const childIdSchema = z.object({ id: z.string().uuid() });
const messageSchema = z.object({ message: z.string().trim().min(1).max(1000) });

type ConversationContext = { Bindings: { DB: D1Database; AI: Ai; AI_PROVIDER?: string; AI_MODEL?: string; GEMINI_API_KEY?: string }; Variables: { userId: string; prisma: DatabaseClient } };

const messageSelect = { id: true, role: true, content: true, source: true, why: true, attachments: true, createdAt: true } as const;

/** Attachments are stored as JSON text; the API returns them as parsed objects. */
function present<T extends { attachments: string | null }>(message: T) {
  let attachments: unknown[] = [];
  try { attachments = message.attachments ? JSON.parse(message.attachments) : []; } catch { /* ignore unreadable attachments */ }
  return { ...message, attachments };
}

type CoachChild = { name: string; age: number | null; gender: string | null; interests: string | null; challenges: string | null; goals: string | null };

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

const RECENT_MESSAGES = 12;
const HOURLY_MESSAGE_LIMIT = 40;
const SUMMARY_BATCH = 6;

async function loadCoachingContext(d1: D1Database, db: DatabaseClient, userId: string, childId: string, conversation: { id: string; summary: string | null }, child: CoachChild): Promise<CoachingContext> {
  const conversationId = conversation.id;
  const [recent, recentFeedback, memories, latestCheckIn, planMessages] = await Promise.all([
    db.conversationMessage.findMany({ where: { conversationId }, orderBy: { createdAt: 'desc' }, take: RECENT_MESSAGES, select: { role: true, content: true } }),
    db.activityFeedback.findMany({ where: { userId, childId }, orderBy: { createdAt: 'desc' }, take: 3, select: { status: true, note: true } }),
    d1.prepare('SELECT category, note FROM child_memories WHERE child_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 8').bind(childId, userId).all<{ category: string; note: string }>(),
    d1.prepare('SELECT wins, challenge, next_step AS nextStep FROM weekly_check_ins WHERE child_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1').bind(childId, userId).first<{ wins: string | null; challenge: string | null; nextStep: string | null }>(),
    db.conversationMessage.findMany({ where: { conversationId, role: 'coach', attachments: { contains: '"type":"plan"' } }, orderBy: { createdAt: 'desc' }, take: 1, select: { attachments: true, createdAt: true } }),
  ]);
  const lastPlan = await findLastPlan(db, userId, childId, planMessages[0]);
  return {
    name: child.name, age: child.age, gender: child.gender, interests: child.interests, challenges: child.challenges, goals: child.goals,
    history: recent.reverse().map((turn) => ({ role: turn.role === 'parent' ? 'parent' : 'coach', content: turn.content })),
    recentFeedback,
    memories: memories.results,
    latestCheckIn,
    summary: conversation.summary,
    lastPlan,
  };
}

/** The most recent plan from chat (within two weeks) and whether the parent has rated anything since. */
async function findLastPlan(db: DatabaseClient, userId: string, childId: string, message?: { attachments: string | null; createdAt: Date }) {
  if (!message) return null;
  const age = Date.now() - message.createdAt.getTime();
  if (age > 14 * 86_400_000) return null;
  let activity = '';
  try {
    const plan = (JSON.parse(message.attachments ?? '[]') as ChatAttachment[]).find((item) => item.type === 'plan');
    activity = plan?.type === 'plan' ? plan.plan.activity : '';
  } catch { return null; }
  if (!activity) return null;
  const rated = await db.activityFeedback.count({ where: { userId, childId, createdAt: { gt: message.createdAt } } });
  return { activity, daysAgo: Math.floor(age / 86_400_000), rated: rated > 0 };
}

/** Folds messages older than the recent window into the conversation summary, off the request path. */
async function refreshSummary(db: DatabaseClient, conversation: { id: string; summary: string | null; summarizedMessages: number }, childName: string, provider: ReturnType<typeof createConfiguredProvider>) {
  if (!provider) return;
  const total = await db.conversationMessage.count({ where: { conversationId: conversation.id } });
  const foldUpTo = total - RECENT_MESSAGES;
  if (foldUpTo - conversation.summarizedMessages < SUMMARY_BATCH) return;
  const older = await db.conversationMessage.findMany({ where: { conversationId: conversation.id }, orderBy: { createdAt: 'asc' }, skip: conversation.summarizedMessages, take: foldUpTo - conversation.summarizedMessages, select: { role: true, content: true } });
  const summary = await summarizeConversation(provider, conversation.summary, older.map((turn) => ({ role: turn.role === 'parent' ? 'parent' : 'coach', content: turn.content })), childName);
  if (summary) await db.conversation.update({ where: { id: conversation.id }, data: { summary, summarizedMessages: foldUpTo } });
}

export const conversationRoutes = new Hono<ConversationContext>();
conversationRoutes.use('*', requireSession);

conversationRoutes.get('/:id/conversation', zValidator('param', childIdSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const userId = c.get('userId');
  const child = await c.get('prisma').child.findFirst({ where: { id: childId, userId }, select: { id: true } });
  if (!child) return c.json({ error: 'Child profile not found' }, 404);

  const conversation = await c.get('prisma').conversation.findUnique({
    where: { userId_childId: { userId, childId } },
    select: {
      id: true,
      messages: { orderBy: { createdAt: 'asc' }, take: 100, select: messageSelect },
    },
  });
  return c.json({ conversation: conversation ? { ...conversation, messages: conversation.messages.map(present) } : { id: null, messages: [] } });
});

/** Clears the chat and its rolling summary. Saved memories and tracked behaviours stay; they live on the child's profile. */
conversationRoutes.delete('/:id/conversation', zValidator('param', childIdSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const userId = c.get('userId');
  const db = c.get('prisma');
  const conversation = await db.conversation.findFirst({ where: { childId, userId }, select: { id: true } });
  if (conversation) {
    await db.conversationMessage.deleteMany({ where: { conversationId: conversation.id } });
    await db.conversation.update({ where: { id: conversation.id }, data: { summary: null, summarizedMessages: 0, updatedAt: new Date() } });
  }
  return c.json({ ok: true });
});

conversationRoutes.post('/:id/conversation/messages', zValidator('param', childIdSchema), zValidator('json', messageSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const { message } = c.req.valid('json');
  const userId = c.get('userId');
  const child = await c.get('prisma').child.findFirst({
    where: { id: childId, userId },
    select: { id: true, name: true, age: true, gender: true, interests: true, challenges: true, goals: true },
  });
  if (!child) return c.json({ error: 'Child profile not found' }, 404);

  const db = c.get('prisma');
  const now = new Date();
  const recentSent = await db.conversationMessage.count({ where: { role: 'parent', createdAt: { gt: new Date(now.getTime() - 3_600_000) }, conversation: { userId } } });
  if (recentSent >= HOURLY_MESSAGE_LIMIT) return c.json({ error: 'You’ve sent a lot of messages in the last hour. Take a breather and try again soon.' }, 429);
  const conversation = await db.conversation.upsert({
    where: { userId_childId: { userId, childId } },
    create: { id: crypto.randomUUID(), userId, childId, createdAt: now, updatedAt: now },
    update: { updatedAt: now },
    select: { id: true, summary: true, summarizedMessages: true },
  });
  const urgent = isUrgentSafetyConcern(message);
  // Urgent messages never reach the model, so skip gathering context for them.
  const family = await db.child.findMany({ where: { userId }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, age: true, gender: true, interests: true, challenges: true, goals: true } });
  const tracked = urgent ? new Map<string, string[]>() : await trackedLabelsByChild(c.env.DB, userId);
  const siblingNotes = new Map<string, string[]>();
  if (!urgent && family.length > 1) {
    const rows = await c.env.DB.prepare('SELECT child_id AS childId, note FROM child_memories WHERE user_id = ? AND child_id != ? ORDER BY created_at DESC LIMIT 30').bind(userId, childId).all<{ childId: string; note: string }>();
    for (const row of rows.results) siblingNotes.set(row.childId, [...(siblingNotes.get(row.childId) ?? []), row.note]);
  }
  const activeBehaviors = urgent ? [] : await listBehaviors(c.env.DB, userId, childId);
  const context = urgent ? undefined : {
    ...(await loadCoachingContext(c.env.DB, db, userId, childId, conversation, child)),
    siblings: family.filter((member) => member.id !== childId).map((member) => ({ ...member, notes: siblingNotes.get(member.id) ?? [] })),
    behaviors: activeBehaviors.filter((behavior) => behavior.status !== 'resolved' || Date.now() - Date.parse(behavior.updatedAt) < 14 * 86_400_000).map((behavior) => ({ label: behavior.label, status: behavior.status, trend: trendOf(behavior) })),
  };
  const provider = createConfiguredProvider({ provider: c.env.AI_PROVIDER, model: c.env.AI_MODEL, geminiApiKey: c.env.GEMINI_API_KEY }, c.env.AI);
  const tools = { async getProgress() { return (await childrenService.getProgress(db, c.env.DB, userId, childId))!; } };
  // A cheap second pass runs alongside the reply (same latency). It double-checks safety, catching phrasing the
  // keyword check misses, and picks out lasting facts and plan outcomes to record. Only used with Gemini.
  const screener = !urgent && c.env.GEMINI_API_KEY && (c.env.AI_PROVIDER ?? '') === 'gemini' ? createGeminiProvider(c.env.GEMINI_API_KEY, c.env.AI_MODEL ?? 'gemini-3.5-flash-lite') : undefined;
  const [reply, screen] = urgent
    ? [createSafetyEscalationReply(), null]
    : await Promise.all([
      coachResponder.reply(message, context!, provider, tools),
      screener ? screenMessage(screener, message, { recent: (context?.history ?? []).filter((turn) => turn.role === 'parent').slice(-3).map((turn) => turn.content), lastPlan: context?.lastPlan?.activity ?? null, children: family.map((member) => firstName(member.name)), activeChild: firstName(child.name), tracked: Object.fromEntries(family.map((member) => [firstName(member.name), tracked.get(member.id) ?? []])) }) : Promise.resolve(null),
    ]);
  const flagged = urgent || screen?.urgent === true;
  const finalReply = flagged ? createSafetyEscalationReply() : { ...reply, attachments: [...(reply.attachments ?? [])] };
  if (!flagged && screen) {
    // A memory belongs to the child the parent named; with no name it is about the child this chat is for.
    const memoryChild = screen.memory?.child ? findChildByName(family, screen.memory.child) : family.find((member) => member.id === childId);
    if (screen.memory && memoryChild) {
      const duplicate = await c.env.DB.prepare('SELECT 1 AS found FROM child_memories WHERE child_id = ? AND user_id = ? AND LOWER(note) = ? LIMIT 1').bind(memoryChild.id, userId, screen.memory.note.toLowerCase()).first();
      if (!duplicate) {
        await c.env.DB.prepare('INSERT INTO child_memories (id, user_id, child_id, category, note, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), userId, memoryChild.id, screen.memory.category, screen.memory.note, new Date().toISOString()).run();
        finalReply.attachments!.push({ type: 'saved', kind: 'memory', text: memoryChild.id === childId ? screen.memory.note : `${firstName(memoryChild.name)}: ${screen.memory.note}` });
      }
    }
    // Edits the parent stated to any child's profile, matched by first name so no switching is needed.
    // Behaviour patterns are tracked over time (emerging, ongoing, improving, resolved) for the child named.
    for (const update of screen.behaviors) {
      const target = update.child ? findChildByName(family, update.child) : family.find((member) => member.id === childId);
      if (!target) continue;
      const recorded = await recordBehavior(c.env.DB, userId, target.id, update);
      if (recorded) finalReply.attachments!.push({ type: 'saved', kind: 'behavior', text: `${firstName(target.name)}: ${recorded.label}, ${recorded.status}` });
    }
    for (const update of screen.profile) {
      const target = findChildByName(family, update.child);
      if (!target) continue;
      const applied = applyProfileUpdate(target, update);
      if (!applied) continue;
      const movedTo = update.field === 'age' ? stageChange(target.age, update.value) : null;
      await childrenService.updateChild(db, userId, target.id, applied.changes);
      Object.assign(target, applied.changes);
      finalReply.attachments!.push({ type: 'saved', kind: 'profile', text: `${firstName(target.name)} ${applied.text}${movedTo ? `, now ${movedTo.label.toLowerCase()} stage` : ''}` });
    }
    // Only record an outcome when there is a recent plan to attach it to.
    if (screen.feedback && context?.lastPlan && !context.lastPlan.rated) {
      await db.activityFeedback.create({ data: { id: crypto.randomUUID(), userId, childId, status: screen.feedback.status, note: screen.feedback.note ?? null, createdAt: new Date() } });
      finalReply.attachments!.push({ type: 'saved', kind: 'feedback', text: screen.feedback.status.replaceAll('_', ' ') });
    }
  }
  const parentMessage = await db.conversationMessage.create({
    data: { id: crypto.randomUUID(), conversationId: conversation.id, role: 'parent', content: message, createdAt: now },
    select: messageSelect,
  });
  const coachMessage = await db.conversationMessage.create({
    data: { id: crypto.randomUUID(), conversationId: conversation.id, role: 'coach', content: finalReply.content, source: finalReply.source, why: finalReply.why, attachments: finalReply.attachments?.length ? JSON.stringify(finalReply.attachments) : null, createdAt: new Date() },
    select: messageSelect,
  });
  if (!flagged) {
    try { c.executionCtx.waitUntil(refreshSummary(db, conversation, child.name, provider).catch(() => undefined)); } catch { /* no execution context outside the Worker runtime */ }
  }
  return c.json({ messages: [parentMessage, coachMessage].map(present) }, 201);
});
