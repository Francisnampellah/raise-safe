import * as childrenService from '../children/service';
import { saveWeeklyReminder, type WeeklyReminder } from '../reminders/reminder.service';
import { latestPlan } from '../guidance/repository';
import { applyProfileUpdate, type ProfileUpdate } from '../conversation/screen';
import { stageChange } from '../development/stage';
import { isMilestoneKey, type MilestoneStatus, MILESTONE_STATUSES } from '../development/milestones';
import type { DatabaseClient } from '../../lib/prisma';
import type { Language } from '../../lib/language';

/**
 * The single place the coach writes to a family's data. The screener (which notices things in what a parent
 * says) and the coach's tools (which act when asked) both come through here, so every write is validated,
 * checked for duplicates and scoped to the parent in the same way. Nothing in this file talks to a model.
 */
export type WriteDeps = { db: DatabaseClient; d1: D1Database; userId: string };

export const MEMORY_CATEGORIES = ['preference', 'strength', 'routine', 'strategy'] as const;
export const OUTCOME_STATUSES = ['completed', 'skipped', 'helpful', 'not_a_fit'] as const;
export type OutcomeStatus = (typeof OUTCOME_STATUSES)[number];
export const MAX_CHILDREN = 10;

const normalizeNote = (value: string) => value.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const owns = (deps: WriteDeps, childId: string) => deps.db.child.findFirst({ where: { id: childId, userId: deps.userId }, select: { id: true } });

/* ---------- memories ---------- */

export type SaveMemoryResult = { status: 'saved'; id: string } | { status: 'duplicate' } | { status: 'invalid'; reason: string } | { status: 'not_found' };

export async function saveMemory(deps: WriteDeps, input: { childId: string; category: string; note: string }): Promise<SaveMemoryResult> {
  if (!(MEMORY_CATEGORIES as readonly string[]).includes(input.category)) return { status: 'invalid', reason: 'category must be preference, strength, routine or strategy' };
  const note = input.note.trim().slice(0, 500);
  if (!note) return { status: 'invalid', reason: 'note is empty' };
  if (!(await owns(deps, input.childId))) return { status: 'not_found' };
  const existing = await deps.db.childMemory.findMany({ where: { childId: input.childId, userId: deps.userId }, orderBy: { createdAt: 'desc' }, take: 20, select: { note: true } });
  const wanted = normalizeNote(note);
  const duplicate = existing.some((row) => {
    const saved = normalizeNote(row.note);
    return saved === wanted || (wanted.length > 15 && (saved.includes(wanted) || wanted.includes(saved)));
  });
  if (duplicate) return { status: 'duplicate' };
  const id = crypto.randomUUID();
  await deps.db.childMemory.create({ data: { id, userId: deps.userId, childId: input.childId, category: input.category, note, createdAt: new Date() } });
  return { status: 'saved', id };
}

export async function listMemories(deps: WriteDeps, childId: string) {
  if (!(await owns(deps, childId))) return null;
  return deps.db.childMemory.findMany({ where: { childId, userId: deps.userId }, orderBy: { createdAt: 'desc' }, take: 30, select: { id: true, category: true, note: true } });
}

export async function removeMemory(deps: WriteDeps, memoryId: string): Promise<boolean> {
  const deleted = await deps.db.childMemory.deleteMany({ where: { id: memoryId, userId: deps.userId } });
  return deleted.count === 1;
}

/* ---------- plan outcomes ---------- */

/**
 * Turns a plain-language answer about how a plan went into one of the four stored outcomes.
 * Returns null when it is not clear, so the coach can ask instead of guessing.
 */
export function mapOutcome(text: string): OutcomeStatus | null {
  const said = text.trim().toLowerCase();
  if (!said) return null;
  if ((OUTCOME_STATUSES as readonly string[]).includes(said.replace(/[\s-]+/g, '_'))) return said.replace(/[\s-]+/g, '_') as OutcomeStatus;
  if (/not (a )?(good )?fit|(didn'?t|did not) (suit|fit)|(doesn'?t|does not) (suit|fit)|didn'?t work|did not work|not helpful|wasn'?t helpful|too (hard|difficult|easy|long)|haikufaa|haifai|haikumfaa|haikufanya kazi|haijasaidia/.test(said)) return 'not_a_fit';
  if (/skip|didn'?t (do|try|get to)|did not (do|try|get to)|haven'?t (done|tried)|no time|never got|not yet|hatukufanya|hatukujaribu|sikufanya|hatujafanya|tuliruka|haikufanyika|bado/.test(said)) return 'skipped';
  if (/helped|helpful|worked|loved|liked|enjoyed|great|went well|really good|ilisaidia|imesaidia|ilifaa|ilifanya kazi|imefanya kazi|alipenda|walipenda|nzuri sana|ilienda vizuri/.test(said)) return 'helpful';
  if (/did it|done|completed|finished|tried|we did|managed|tulifanya|tumefanya|tumemaliza|tulijaribu|imekamilika|nimefanya|tumejaribu/.test(said)) return 'completed';
  return null;
}

