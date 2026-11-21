import type { DatabaseClient } from '../../lib/prisma';
import type { Language } from '../../lib/language';

/**
 * The activity library and how plans pick from it. The model never invents an activity: code narrows the library
 * to a few candidates for this child, and the model chooses one and rewords it. Parent goals weight the choice but
 * do not lock it, so plans keep some variety.
 */
export const AIMS = ['calm', 'empathy', 'curiosity', 'independence', 'connection', 'confidence', 'listening'] as const;
export type Aim = (typeof AIMS)[number];

export type LibraryActivity = {
  key: string; language: string; aim: Aim; title: string; description: string;
  ageMin: number; ageMax: number; durationMinutes: number; materials: string; source: string;
};

const AIM_LINE: Record<Language, Record<Aim, string>> = {
  en: { calm: 'practising calm', empathy: 'building empathy', curiosity: 'growing curiosity', independence: 'building independence', connection: 'growing closer together', confidence: 'building confidence', listening: 'practising listening' },
  sw: { calm: 'kujizoeza utulivu', empathy: 'kujenga huruma', curiosity: 'kukuza udadisi', independence: 'kujenga kujitegemea', connection: 'kukaribiana zaidi', confidence: 'kujenga kujiamini', listening: 'kujizoeza kusikiliza' },
};

export const isAim = (value: unknown): value is Aim => typeof value === 'string' && (AIMS as readonly string[]).includes(value);

/** The one-line aim shown on a plan, for example "Aim: practising calm". */
export function aimLine(aim: string | null | undefined, language: Language): string | undefined {
  if (!isAim(aim)) return undefined;
  return `${language === 'sw' ? 'Lengo' : 'Aim'}: ${AIM_LINE[language][aim]}`;
}

// Plain words a parent might use, English and Swahili, mapped to the aim they point to.
const AIM_WORDS: Record<Aim, RegExp> = {
  calm: /\b(calm|anger|angry|tantrum|meltdown|temper|shout|scream|stress|anxi|worr|hasira|utulivu|kupiga kelele|wasiwasi|hasira)/i,
  empathy: /\b(kind|share|sharing|empath|bully|hitting|hits|fair|feelings|wema|kushiriki|huruma|hisia)/i,
  curiosity: /\b(curio|learn|school|read|explor|question|udadisi|kujifunza|shule|kusoma)/i,
  independence: /\b(independen|himself|herself|themselves|alone|chore|responsib|kujitegemea|majukumu|peke yake)/i,
  connection: /\b(bond|close|together|relationship|distant|quality time|uhusiano|pamoja|karibu)/i,
  confidence: /\b(confiden|shy|self.?esteem|afraid to try|fear|kujiamini|aibu|woga)/i,
  listening: /\b(listen|obey|follow instructions|ignor|defian|disobey|sikiliza|kusikia|kutii|kiburi)/i,
};

/** The aims a piece of free text (goals, challenges) points to. */
export function aimsFromText(text: string | null | undefined): Aim[] {
  if (!text) return [];
  return AIMS.filter((aim) => AIM_WORDS[aim].test(text));
}

export type CandidateInput = {
  age: number | null;
  goals?: string | null;
  challenges?: string | null;
  /** Activities used in recent plans, newest first. These are left out so plans do not repeat. */
  recentKeys?: string[];
  /** Activities the parent said did not suit the child. Never offered again. */
  notAFitKeys?: string[];
  /** Activities that helped. Slightly preferred. */
  helpfulKeys?: string[];
};

/**
 * A short list for the model to choose from: fits the age, leans toward the parent's goals and the child's
 * challenges, skips repeats and things that did not suit, and always mixes in a second aim for variety.
 */
export function chooseCandidates(library: LibraryActivity[], input: CandidateInput, count = 3, random: () => number = Math.random): LibraryActivity[] {
  const recent = new Set(input.recentKeys ?? []);
  const rejected = new Set(input.notAFitKeys ?? []);
  const helpful = new Set(input.helpfulKeys ?? []);
  const goalAims = new Set(aimsFromText(input.goals));
  const challengeAims = new Set(aimsFromText(input.challenges));

  const eligible = library.filter((item) => !rejected.has(item.key) && !recent.has(item.key) && (input.age === null || (input.age >= item.ageMin && input.age <= item.ageMax)));
  // If every fitting activity was used recently, allow repeats of the oldest ones rather than offer nothing.
  const pool = eligible.length >= count ? eligible : library.filter((item) => !rejected.has(item.key) && (input.age === null || (input.age >= item.ageMin && input.age <= item.ageMax)));

  const base = new Map(pool.map((item) => [item.key, (goalAims.has(item.aim) ? 3 : 0) + (challengeAims.has(item.aim) ? 2 : 0) + (helpful.has(item.key) ? 0.5 : 0) + random()]));
  const chosen: LibraryActivity[] = [];
  const remaining = [...pool];
  while (chosen.length < count && remaining.length) {
    const usedAims = new Set(chosen.map((item) => item.aim));
    // A repeated aim costs a little, so the list is varied but a strong goal match still wins.
    remaining.sort((a, b) => (base.get(b.key)! - (usedAims.has(b.aim) ? 2 : 0)) - (base.get(a.key)! - (usedAims.has(a.aim) ? 2 : 0)));
    chosen.push(remaining.shift()!);
  }
  return chosen;
}

/** The library in the plan's language; where a language has no text yet, the English one stands in. */
export async function loadLibrary(db: DatabaseClient, language: Language): Promise<LibraryActivity[]> {
  const rows = await db.activity.findMany({ where: { active: 1, language: { in: language === 'en' ? ['en'] : [language, 'en'] } } });
  const byKey = new Map<string, LibraryActivity>();
  for (const row of rows) {
    if (!isAim(row.aim)) continue;
    const existing = byKey.get(row.key);
    if (existing && existing.language === language) continue;
    if (!existing || row.language === language) byKey.set(row.key, { ...row, aim: row.aim });
  }
  return [...byKey.values()];
}

/** Candidates for one child, using their plan history and what the parent said about earlier activities. */
export async function candidatesFor(db: DatabaseClient, args: { userId: string; childId: string; age: number | null; goals: string | null; challenges: string | null; language: Language }, count = 3): Promise<LibraryActivity[]> {
  const [library, plans, feedback] = await Promise.all([
    loadLibrary(db, args.language),
    db.plan.findMany({ where: { userId: args.userId, childId: args.childId, activityKey: { not: null } }, orderBy: { createdAt: 'desc' }, take: 8, select: { id: true, activityKey: true } }),
    db.activityFeedback.findMany({ where: { userId: args.userId, childId: args.childId, planId: { not: null } }, select: { status: true, planId: true } }),
  ]);
  const keyByPlan = new Map(plans.map((plan) => [plan.id, plan.activityKey!]));
  const keysFor = (status: string) => feedback.filter((entry) => entry.status === status && entry.planId && keyByPlan.has(entry.planId)).map((entry) => keyByPlan.get(entry.planId!)!);
  return chooseCandidates(library, {
    age: args.age, goals: args.goals, challenges: args.challenges,
    recentKeys: plans.slice(0, 6).map((plan) => plan.activityKey!),
    notAFitKeys: keysFor('not_a_fit'), helpfulKeys: keysFor('helpful'),
  }, count);
}
