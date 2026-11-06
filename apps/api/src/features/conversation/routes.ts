import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import * as childrenService from '../children/service';
import { requireSession } from '../auth/session';
import type { DatabaseClient } from '../../lib/prisma';
import { coachResponder, createConfiguredProvider, createGeminiProvider, resolveFocus, summarizeConversation, type ChatAttachment, type CoachingContext } from './responder';
import { createSafetyEscalationReply, isUrgentSafetyConcern } from '../safety/escalation';
import { applyProfileUpdate, findChildByName, screenMessage } from './screen';
import { stageChange } from '../development/stage';
import { listBehaviors, recordBehavior, trackedLabelsByChild, trendOf } from '../behavior/service';
import { asLanguage, detectLanguage, type Language } from '../../lib/language';

/** Runs a task after the response where the Worker allows it; outside the Worker runtime it just starts it. */
const deferrer = (c: { executionCtx: Pick<ExecutionContext, 'waitUntil'> }) => (task: Promise<unknown>) => {
  try { c.executionCtx.waitUntil(task); } catch { void task; }
};

const childIdSchema = z.object({ id: z.string().uuid() });
const messageSchema = z.object({ message: z.string().trim().min(1).max(1000), language: z.enum(['en', 'sw']).optional() });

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
const normalizeNote = (value: string) => value.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

// Saved chips are shown to the parent, so statuses follow their language.
const STATUS_TEXT: Record<Language, Record<string, string>> = {
  en: { emerging: 'emerging', ongoing: 'ongoing', improving: 'improving', resolved: 'resolved', completed: 'completed', skipped: 'skipped', helpful: 'helpful', not_a_fit: 'not a fit' },
  sw: { emerging: 'imeanza', ongoing: 'inaendelea', improving: 'inaboreka', resolved: 'imekwisha', completed: 'imekamilika', skipped: 'imeachwa', helpful: 'ilisaidia', not_a_fit: 'haikufaa' },
};
const statusText = (language: Language, status: string) => STATUS_TEXT[language][status] ?? status.replaceAll('_', ' ');

const RECENT_MESSAGES = 12;
const HOURLY_MESSAGE_LIMIT = 40;
const SUMMARY_BATCH = 6;

