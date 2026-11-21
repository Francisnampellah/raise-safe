import type { DatabaseClient } from '../../lib/prisma';

/**
 * Finding the reference notes that fit a message. Retrieval is plain code: the child's age band plus topic words
 * in what the parent just wrote, like the memory ranking. Notes only appear in the prompt when something matches;
 * the persona and safety rules never depend on this.
 */
export type KnowledgeNote = { key: string; source: string; topic: string; keywords: string; note: string; ageMin: number; ageMax: number; reviewed: number };

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** How many of a note's topic words (matched at the start of a word) appear in the text. */
export function keywordHits(keywords: string, text: string): number {
  const lower = text.toLowerCase();
  let hits = 0;
  for (const word of keywords.split('|').map((item) => item.trim()).filter(Boolean)) {
    if (new RegExp(`(^|[^\\p{L}])${escape(word)}`, 'u').test(lower)) hits += 1;
  }
  return hits;
}

/** The best few notes for this child and message. A note needs at least one topic word in the message itself. */
export function rankNotes(notes: KnowledgeNote[], input: { age: number | null; message: string; challenges?: string | null }, limit = 3): KnowledgeNote[] {
  const scored = notes
    .filter((note) => input.age === null || (input.age >= note.ageMin && input.age <= note.ageMax))
    .map((note) => ({ note, inMessage: keywordHits(note.keywords, input.message), inProfile: input.challenges ? keywordHits(note.keywords, input.challenges) : 0 }))
    .filter((entry) => entry.inMessage > 0)
    .sort((a, b) => (b.inMessage * 2 + b.inProfile) - (a.inMessage * 2 + a.inProfile) || a.note.key.localeCompare(b.note.key));
  // One note per source idea is enough; do not crowd the prompt with several from the same topic.
  const seenTopics = new Map<string, number>();
  const chosen: KnowledgeNote[] = [];
  for (const { note } of scored) {
    const used = seenTopics.get(note.topic) ?? 0;
    if (used >= 2) continue;
    seenTopics.set(note.topic, used + 1);
    chosen.push(note);
    if (chosen.length >= limit) break;
  }
  return chosen;
}

export async function findKnowledge(db: DatabaseClient, input: { age: number | null; message: string; challenges?: string | null }, limit = 3): Promise<KnowledgeNote[]> {
  if (!input.message.trim()) return [];
  const rows = await db.knowledgeNote.findMany({
    where: { active: 1, language: 'en', ...(input.age === null ? {} : { ageMin: { lte: input.age }, ageMax: { gte: input.age } }) },
    select: { key: true, source: true, topic: true, keywords: true, note: true, ageMin: true, ageMax: true, reviewed: true },
  });
  return rankNotes(rows, input, limit);
}
