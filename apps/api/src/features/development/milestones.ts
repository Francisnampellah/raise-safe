import type { Language } from '../../lib/language';

/**
 * Developmental milestones for the early years, in our own words, paraphrased from public CDC milestone checklists
 * and WHO motor development guidance. This is a guide for conversation, never a score and never a diagnosis:
 * children vary a lot, and a parent knows their child best. The list is to be reviewed by a specialist.
 *
 * `byMonths` is roughly when most children do it. `flagAfterMonths` is when, if the parent says "not yet", it is
 * worth gently mentioning to a clinic nurse or paediatrician. Children are stored with an age in whole years, so
 * checks use the youngest the child could be (age x 12 months) and never raise a concern early.
 */
export type Domain = 'social' | 'language' | 'thinking' | 'movement';
export type MilestoneStatus = 'achieved' | 'not_yet' | 'lost';
export const MILESTONE_STATUSES: readonly MilestoneStatus[] = ['achieved', 'not_yet', 'lost'];

export type MilestoneDef = { key: string; domain: Domain; byMonths: number; flagAfterMonths: number; en: string; sw: string };

export const MILESTONE_SOURCE = 'Paraphrased from CDC milestone checklists and WHO motor development guidance (to be reviewed)';

// Swahili written by Claude; a native speaker should review it.
export const MILESTONES: MilestoneDef[] = [
  { key: 'social-smile', domain: 'social', byMonths: 3, flagAfterMonths: 9, en: 'Smiles back at people', sw: 'Anawatabasamia watu' },
  { key: 'peek-a-boo', domain: 'social', byMonths: 9, flagAfterMonths: 15, en: 'Plays simple games like peek-a-boo', sw: 'Anacheza michezo rahisi kama kuchungulia' },
  { key: 'responds-to-name', domain: 'social', byMonths: 9, flagAfterMonths: 15, en: 'Looks toward you when you call their name', sw: 'Anakuangalia unapomwita kwa jina' },
  { key: 'waves-bye', domain: 'social', byMonths: 12, flagAfterMonths: 18, en: 'Waves bye-bye', sw: 'Anapunga mkono kuaga' },
  { key: 'points-to-show', domain: 'social', byMonths: 18, flagAfterMonths: 27, en: 'Points to show you something interesting', sw: 'Anaonyesha kwa kidole kitu cha kuvutia' },
  { key: 'pretend-play', domain: 'social', byMonths: 24, flagAfterMonths: 36, en: 'Plays pretend, such as feeding a doll or talking on a toy phone', sw: 'Anacheza kujifanya, kama kulisha mwanasesere au kuongea kwenye simu ya kuchezea' },
  { key: 'plays-with-others', domain: 'social', byMonths: 36, flagAfterMonths: 48, en: 'Plays near or with other children', sw: 'Anacheza karibu au pamoja na watoto wengine' },
  { key: 'comforts-others', domain: 'social', byMonths: 36, flagAfterMonths: 48, en: 'Notices and shows concern when someone is hurt or sad', sw: 'Anagundua na kuonyesha huruma mtu anapoumia au kuhuzunika' },
  { key: 'takes-turns', domain: 'social', byMonths: 48, flagAfterMonths: 60, en: 'Takes turns in games', sw: 'Anapokezana zamu katika michezo' },

  { key: 'coos-babbles', domain: 'language', byMonths: 6, flagAfterMonths: 12, en: 'Makes sounds like "oo" and "aa", then babbles', sw: 'Anatoa sauti kama “oo” na “aa”, kisha kubwabwaja' },
  { key: 'first-words', domain: 'language', byMonths: 12, flagAfterMonths: 18, en: 'Says a few simple words like "mama" or "dada"', sw: 'Anasema maneno machache rahisi kama “mama” au “baba”' },
  { key: 'several-words', domain: 'language', byMonths: 18, flagAfterMonths: 30, en: 'Says several words', sw: 'Anasema maneno kadhaa' },
  { key: 'simple-instructions', domain: 'language', byMonths: 24, flagAfterMonths: 36, en: 'Follows a simple instruction without you pointing or showing', sw: 'Anafuata maelekezo rahisi bila kuonyeshwa' },
  { key: 'two-words', domain: 'language', byMonths: 24, flagAfterMonths: 36, en: 'Puts two words together, like "more milk"', sw: 'Anaunganisha maneno mawili, kama “maziwa zaidi”' },
  { key: 'understood-by-others', domain: 'language', byMonths: 36, flagAfterMonths: 48, en: 'People outside the family can understand much of what they say', sw: 'Watu nje ya familia wanaelewa sehemu kubwa ya anachosema' },
  { key: 'full-sentences', domain: 'language', byMonths: 48, flagAfterMonths: 60, en: 'Speaks in sentences of four or more words', sw: 'Anaongea kwa sentensi za maneno manne au zaidi' },

  { key: 'looks-for-hidden', domain: 'thinking', byMonths: 12, flagAfterMonths: 21, en: 'Looks for things you hide', sw: 'Anatafuta vitu unavyovificha' },
  { key: 'builds-tower', domain: 'thinking', byMonths: 24, flagAfterMonths: 36, en: 'Builds a small tower of blocks', sw: 'Anajenga mnara mdogo wa vipande' },
  { key: 'names-colours', domain: 'thinking', byMonths: 48, flagAfterMonths: 60, en: 'Names a few colours', sw: 'Anataja rangi chache' },
  { key: 'counts-to-ten', domain: 'thinking', byMonths: 60, flagAfterMonths: 72, en: 'Counts to ten', sw: 'Anahesabu hadi kumi' },

  { key: 'sits-alone', domain: 'movement', byMonths: 9, flagAfterMonths: 12, en: 'Sits without support', sw: 'Anakaa bila kushikiliwa' },
  { key: 'walks-alone', domain: 'movement', byMonths: 18, flagAfterMonths: 24, en: 'Walks on their own', sw: 'Anatembea mwenyewe' },
  { key: 'runs', domain: 'movement', byMonths: 24, flagAfterMonths: 36, en: 'Runs', sw: 'Anakimbia' },
  { key: 'draws-circle', domain: 'movement', byMonths: 36, flagAfterMonths: 48, en: 'Draws a circle', sw: 'Anachora duara' },
  { key: 'hops', domain: 'movement', byMonths: 60, flagAfterMonths: 72, en: 'Hops on one foot', sw: 'Anarukaruka kwa mguu mmoja' },
  { key: 'draws-person', domain: 'movement', byMonths: 60, flagAfterMonths: 72, en: 'Draws a person with three or more body parts', sw: 'Anachora mtu mwenye sehemu tatu au zaidi za mwili' },
];