async function loadCoachingContext(d1: D1Database, db: DatabaseClient, userId: string, childId: string, conversation: { id: string; summary: string | null }, child: CoachChild): Promise<CoachingContext> {
  const conversationId = conversation.id;
  const [recent, recentFeedback, memories, latestCheckIn, planMessages] = await Promise.all([
    db.conversationMessage.findMany({ where: { conversationId, archivedAt: null }, orderBy: { createdAt: 'desc' }, take: RECENT_MESSAGES, select: { role: true, content: true } }),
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

/** First names of all the parent's children, so summaries can say which child each fact is about. */
async function familyNames(db: DatabaseClient, conversationId: string): Promise<string[]> {
  const owner = await db.conversation.findUnique({ where: { id: conversationId }, select: { userId: true } });
  if (!owner) return [];
  const children = await db.child.findMany({ where: { userId: owner.userId }, orderBy: { createdAt: 'asc' }, select: { name: true } });
  return children.map((member) => member.name);
}

/** Folds messages older than the recent window into the conversation summary, off the request path. */
async function refreshSummary(db: DatabaseClient, conversation: { id: string; summary: string | null; summarizedMessages: number }, childName: string, provider: ReturnType<typeof createConfiguredProvider>, language: Language = 'en') {
  if (!provider) return;
  const total = await db.conversationMessage.count({ where: { conversationId: conversation.id, archivedAt: null } });
  const foldUpTo = total - RECENT_MESSAGES;
  if (foldUpTo - conversation.summarizedMessages < SUMMARY_BATCH) return;
  const older = await db.conversationMessage.findMany({ where: { conversationId: conversation.id, archivedAt: null }, orderBy: { createdAt: 'asc' }, skip: conversation.summarizedMessages, take: foldUpTo - conversation.summarizedMessages, select: { role: true, content: true } });
  const summary = await summarizeConversation(provider, conversation.summary, older.map((turn) => ({ role: turn.role === 'parent' ? 'parent' : 'coach', content: turn.content })), childName, await familyNames(db, conversation.id), language);
  if (summary) await db.conversation.update({ where: { id: conversation.id }, data: { summary, summarizedMessages: foldUpTo } });
}

/** A chat that has been quiet this long is treated as finished and archived the next time it is opened or used. */
const IDLE_MS = 6 * 3_600_000;

type ProviderOrNull = ReturnType<typeof createConfiguredProvider>;
type ConversationRow = { id: string; summary: string | null; summarizedMessages: number };

/**
 * Moves the current chat into the archive and leaves an empty one. Messages are kept, tagged with a shared
 * archive time, and anything not yet folded into the rolling summary is summarised so the coach still remembers it.
 */
async function archiveActive(db: DatabaseClient, conversation: ConversationRow, childName: string, provider: ProviderOrNull, defer: (task: Promise<unknown>) => void) {
  const active = await db.conversationMessage.findMany({ where: { conversationId: conversation.id, archivedAt: null }, orderBy: { createdAt: 'asc' }, select: { role: true, content: true } });
  if (!active.length) return false;
  const unsummarised = active.slice(conversation.summarizedMessages).map((turn) => ({ role: turn.role === 'parent' ? 'parent' as const : 'coach' as const, content: turn.content }));
  await db.conversationMessage.updateMany({ where: { conversationId: conversation.id, archivedAt: null }, data: { archivedAt: new Date() } });
  await db.conversation.update({ where: { id: conversation.id }, data: { summarizedMessages: 0, updatedAt: new Date() } });
  if (provider && unsummarised.length >= 2) {
    defer(familyNames(db, conversation.id).then((family) => summarizeConversation(provider, conversation.summary, unsummarised, childName, family))
      .then((summary) => summary ? db.conversation.update({ where: { id: conversation.id }, data: { summary } }) : undefined)
      .catch(() => undefined));
  }
  return true;
}

/** Archives the chat when its last message is older than the idle window. */
async function archiveIfIdle(db: DatabaseClient, conversation: ConversationRow, childName: string, provider: ProviderOrNull, defer: (task: Promise<unknown>) => void) {
  const last = await db.conversationMessage.findFirst({ where: { conversationId: conversation.id, archivedAt: null }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
  if (last && Date.now() - last.createdAt.getTime() > IDLE_MS) await archiveActive(db, conversation, childName, provider, defer);
}

export const conversationRoutes = new Hono<ConversationContext>();
conversationRoutes.use('*', requireSession);

conversationRoutes.get('/:id/conversation', zValidator('param', childIdSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const userId = c.get('userId');
  const db = c.get('prisma');
  const child = await db.child.findFirst({ where: { id: childId, userId }, select: { id: true, name: true } });
  if (!child) return c.json({ error: 'Child profile not found' }, 404);

  const existing = await db.conversation.findUnique({ where: { userId_childId: { userId, childId } }, select: { id: true, summary: true, summarizedMessages: true } });
  if (existing) await archiveIfIdle(db, existing, child.name, createConfiguredProvider({ provider: c.env.AI_PROVIDER, model: c.env.AI_MODEL, geminiApiKey: c.env.GEMINI_API_KEY }, c.env.AI), deferrer(c));
  const conversation = await db.conversation.findUnique({
    where: { userId_childId: { userId, childId } },
    select: {
      id: true,
      messages: { where: { archivedAt: null }, orderBy: { createdAt: 'asc' }, take: 100, select: messageSelect },
    },
  });
  return c.json({ conversation: conversation ? { ...conversation, messages: conversation.messages.map(present) } : { id: null, messages: [] } });
});

/** Starts a new chat. The current one is archived, not deleted, and the coach keeps a summary of it. */
conversationRoutes.post('/:id/conversation/archive', zValidator('param', childIdSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const userId = c.get('userId');
  const db = c.get('prisma');
  const child = await db.child.findFirst({ where: { id: childId, userId }, select: { id: true, name: true } });
  if (!child) return c.json({ error: 'Child profile not found' }, 404);
  const conversation = await db.conversation.findUnique({ where: { userId_childId: { userId, childId } }, select: { id: true, summary: true, summarizedMessages: true } });
  if (conversation) await archiveActive(db, conversation, child.name, createConfiguredProvider({ provider: c.env.AI_PROVIDER, model: c.env.AI_MODEL, geminiApiKey: c.env.GEMINI_API_KEY }, c.env.AI), deferrer(c));
  return c.json({ ok: true });
});

/** Past chats for a child, newest first. A chat's id is the time it was archived. */
conversationRoutes.get('/:id/conversation/archive', zValidator('param', childIdSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const userId = c.get('userId');
  const rows = await c.get('prisma').conversationMessage.findMany({
    where: { archivedAt: { not: null }, conversation: { userId, childId } },
    orderBy: { createdAt: 'asc' },
    select: { role: true, content: true, createdAt: true, archivedAt: true },
  });
  const chats = new Map<string, { id: string; startedAt: Date; messages: number; preview: string }>();
  for (const row of rows) {
    const id = row.archivedAt!.toISOString();
    const chat = chats.get(id) ?? { id, startedAt: row.createdAt, messages: 0, preview: '' };
    chat.messages += 1;
    if (!chat.preview && row.role === 'parent') chat.preview = row.content.slice(0, 120);
    chats.set(id, chat);
  }
  return c.json({ chats: [...chats.values()].sort((a, b) => b.id.localeCompare(a.id)).slice(0, 30) });
});

conversationRoutes.get('/:id/conversation/archive/:archivedAt', zValidator('param', z.object({ id: z.string().uuid(), archivedAt: z.string().datetime() })), async (c) => {
  const { id: childId, archivedAt } = c.req.valid('param');
  const userId = c.get('userId');
  const messages = await c.get('prisma').conversationMessage.findMany({
    where: { archivedAt: new Date(archivedAt), conversation: { userId, childId } },
    orderBy: { createdAt: 'asc' },
    take: 200,
    select: messageSelect,
  });
  return c.json({ messages: messages.map(present) });
});

conversationRoutes.post('/:id/conversation/messages', zValidator('param', childIdSchema), zValidator('json', messageSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const { message, language: hintedLanguage } = c.req.valid('json');
  // Each message is answered in its own language; short messages ("ok", "asante") keep the language
  // the app was already using.
  const language: Language = detectLanguage(message, asLanguage(hintedLanguage));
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
  // A chat left idle is archived first and its summary awaited, so this reply already remembers it.
  const folded: Promise<unknown>[] = [];
  await archiveIfIdle(db, conversation, child.name, createConfiguredProvider({ provider: c.env.AI_PROVIDER, model: c.env.AI_MODEL, geminiApiKey: c.env.GEMINI_API_KEY }, c.env.AI), (task) => folded.push(task));
  if (folded.length) {
    await Promise.all(folded);
    Object.assign(conversation, await db.conversation.findUniqueOrThrow({ where: { id: conversation.id }, select: { summary: true, summarizedMessages: true } }));
  }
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
    language,
    siblings: family.filter((member) => member.id !== childId).map((member) => ({ ...member, notes: siblingNotes.get(member.id) ?? [] })),
    behaviors: activeBehaviors.filter((behavior) => behavior.status !== 'resolved' || Date.now() - Date.parse(behavior.updatedAt) < 14 * 86_400_000).map((behavior) => ({ label: behavior.label, status: behavior.status, trend: trendOf(behavior) })),
  };
  // The screening pass records facts, so it must follow the child the coach is answering about,
  // not just the chat's own child.
  const focus = context ? resolveFocus(message, context) : null;
  const focusChild = focus?.names.length === 1 ? family.find((member) => firstName(member.name).toLowerCase() === focus.names[0]!.toLowerCase()) : undefined;
  const recentTurns = (context?.history ?? []).slice(-4).map((turn) => `${turn.role === 'parent' ? 'Parent' : 'Coach'}: ${turn.content}`);
  const savedFacts: Record<string, string[]> = {};
  if (context?.memories?.length) savedFacts[firstName(child.name)] = context.memories.map((memory) => memory.note);
  for (const [id, notes] of siblingNotes) {
    const member = family.find((item) => item.id === id);
    if (member) savedFacts[firstName(member.name)] = notes;
  }
  const provider = createConfiguredProvider({ provider: c.env.AI_PROVIDER, model: c.env.AI_MODEL, geminiApiKey: c.env.GEMINI_API_KEY }, c.env.AI);
  const tools = { async getProgress() { return (await childrenService.getProgress(db, c.env.DB, userId, childId))!; } };
  // A cheap second pass runs alongside the reply (same latency). It double-checks safety, catching phrasing the
  // keyword check misses, and picks out lasting facts and plan outcomes to record. Only used with Gemini.
  const screener = !urgent && c.env.GEMINI_API_KEY && (c.env.AI_PROVIDER ?? '') === 'gemini' ? createGeminiProvider(c.env.GEMINI_API_KEY, c.env.AI_MODEL ?? 'gemini-3.5-flash-lite') : undefined;
  if (!urgent && !screener) console.warn('Fact extraction is off, so nothing will be saved from chats: it needs AI_PROVIDER=gemini and a GEMINI_API_KEY secret.');
  const [reply, screen] = urgent
    ? [createSafetyEscalationReply(language), null]
    : await Promise.all([
      coachResponder.reply(message, context!, provider, tools),
      screener ? screenMessage(screener, message, {
        recent: recentTurns,
        lastPlan: context?.lastPlan?.activity ?? null,
        children: family.map((member) => firstName(member.name)),
        activeChild: firstName(child.name),
        focus: focus?.names.join(' and '),
        profiles: family.map((member) => ({ name: firstName(member.name), age: member.age, gender: member.gender })),
        memories: savedFacts,
        tracked: Object.fromEntries(family.map((member) => [firstName(member.name), tracked.get(member.id) ?? []])),
        language,
      }) : Promise.resolve(null),
    ]);
  const flagged = urgent || screen?.urgent === true;
  const finalReply = flagged ? createSafetyEscalationReply(language) : { ...reply, attachments: [...(reply.attachments ?? [])] };
  if (!flagged && screen) {
    // A memory belongs to the child the parent named, otherwise the child the conversation is about.
    const memoryChild = screen.memory?.child ? findChildByName(family, screen.memory.child) : focusChild ?? family.find((member) => member.id === childId);
    if (screen.memory && memoryChild) {
      const { results: existing } = await c.env.DB.prepare('SELECT note FROM child_memories WHERE child_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 20').bind(memoryChild.id, userId).all<{ note: string }>();
      const note = normalizeNote(screen.memory.note);
      const duplicate = existing.some((row) => {
        const saved = normalizeNote(row.note);
        return saved === note || (note.length > 15 && (saved.includes(note) || note.includes(saved)));
      });
      if (!duplicate) {
        await c.env.DB.prepare('INSERT INTO child_memories (id, user_id, child_id, category, note, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), userId, memoryChild.id, screen.memory.category, screen.memory.note, new Date().toISOString()).run();
        finalReply.attachments!.push({ type: 'saved', kind: 'memory', text: memoryChild.id === childId ? screen.memory.note : `${firstName(memoryChild.name)}: ${screen.memory.note}` });
      }
    }
    // Edits the parent stated to any child's profile, matched by first name so no switching is needed.
    // Behaviour patterns are tracked over time (emerging, ongoing, improving, resolved) for the child named.
    for (const update of screen.behaviors) {
      const target = update.child ? findChildByName(family, update.child) : focusChild ?? family.find((member) => member.id === childId);
      if (!target) continue;
      const recorded = await recordBehavior(c.env.DB, userId, target.id, update);
      if (recorded) finalReply.attachments!.push({ type: 'saved', kind: 'behavior', text: `${firstName(target.name)}: ${recorded.label}, ${statusText(language, recorded.status)}` });
    }
    for (const update of screen.profile) {
      const target = findChildByName(family, update.child);
      if (!target) continue;
      const applied = applyProfileUpdate(target, update);
      if (!applied) continue;
      const movedTo = update.field === 'age' ? stageChange(target.age, update.value, language) : null;
      await childrenService.updateChild(db, userId, target.id, applied.changes);
      Object.assign(target, applied.changes);
      const movedText = movedTo ? (language === 'sw' ? `, sasa hatua ya ${movedTo.label.toLowerCase()}` : `, now ${movedTo.label.toLowerCase()} stage`) : '';
      finalReply.attachments!.push({ type: 'saved', kind: 'profile', text: `${firstName(target.name)} ${applied.text}${movedText}` });
    }
    // Only record an outcome when there is a recent plan to attach it to.
    if (screen.feedback && context?.lastPlan && !context.lastPlan.rated) {
      await db.activityFeedback.create({ data: { id: crypto.randomUUID(), userId, childId, status: screen.feedback.status, note: screen.feedback.note ?? null, createdAt: new Date() } });
      finalReply.attachments!.push({ type: 'saved', kind: 'feedback', text: statusText(language, screen.feedback.status) });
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
    try { c.executionCtx.waitUntil(refreshSummary(db, conversation, child.name, provider, language).catch(() => undefined)); } catch { /* no execution context outside the Worker runtime */ }
  }
  return c.json({ messages: [parentMessage, coachMessage].map(present), language }, 201);
});