export type OutcomeResult = { status: 'saved'; outcome: OutcomeStatus; planId: string | null } | { status: 'not_found' } | { status: 'unclear' } | { status: 'duplicate' };

/** An outcome for the same plan within this long is the same answer given twice (once by the screener, once by the coach). */
const SAME_ANSWER_MS = 5 * 60_000;

/** Records how a plan went. With no plan id it attaches to the most recent plan from the last two weeks, if there is one. */
export async function recordOutcome(deps: WriteDeps, input: { childId: string; outcome: OutcomeStatus | string; note?: string; planId?: string | null; /** The screener only fills a gap; the coach's explicit rating wins over it. */ source?: 'tool' | 'screen' }): Promise<OutcomeResult> {
  const outcome = (OUTCOME_STATUSES as readonly string[]).includes(input.outcome) ? (input.outcome as OutcomeStatus) : mapOutcome(input.outcome);
  if (!outcome) return { status: 'unclear' };
  if (!(await owns(deps, input.childId))) return { status: 'not_found' };
  const planId = input.planId ?? (await latestPlan(deps.db, deps.userId, input.childId, 14 * 86_400_000))?.id ?? null;
  const note = input.note?.trim().slice(0, 500) || undefined;
  if (planId) {
    const recent = await deps.db.activityFeedback.findFirst({ where: { userId: deps.userId, childId: input.childId, planId, createdAt: { gt: new Date(Date.now() - SAME_ANSWER_MS) } }, orderBy: { createdAt: 'desc' }, select: { id: true } });
    if (recent) {
      if (input.source === 'screen') return { status: 'duplicate' };
      await deps.db.activityFeedback.update({ where: { id: recent.id }, data: { status: outcome, note: note ?? null } });
      return { status: 'saved', outcome, planId };
    }
  }
  const saved = await childrenService.createActivityFeedback(deps.db, deps.userId, input.childId, { status: outcome, ...(note ? { note } : {}), ...(planId ? { planId } : {}) });
  return saved ? { status: 'saved', outcome, planId: saved.planId ?? null } : { status: 'not_found' };
}

/* ---------- milestones ---------- */

export type MilestoneResult = { status: 'saved'; milestone: MilestoneStatus } | { status: 'not_found' } | { status: 'invalid' };

/** Records what the parent said about one milestone. The latest word replaces the earlier one. Never scored. */
export async function recordMilestone(deps: WriteDeps, input: { childId: string; key: string; status: string; note?: string; source?: 'app' | 'coach' }): Promise<MilestoneResult> {
  if (!isMilestoneKey(input.key) || !(MILESTONE_STATUSES as readonly string[]).includes(input.status)) return { status: 'invalid' };
  if (!(await owns(deps, input.childId))) return { status: 'not_found' };
  const status = input.status as MilestoneStatus;
  const note = input.note?.trim().slice(0, 300) || null;
  const now = new Date();
  await deps.db.milestoneRecord.upsert({
    where: { childId_milestoneKey: { childId: input.childId, milestoneKey: input.key } },
    create: { id: crypto.randomUUID(), userId: deps.userId, childId: input.childId, milestoneKey: input.key, status, note, source: input.source ?? 'coach', createdAt: now, updatedAt: now },
    update: { status, note, source: input.source ?? 'coach', updatedAt: now },
  });
  return { status: 'saved', milestone: status };
}

/* ---------- children ---------- */

type Member = { id: string; name: string; age: number | null; gender: string | null; interests: string | null; challenges: string | null; goals: string | null };

/** Applies one stated edit to a child's profile and updates the in-memory copy so later edits see it. */
export async function editChildProfile(deps: WriteDeps, member: Member, update: ProfileUpdate, language: Language): Promise<{ text: string; stage?: string } | null> {
  const applied = applyProfileUpdate(member, update);
  if (!applied) return null;
  const movedTo = update.field === 'age' ? stageChange(member.age, update.value, language) : null;
  const saved = await childrenService.updateChild(deps.db, deps.userId, member.id, applied.changes);
  if (!saved) return null;
  Object.assign(member, applied.changes);
  return { text: applied.text, stage: movedTo?.label };
}

export async function renameChild(deps: WriteDeps, member: Member, name: string): Promise<boolean> {
  const next = name.trim().slice(0, 80);
  if (!next || next === member.name) return false;
  const saved = await childrenService.updateChild(deps.db, deps.userId, member.id, { name: next });
  if (!saved) return false;
  member.name = next;
  return true;
}

export type AddChildResult = { status: 'added'; child: { id: string; name: string } } | { status: 'limit' } | { status: 'invalid'; reason: string };