const BY_KEY = new Map(MILESTONES.map((milestone) => [milestone.key, milestone]));
export const milestoneByKey = (key: string) => BY_KEY.get(key);
export const isMilestoneKey = (key: unknown): key is string => typeof key === 'string' && BY_KEY.has(key);
export const milestoneText = (milestone: MilestoneDef, language: Language) => (language === 'sw' ? milestone.sw : milestone.en);

const DOMAIN_LABEL: Record<Language, Record<Domain, string>> = {
  en: { social: 'Social', language: 'Language', thinking: 'Thinking', movement: 'Movement' },
  sw: { social: 'Kijamii', language: 'Lugha', thinking: 'Kufikiri', movement: 'Mwendo' },
};
export const domainLabel = (domain: Domain, language: Language) => DOMAIN_LABEL[language][domain];

/** The youngest the child could be, in months, given an age in whole years. */
export const youngestMonths = (ageYears: number) => Math.max(0, Math.floor(ageYears)) * 12;

/** Milestones around the child's age: a little behind to a little ahead. Empty when there is no age or the child is past the list. */
export function relevantMilestones(ageYears: number | null | undefined): MilestoneDef[] {
  if (ageYears === null || ageYears === undefined || !Number.isFinite(ageYears) || ageYears < 0 || ageYears > 6) return [];
  const youngest = youngestMonths(ageYears);
  const oldest = youngest + 11;
  return MILESTONES.filter((milestone) => milestone.byMonths >= youngest - 12 && milestone.byMonths <= oldest + 12)
    .sort((a, b) => a.byMonths - b.byMonths);
}

export type MilestoneRecordLite = { key: string; status: MilestoneStatus; note?: string | null };
export type MilestoneView = { key: string; domain: Domain; domainLabel: string; text: string; byMonths: number; status: MilestoneStatus | 'unknown' };
export type WatchItem = { key: string; text: string; reason: 'past_typical' | 'lost' };

/**
 * What the parent has told us about the milestones near their child's age, and the few that are worth gently
 * mentioning to a clinic or paediatrician. "Worth mentioning" means the parent said "not yet" well after most
 * children do it, or that the child has lost a skill. It is never a score and never says anything is wrong.
 */
export function assessMilestones(ageYears: number | null | undefined, records: MilestoneRecordLite[], language: Language) {
  const said = new Map(records.map((record) => [record.key, record.status]));
  const items: MilestoneView[] = relevantMilestones(ageYears).map((milestone) => ({
    key: milestone.key, domain: milestone.domain, domainLabel: domainLabel(milestone.domain, language), text: milestoneText(milestone, language),
    byMonths: milestone.byMonths, status: said.get(milestone.key) ?? 'unknown',
  }));
  const watch: WatchItem[] = [];
  for (const record of records) {
    const milestone = milestoneByKey(record.key);
    if (!milestone) continue;
    const text = milestoneText(milestone, language);
    if (record.status === 'lost') watch.push({ key: record.key, text, reason: 'lost' });
    else if (record.status === 'not_yet' && ageYears !== null && ageYears !== undefined && youngestMonths(ageYears) >= milestone.flagAfterMonths) watch.push({ key: record.key, text, reason: 'past_typical' });
  }
  return { items, watch };
}

/** One milestone it would be natural to ask about now: near the child's age and not yet answered. */
export function pickMilestoneQuestion(ageYears: number | null | undefined, answeredKeys: string[], random: () => number = Math.random): MilestoneDef | null {
  if (ageYears === null || ageYears === undefined) return null;
  const answered = new Set(answeredKeys);
  const youngest = youngestMonths(ageYears);
  const pool = relevantMilestones(ageYears).filter((milestone) => !answered.has(milestone.key) && milestone.byMonths <= youngest + 11 + 6);
  return pool.length ? pool[Math.floor(random() * pool.length) % pool.length]! : null;
}
