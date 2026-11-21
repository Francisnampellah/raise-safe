import type { DatabaseClient } from '../../lib/prisma';
import type { Language } from '../../lib/language';
import { latestPlan } from '../guidance/repository';
import { candidatesFor } from '../guidance/library';
import { findKnowledge } from '../coach/knowledge';
import { listBehaviors, trackedLabelsByChild, trendOf } from '../behavior/service';
import { listMilestoneRecords, milestonesFor } from '../development/milestoneStore';
import { canSave, mayUseFacts, type Subject } from '../coach/subject';
import type { CoachingContext } from './responder';

/**
 * Everything the coach and the plan writer know about a family, gathered in one place so both read the
 * same memory. Chat adds the message being answered; the plan writer uses the child's goals and challenges.
 */
export const RECENT_MESSAGES = 20;
const MEMORIES_CONSIDERED = 40;
const MEMORIES_SENT = 8;

export type FamilyMember = { id: string; name: string; age: number | null; gender: string | null; interests: string | null; challenges: string | null; goals: string | null };

const STOP = new Set('that this with have from they them what when were been your about into there their would could should just like very much more some also than then only over after before because while still again does doing going want wants really'.split(' '));
const tokens = (text: string) => new Set((text.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter((word) => !STOP.has(word)));

/**
 * Picks which saved facts to send. Facts that share words with what the parent is talking about come first,
 * newest wins a tie, and a fresh fact gets a small head start so recent notes are not crowded out.
 * `memories` must be newest first.
 */
export function rankMemories<T extends { note: string }>(memories: T[], query: string, limit = MEMORIES_SENT): T[] {
  if (memories.length <= limit) return memories;
  const wanted = tokens(query);
  return memories
    .map((memory, index) => {
      let shared = 0;
      for (const word of tokens(memory.note)) if (wanted.has(word)) shared += 1;
      return { memory, index, score: shared * 3 + Math.max(0, 3 - index * 0.25) };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.memory);
}

export type CoachBundle = {
  child: FamilyMember;
  family: FamilyMember[];
  tracked: Map<string, string[]>;
  siblingNotes: Map<string, string[]>;
  context: CoachingContext;
};

/** Returns null when the child does not belong to this parent. */
export async function buildCoachContext(
  d1: D1Database, db: DatabaseClient, userId: string, subjectOrChild: Subject | string,
  options: { language: Language; query?: string; conversation: { id: string; summary: string | null } | null; /** Only turns written before this moment count as history (used when answering a delayed message). */ before?: Date },
): Promise<CoachBundle | null> {
  const select = { id: true, name: true, age: true, gender: true, interests: true, challenges: true, goals: true } as const;
  const family = await db.child.findMany({ where: { userId }, orderBy: { createdAt: 'asc' }, select });
  if (!family.length) return null;
  // A plain id (the plan writer) means that child, clearly. Chat passes the resolved subject.
  const subject: Subject = typeof subjectOrChild === 'string'
    ? { mode: 'named', children: family.filter((member) => member.id === subjectOrChild), candidates: [] }
    : subjectOrChild;
  if (typeof subjectOrChild === 'string' && !subject.children.length) return null;
  // Only a child that is clearly the subject has their details loaded. Otherwise the anchor is just the first child and
  // none of their facts are read, so a guess or a question can never leak one child's details into another's chat.
  const factsOn = mayUseFacts(subject) && subject.children.length > 0;
  const anchor = factsOn ? subject.children[0]! : family[0]!;
  const childId = anchor.id;
  const child = factsOn ? family.find((member) => member.id === childId)! : { ...anchor, interests: null, challenges: null, goals: null };
  const when = <T,>(run: () => Promise<T>, empty: T): Promise<T> => (factsOn ? run() : Promise.resolve(empty));

  const conversationId = options.conversation?.id;
  const alsoNamed = subject.mode === 'named' ? subject.children.slice(1).map((member) => member.id) : [];
  const [recent, recentFeedback, memories, latestCheckIn, plan, tracked, behaviors, knowledge, candidates, milestoneRows, siblingRows] = await Promise.all([
    conversationId
      ? db.conversationMessage.findMany({ where: { conversationId, archivedAt: null, ...(options.before ? { createdAt: { lt: options.before } } : {}) }, orderBy: { createdAt: 'desc' }, take: RECENT_MESSAGES, select: { role: true, content: true } })
      : Promise.resolve([]),
    when(() => db.activityFeedback.findMany({ where: { userId, childId }, orderBy: { createdAt: 'desc' }, take: 3, select: { status: true, note: true } }), []),
    when(() => db.childMemory.findMany({ where: { userId, childId }, orderBy: { createdAt: 'desc' }, take: MEMORIES_CONSIDERED, select: { category: true, note: true } }), []),
    when(() => db.weeklyCheckIn.findFirst({ where: { userId, childId }, orderBy: { createdAt: 'desc' }, select: { wins: true, challenge: true, nextStep: true } }), null),
    when(() => latestPlan(db, userId, childId, 14 * 86_400_000), null),
    trackedLabelsByChild(d1, userId),
    when(() => listBehaviors(d1, userId, childId), []),
    when(() => findKnowledge(db, { age: child.age, message: options.query ?? '', challenges: child.challenges }).catch(() => []), []),
    when(() => candidatesFor(db, { userId, childId, age: child.age, goals: child.goals, challenges: child.challenges, language: options.language ?? 'en' }).catch(() => []), []),
    when(() => listMilestoneRecords(db, userId, childId).catch(() => []), []),
    // Notes for any other child the parent just named, so each can be talked about. Nothing for children not named.
    alsoNamed.length ? db.childMemory.findMany({ where: { userId, childId: { in: alsoNamed } }, orderBy: { createdAt: 'desc' }, take: 30, select: { childId: true, note: true } }) : Promise.resolve([]),
  ]);

  // A message the coach started (a follow-up, check-in or topic) that the parent may still be answering. It stays open
  // across several replies until it is finished (check-in saved, plan rated) or has gone stale.
  const nudgeMessage = conversationId ? await db.conversationMessage.findFirst({ where: { conversationId, role: 'coach', archivedAt: null, source: { startsWith: 'nudge:' } }, orderBy: { createdAt: 'desc' }, select: { source: true, createdAt: true, childId: true } }) : null;
  let openNudgeKind: string | null = null;
  const nudgeChild = nudgeMessage?.childId ?? null;
  if (nudgeMessage?.source && factsOn && (!nudgeChild || nudgeChild === childId)) {
    const kind = nudgeMessage.source.slice(6);
    const since = { createdAt: { gt: nudgeMessage.createdAt } };
    const finished = kind === 'checkin' ? (await db.weeklyCheckIn.count({ where: { userId, childId: nudgeChild ?? childId, ...since } })) > 0
      : kind === 'followup' ? (await db.activityFeedback.count({ where: { userId, childId: nudgeChild ?? childId, ...since } })) > 0 : false;
    const staleAfter = kind === 'topic' ? 2 * 3_600_000 : 24 * 3_600_000;
    if (!finished && Date.now() - nudgeMessage.createdAt.getTime() < staleAfter) openNudgeKind = kind;
  }

  const siblingNotes = new Map<string, string[]>();
  for (const row of siblingRows) siblingNotes.set(row.childId, [...(siblingNotes.get(row.childId) ?? []), row.note]);

  const query = options.query ?? [child.goals, child.challenges, child.interests].filter(Boolean).join(' ');
  const context: CoachingContext = {
    name: child.name, age: child.age, gender: child.gender, interests: child.interests, challenges: child.challenges, goals: child.goals,
    history: recent.reverse().map((turn) => ({ role: turn.role === 'parent' ? 'parent' : 'coach', content: turn.content })),
    recentFeedback,
    memories: rankMemories(memories, query),
    latestCheckIn: latestCheckIn ?? null,
    lastPlan: plan ? { id: plan.id, activity: plan.plan.activity, daysAgo: Math.floor((Date.now() - Date.parse(plan.createdAt)) / 86_400_000), rated: plan.rated } : null,
    language: options.language,
    parentMessage: options.query,
    subjectMode: subject.mode,
    canSaveFacts: canSave(subject),
    ...(openNudgeKind === 'followup' || openNudgeKind === 'checkin' || openNudgeKind === 'topic' ? { openNudge: { kind: openNudgeKind } } : {}),
    milestones: milestonesFor(child.age, milestoneRows, options.language ?? 'en'),
    knowledge: knowledge.map((item) => ({ source: item.source, note: item.note })),
    activityCandidates: candidates.map((item) => ({ key: item.key, aim: item.aim, title: item.title, description: item.description, minutes: item.durationMinutes, materials: item.materials })),
    siblings: family.filter((member) => member.id !== childId).map((member) => ({ id: member.id, name: member.name, age: member.age, gender: member.gender, interests: null, challenges: null, goals: null, notes: siblingNotes.get(member.id) ?? [] })),
    // A resolved pattern fades from view after two weeks, unless the parent brings it up again.
    behaviors: behaviors
      .filter((behavior) => behavior.status !== 'resolved' || Date.now() - Date.parse(behavior.updatedAt) < 14 * 86_400_000)
      .map((behavior) => ({ label: behavior.label, status: behavior.status, trend: trendOf(behavior), since: behavior.firstSeenAt.slice(0, 10), ...(behavior.note ? { note: behavior.note } : {}) })),
  };
  return { child, family, tracked, siblingNotes, context };
}