export async function addChild(deps: WriteDeps, input: { name: string; age?: number; gender?: string; interests?: string; challenges?: string; goals?: string }): Promise<AddChildResult> {
  const name = input.name?.trim().slice(0, 80);
  if (!name) return { status: 'invalid', reason: 'name is required' };
  if (input.age !== undefined && (!Number.isInteger(input.age) || input.age < 0 || input.age > 25)) return { status: 'invalid', reason: 'age must be a whole number from 0 to 25' };
  if (input.gender !== undefined && !['girl', 'boy', 'non_binary'].includes(input.gender)) return { status: 'invalid', reason: 'gender must be girl, boy or non_binary' };
  if ((await deps.db.child.count({ where: { userId: deps.userId } })) >= MAX_CHILDREN) return { status: 'limit' };
  const clip = (value?: string) => value?.trim().slice(0, 500) || undefined;
  const created = await childrenService.createChild(deps.db, deps.userId, { name, age: input.age, gender: input.gender, interests: clip(input.interests), challenges: clip(input.challenges), goals: clip(input.goals) });
  return { status: 'added', child: { id: created.id, name: created.name } };
}

export async function removeChild(deps: WriteDeps, childId: string): Promise<boolean> {
  return childrenService.deleteChild(deps.db, deps.userId, childId);
}

/* ---------- check-ins and settings ---------- */

export async function saveCheckIn(deps: WriteDeps, childId: string, input: { wins?: string; challenge?: string; nextStep?: string }) {
  const clean = { wins: input.wins?.trim().slice(0, 500) || undefined, challenge: input.challenge?.trim().slice(0, 500) || undefined, nextStep: input.nextStep?.trim().slice(0, 500) || undefined };
  if (!clean.wins && !clean.challenge && !clean.nextStep) return { status: 'invalid' as const };
  if (!(await owns(deps, childId))) return { status: 'not_found' as const };
  await childrenService.createCheckIn(deps.db, deps.d1, deps.userId, childId, clean);
  return { status: 'saved' as const };
}

export async function setLanguage(deps: WriteDeps, language: Language) {
  await deps.db.user.update({ where: { id: deps.userId }, data: { language } });
}

export const NUDGE_RHYTHMS = ['normal', 'light', 'off'] as const;
export type NudgeRhythm = (typeof NUDGE_RHYTHMS)[number];

export async function setNudgeRhythm(deps: WriteDeps, rhythm: NudgeRhythm) {
  await deps.db.user.update({ where: { id: deps.userId }, data: { nudgeRhythm: rhythm } });
}

export async function setWeeklyReminder(deps: WriteDeps, preference: WeeklyReminder) {
  if (!Number.isInteger(preference.weekday) || preference.weekday < 0 || preference.weekday > 6) return { status: 'invalid' as const, reason: 'weekday is 0 (Sunday) to 6' };
  if (!Number.isInteger(preference.hour) || preference.hour < 0 || preference.hour > 23) return { status: 'invalid' as const, reason: 'hour is 0 to 23' };
  try { new Intl.DateTimeFormat('en', { timeZone: preference.timezone }); } catch { return { status: 'invalid' as const, reason: 'unknown time zone' }; }
  await saveWeeklyReminder(deps.d1, deps.userId, preference);
  return { status: 'saved' as const };
}

/* ---------- the coach's own notes ---------- */

/**
 * What the coach remembers about one child: the concerns it is tracking (with when it started and how it is going) and the
 * lasting facts it has saved. Nothing here comes from another child.
 */
export async function readCoachNotes(deps: WriteDeps, childId: string): Promise<string | null | undefined> {
  if (!(await owns(deps, childId))) return undefined;
  const [behaviors, memories] = await Promise.all([
    deps.db.childBehavior.findMany({ where: { userId: deps.userId, childId }, orderBy: { updatedAt: 'desc' }, take: 15, select: { label: true, status: true, note: true, firstSeenAt: true } }),
    deps.db.childMemory.findMany({ where: { userId: deps.userId, childId }, orderBy: { createdAt: 'desc' }, take: 15, select: { note: true } }),
  ]);
  const lines = [
    ...behaviors.map((item) => `${item.label} (${item.status}, since ${item.firstSeenAt.toISOString().slice(0, 10)})${item.note ? `: ${item.note}` : ''}`),
    ...memories.map((item) => item.note),
  ];
  return lines.length ? lines.join('\n') : null;
}

/** Forgets the concerns tracked for one child. Saved facts are removed one at a time. */
export async function clearCoachNotes(deps: WriteDeps, childId: string): Promise<boolean> {
  if (!(await owns(deps, childId))) return false;
  await deps.d1.prepare('DELETE FROM behavior_events WHERE behavior_id IN (SELECT id FROM child_behaviors WHERE child_id = ? AND user_id = ?)').bind(childId, deps.userId).run();
  await deps.d1.prepare('DELETE FROM child_behaviors WHERE child_id = ? AND user_id = ?').bind(childId, deps.userId).run();
  return true;
}
