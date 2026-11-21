import type { ChatModelProvider } from '../conversation/responder';
import { firstName, namedIn } from '../conversation/responder';

/**
 * Who a message is about. The conversation is one chat for the whole family, so before the coach answers, code works
 * out which child the parent means. Facts are loaded, and anything is saved, only for a child that is clear. If it is
 * not clear the coach asks, in words, and nothing child-specific is used or saved until the parent answers.
 *
 * Order of trust: a name in the message (code) > the only child (code) > the child just being discussed (code,
 * checked) > a guess from "she", "my youngest" and the like (model, then confirmed with the parent) > ask.
 */
export type Member = { id: string; name: string; age: number | null; gender: string | null };

export type SubjectMode =
  /** The message names one or more children. */
  | 'named'
  /** The family has one child. */
  | 'only'
  /** No name, but it clearly continues the child just discussed. */
  | 'continuing'
  /** Only guessed from a pronoun or a description. The coach confirms before using anything about the child. */
  | 'inferred'
  /** About a child, but which one is unclear. The coach asks. */
  | 'ask'
  /** Not about a particular child. */
  | 'general';

export type Subject = { mode: SubjectMode; children: Member[]; candidates: Member[] };

/** A past message, newest first is not assumed: the order is oldest to newest. */
export type RecentTurn = { role: 'parent' | 'coach'; content: string; childId: string | null; at: Date };

/** A subject is only carried over while the chat is fresh. */
// Once a child is the subject, the conversation stays on them until there is clear evidence it has moved on.
export const CARRY_OVER_MS = 3 * 3_600_000;
const CARRY_OVER_TURNS = 12;

const MALE = /(^|[^\p{L}])(he|him|his|himself)(?=$|[^\p{L}])/iu;
const FEMALE = /(^|[^\p{L}])(she|her|hers|herself)(?=$|[^\p{L}])/iu;
// Wording that points at a different child: "my other one", "my son", "the baby", "mwanangu mwingine".
const OTHER_CHILD = /(^|[^\p{L}])(my|the|your) (other|another|second|third|eldest|oldest|youngest|middle|older|younger|little|baby|son|daughter|boy|girl|twins?|toddler|teen(ager)?)(?=$|[^\p{L}])|(^|[^\p{L}])(another|other) (child|kid|one)(?=$|[^\p{L}])|(mtoto|mwanangu|watoto) (mwingine|wengine|mkubwa|mdogo)|(^|[^\p{L}])(mdogo|kaka|dada) wake/iu;

/**
 * Clear evidence that the parent has moved to a different child than the one just discussed: a pronoun of the other
 * gender, or wording that points at another child. Without it, the conversation stays on the same child.
 */
export function shiftSignal(message: string, current: Member): boolean {
  const male = MALE.test(message);
  const female = FEMALE.test(message);
  if (male && !female && current.gender === 'girl') return true;
  if (female && !male && current.gender === 'boy') return true;
  return OTHER_CHILD.test(message);
}

/** Words that mean the message is about one particular child even though no name is used. */
const CHILD_TALK = /\b(he|she|him|her|his|hers|himself|herself|my (son|daughter|boy|girl|baby|toddler|child|kid|eldest|oldest|youngest|middle|twin|teen|teenager)|the (boy|girl|baby|toddler|twins?|eldest|oldest|youngest)|mwanangu|mtoto wangu|binti yangu|mwanangu wa|mvulana|msichana|kijana wangu|mdogo wangu|mkubwa|wa kwanza|wa pili|wa mwisho|yeye)\b/i;
export const looksLikeChildTalk = (message: string) => CHILD_TALK.test(message);

/** The child most recently talked about, if it was recent enough to still mean "they". */
export function recentSubject(turns: RecentTurn[], family: Member[], now: Date): Member | undefined {
  const fresh = turns.slice(-CARRY_OVER_TURNS).filter((turn) => now.getTime() - turn.at.getTime() <= CARRY_OVER_MS);
  for (const turn of [...fresh].reverse()) {
    if (!turn.childId) continue;
    return family.find((member) => member.id === turn.childId);
  }
  return undefined;
}

export type ModelGuess = { child: string | null; basis: 'named' | 'continuing' | 'inferred' | 'none'; candidates: string[] };

const GUESS_PROMPT = `You work out which of a parent's children their latest message is about. You are given the children and the recent chat.
Reply with only JSON: {"child": "<exact first name>" or null, "basis": "named" | "continuing" | "inferred" | "none", "candidates": ["<first name>", ...]}.
- "none": the message is not about a particular child (a greeting, thanks, a general question).
- "continuing": the message carries on about the child who was just being discussed, and nothing in it points to a different child.
- "inferred": the message does not name a child, and you are guessing from a pronoun, an age, an order ("my youngest") or a description.
- "named": a child is named.
List in "candidates" every child it could plausibly be. If it could be more than one, "child" must be null. Never pick a child just because they are first in the list. The parent may write in Swahili or English; Swahili has no he or she, so do not guess from that.`;

export async function guessSubject(provider: ChatModelProvider, input: { message: string; family: Member[]; turns: RecentTurn[] }): Promise<ModelGuess | null> {
  const roster = input.family.map((member) => `- ${firstName(member.name)}${member.age !== null ? `, age ${member.age}` : ''}${member.gender ? `, ${member.gender}` : ''}`).join('\n');
  const label = (turn: RecentTurn) => `${turn.role === 'parent' ? 'Parent' : 'Coach'}${turn.childId ? ` (about ${firstName(input.family.find((m) => m.id === turn.childId)?.name ?? '?')})` : ''}: ${turn.content.slice(0, 300)}`;
  const recent = input.turns.slice(-6).map(label).join('\n') || '(no earlier messages)';
  try {
    const result = await provider.generate({ system: GUESS_PROMPT, prompt: `Children:\n${roster}\n\nRecent chat:\n${recent}\n\nLatest message:\n${input.message.slice(0, 600)}`, temperature: 0, maxTokens: 400, json: true });
    const parsed = JSON.parse(/\{[\s\S]*\}/.exec(result.text)?.[0] ?? '{}') as { child?: unknown; basis?: unknown; candidates?: unknown };
    const basis = ['named', 'continuing', 'inferred', 'none'].includes(String(parsed.basis)) ? (parsed.basis as ModelGuess['basis']) : 'none';
    const candidates = Array.isArray(parsed.candidates) ? parsed.candidates.filter((item): item is string => typeof item === 'string').slice(0, 8) : [];
    return { child: typeof parsed.child === 'string' ? parsed.child : null, basis, candidates };
  } catch {
    return null;
  }
}

const AGREE = /^\s*(yes|yeah|yep|yup|ok|okay|sure|right|correct|exactly|that'?s (right|her|him|them)|ndiyo|ndio|sawa|naam|ni yeye)\b/i;
const mentionsName = (text: string, name: string) => new RegExp(`(^|[^\\p{L}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}])`, 'iu').test(text);

const byName = (family: Member[], name: string | null | undefined) => {
  if (!name) return undefined;
  const wanted = firstName(name).toLowerCase();
  const found = family.filter((member) => firstName(member.name).toLowerCase() === wanted);
  return found.length === 1 ? found[0] : undefined;
};

/**
 * Decides the subject of a message. `guess` is the model's opinion for the cases code cannot settle; its answer is
 * checked here, never trusted: it must name someone in the family, and "continuing" must match the real thread.
 */
export function decideSubject(input: {
  message: string; family: Member[]; turns: RecentTurn[]; now: Date; guess?: ModelGuess | null;
}): Subject {
  const { message, family, turns, now, guess } = input;
  const none: Subject = { mode: 'general', children: [], candidates: [] };
  if (!family.length) return none;

  const named = namedIn(message, family.map((member) => firstName(member.name)))
    .map((name) => byName(family, name)).filter((member): member is Member => Boolean(member));
  if (named.length) return { mode: 'named', children: named, candidates: [] };
  if (family.length === 1) return { mode: 'only', children: [family[0]!], candidates: [] };

  const recent = recentSubject(turns, family, now);
  const lastCoach = [...turns].reverse().find((turn) => turn.role === 'coach')?.content ?? '';
  const childish = looksLikeChildTalk(message);

  // "Yes" to "Is this about Zuri?" settles it without asking the model.
  const asked = family.filter((member) => mentionsName(lastCoach, firstName(member.name)));
  if (AGREE.test(message) && message.trim().split(/\s+/).length <= 5 && lastCoach.trim().endsWith('?') && asked.length === 1) {
    return { mode: 'continuing', children: [asked[0]!], candidates: [] };
  }

  // Stay with the child already being discussed unless there is clear evidence the conversation has moved to someone else.
  if (recent && !shiftSignal(message, recent)) return { mode: 'continuing', children: [recent], candidates: [] };

  if (guess) {
    const picked = byName(family, guess.child);
    const candidates = guess.candidates.map((name) => byName(family, name)).filter((member): member is Member => Boolean(member));
    // Talk that points at a child is never "nobody": carry on with the thread if there is one, otherwise ask.
    if (guess.basis === 'none') return childish || recent ? { mode: 'ask', children: [], candidates: family } : none;
    if (picked && candidates.length <= 1) {
      // "Continuing" has to match the real thread: the child just discussed, or one the coach just asked about.
      const askedAbout = mentionsName(lastCoach, firstName(picked.name));
      if (guess.basis !== 'inferred' && (recent?.id === picked.id || askedAbout)) return { mode: 'continuing', children: [picked], candidates: [] };
      return { mode: 'inferred', children: [picked], candidates: [picked] };
    }
    return { mode: 'ask', children: [], candidates: candidates.length > 1 ? candidates : family };
  }

  // The model could not be asked or answered badly. Use only what code can be sure of.
  // A fresh thread that clearly moved on, with no answer from the model: ask rather than guess.
  if (childish || recent) return { mode: 'ask', children: [], candidates: family };
  return none;
}

/** True when the model is worth asking: several children, no name used, and the message might be about one. */
export function needsGuess(message: string, family: Member[], turns: RecentTurn[], now: Date): boolean {
  if (family.length < 2) return false;
  if (namedIn(message, family.map((member) => firstName(member.name))).length) return false;
  // Already on a child and nothing says that has changed: no need to ask the model.
  const recent = recentSubject(turns, family, now);
  if (recent && !shiftSignal(message, recent)) return false;
  return looksLikeChildTalk(message);
}

/** What the coach is told about who the message is about. Replaces guessing from the first child in the list. */
export function subjectGuidance(subject: Subject, family: Member[]): string {
  const names = (list: Member[]) => list.map((member) => firstName(member.name)).join(', ');
  if (subject.mode === 'only') return '';
  if (subject.mode === 'general') {
    return `\n\nThis message is not about one particular child. Do not bring up any child's details. If the parent starts talking about a child without naming them, find out which one before you go on.`;
  }
  if (subject.mode === 'named' && subject.children.length > 1) {
    return `\n\nThe parent's latest message names ${names(subject.children)}. Keep their details and pronouns strictly separate and say which child each point is about.`;
  }
  if (subject.mode === 'named') {
    return `\n\nThe parent's latest message is about ${firstName(subject.children[0]!.name)}. Use only ${firstName(subject.children[0]!.name)}'s details and pronouns.`;
  }
  if (subject.mode === 'continuing') {
    return `\n\nThe parent has not named a child, but this carries on about ${firstName(subject.children[0]!.name)}, who they were just talking about. Use only ${firstName(subject.children[0]!.name)}'s details and pronouns.`;
  }
  if (subject.mode === 'inferred') {
    const guess = firstName(subject.children[0]!.name);
    return `\n\nThe parent did not say which child this is about. It may be ${guess}, but you are only guessing, so you do NOT know anything about ${guess} yet. Reply in two short paragraphs (each becomes its own bubble). First, one warm sentence that acknowledges what they just said, so they feel heard, with no advice and no tips. Second, check in naturally, for example "Just so I get this right, is this about ${guess}?". Do not use anything you know about any child, and do not say what you guess from. Once they confirm, you can carry on.`;
  }
  const who = names(subject.candidates.length ? subject.candidates : family);
  return `\n\nThe parent is talking about one of their children but it is not clear which. The children are: ${who}. Reply in two short paragraphs (each becomes its own bubble). First, one warm sentence that responds to what they just said, so they feel heard, for example that it sounds hard, with no advice, no tips and no details about any child. Second, a gentle question naming the children, for example "So I understand the context, who are we talking about, ${join(who.split(', '), 'or')}?". Do NOT guess which child it is, and do not give any advice until they answer.`;
}

/** True when the coach must find out who the message is about before saying anything else. */
export const needsClarity = (subject: Subject) => subject.mode === 'ask' || subject.mode === 'inferred';

const join = (names: string[], or: string) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${or} ${names[names.length - 1]}`);

/**
 * The reply when it is not clear who the parent means. It is written by code, not the model, so a child is never advised
 * about on a guess: the one question is asked first, and the answer settles everything that follows.
 */
export function clarifyingQuestion(subject: Subject, family: Member[], language: 'en' | 'sw'): string {
  const list = subject.candidates.length > 1 ? subject.candidates : family;
  const names = list.map((member) => firstName(member.name));
  if (subject.mode === 'inferred' && subject.children.length === 1) {
    const guess = firstName(subject.children[0]!.name);
    return language === 'sw' ? `Nimekusikia. Ili nikuelewe vizuri, je, ni kuhusu ${guess}?` : `I hear you. So I understand the context, is this about ${guess}?`;
  }
  return language === 'sw'
    ? `Nimekusikia. Ili nielewe vizuri, tunamzungumzia nani: ${join(names, 'au')}?`
    : `I hear you. So I understand the context, who are we talking about: ${join(names, 'or')}?`;
}

/** The model's own wording is used only if it really is a short, kind question that names the right children. */
export function acceptableClarification(text: string, subject: Subject, family: Member[]): boolean {
  if (!text.includes('?') || text.split(/\s+/).filter(Boolean).length > 60) return false;
  if (subject.mode === 'inferred' && subject.children.length === 1) return mentionsName(text, firstName(subject.children[0]!.name));
  const list = subject.candidates.length > 1 ? subject.candidates : family;
  return list.filter((member) => mentionsName(text, firstName(member.name))).length >= Math.min(2, list.length);
}

/** Whether facts may be saved about a child for this message. Guesses and unclear messages never write. */
export const canSave = (subject: Subject) => subject.mode === 'named' || subject.mode === 'only' || subject.mode === 'continuing';

/** Whether a child's saved details may be shown to the coach for this message. */
export const mayUseFacts = canSave;
