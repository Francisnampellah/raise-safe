import { plainDashes } from '../../lib/text';
import { languageName, type Language } from '../../lib/language';
import { PERSONA_SECTIONS } from '../coach/persona';
import { firstName, profileBlock, type ChatModelProvider, type CoachingContext } from '../conversation/responder';
import type { NudgeKind } from './rules';

/**
 * The words of a message the coach starts. The model writes it in the parent's language from what the coach knows
 * about the child; if the model is unavailable a short fixed message is used for follow-ups and check-ins, so the
 * routine is not missed. A conversation topic always comes from the list below, the model only words it.
 */
export type Topic = { key: string; ageMin: number; ageMax: number; en: { question: string; listen: string }; sw: { question: string; listen: string } };

// Swahili written by Claude; a native speaker should review it.
export const TOPICS: Topic[] = [
  { key: 'proud', ageMin: 4, ageMax: 17, en: { question: 'What is one thing you did this week that you felt proud of?', listen: 'what they choose, and whether it is about effort or about winning.' }, sw: { question: 'Ni jambo gani ulilofanya wiki hii ambalo unajivunia?', listen: 'anachochagua, na kama ni juhudi yake au ushindi tu.' } },
  { key: 'worry', ageMin: 5, ageMax: 17, en: { question: 'Is there anything that has been worrying you lately, even something small?', listen: 'the feeling behind it, not the fix.' }, sw: { question: 'Kuna kitu chochote kinachokusumbua siku hizi, hata kidogo?', listen: 'hisia iliyo nyuma yake, si suluhisho.' } },
  { key: 'friends', ageMin: 3, ageMax: 12, en: { question: 'Who did you enjoy playing with this week, and what did you do together?', listen: 'how they talk about their friends and how they share.' }, sw: { question: 'Ulifurahia kucheza na nani wiki hii, na mlifanya nini pamoja?', listen: 'anavyozungumzia marafiki zake na jinsi wanavyoshirikiana.' } },
  { key: 'funny', ageMin: 3, ageMax: 12, en: { question: 'What was the funniest thing that happened today?', listen: 'what makes them laugh. Laugh along with them.' }, sw: { question: 'Ni kitu gani cha kuchekesha zaidi kilichotokea leo?', listen: 'kinachomchekesha. Cheka pamoja naye.' } },
  { key: 'brave', ageMin: 4, ageMax: 14, en: { question: 'Tell me about a time you were brave.', listen: 'what they count as being brave.' }, sw: { question: 'Niambie wakati ulipokuwa jasiri.', listen: 'kile anachokiona kuwa ujasiri.' } },
  { key: 'helper', ageMin: 4, ageMax: 14, en: { question: 'How did you help someone this week?', listen: 'how it felt to them to help.' }, sw: { question: 'Ulimsaidiaje mtu wiki hii?', listen: 'alivyojisikia kusaidia.' } },
  { key: 'mornings', ageMin: 5, ageMax: 17, en: { question: 'If you could change one thing about our mornings, what would it be?', listen: 'the need behind the answer, without defending yourself.' }, sw: { question: 'Ungebadilisha kitu gani kimoja kuhusu asubuhi zetu?', listen: 'hitaji lililo nyuma ya jibu lake, bila kujitetea.' } },
  { key: 'colour', ageMin: 3, ageMax: 8, en: { question: 'If your feelings today were a colour, what colour would they be?', listen: 'the colour they pick and how they explain it.' }, sw: { question: 'Kama hisia zako za leo zingekuwa rangi, zingekuwa rangi gani?', listen: 'rangi anayochagua na anavyoieleza.' } },
  { key: 'looking-forward', ageMin: 9, ageMax: 17, en: { question: 'What are you looking forward to?', listen: 'their hopes and what lights them up.' }, sw: { question: 'Unatazamia nini siku zijazo?', listen: 'matumaini yake na kinachomfurahisha.' } },
  { key: 'kindness', ageMin: 4, ageMax: 17, en: { question: 'What is something kind that someone did for you recently?', listen: 'what kindness means to them.' }, sw: { question: 'Ni jambo gani la wema ambalo mtu alikufanyia hivi karibuni?', listen: 'wema unamaanisha nini kwake.' } },
];

export function pickTopic(age: number | null, random: () => number = Math.random): Topic {
  const fitting = TOPICS.filter((topic) => age === null || (age >= topic.ageMin && age <= topic.ageMax));
  const pool = fitting.length ? fitting : TOPICS;
  return pool[Math.floor(random() * pool.length) % pool.length]!;
}

/** The fixed message used if the model cannot be reached. */
export function fallbackNudge(kind: NudgeKind, language: Language, input: { name: string; topic?: Topic }): string {
  const name = firstName(input.name);
  const sw = language === 'sw';
  if (kind === 'followup') return sw ? `Mpango wa ${name} ulikwendaje? Niambie ulichoona, hata kama mlifanya sehemu tu.` : `How did the plan go with ${name}? Tell me whatever you noticed, even if you only got part of it done.`;
  if (kind === 'checkin') return sw ? `Ni wakati wa tathmini ya wiki. Wiki yako na ${name} ilikuwaje? Ni kitu gani kimoja kilichoenda vizuri?` : `It is check-in time. How was your week with ${name}? What is one thing that went well?`;
  const topic = input.topic ?? pickTopic(null);
  const text = sw ? topic.sw : topic.en;
  return sw ? `Hili hapa jambo la kuzungumza na ${name} leo: ${text.question} Sikiliza ${text.listen}` : `Here is something to talk about with ${name} today: ${text.question} Listen for ${text.listen}`;
}

const TASKS: Record<NudgeKind, (input: { plan?: string; aim?: string; topic?: Topic }) => string> = {
  followup: ({ plan, aim }) => `You are starting the conversation. Ask the parent how today's plan went${plan ? `: "${plan}"` : ''}${aim ? ` (it was about ${aim})` : ''}. One short, warm message, one question, no list. Do not say it is a reminder or notification.`,
  checkin: () => 'You are starting the weekly check-in. Open it warmly and ask ONE question: what is one thing that went well this week. The other questions (what was hard, what to try next) come later, one at a time. Do not say it is a reminder.',
  topic: ({ topic }) => `You are starting a short conversation topic for the parent to try with their child. The topic: "${topic?.en.question}". In one short message, give the parent that question to ask their child, and what to listen for: ${topic?.en.listen}. Do not say it is a reminder.`,
};

export type ComposeInput = { kind: NudgeKind; language: Language; context: CoachingContext; plan?: { activity: string; aim?: string }; topic?: Topic };

/** Returns the message text. Never throws: falls back to the fixed wording. */
export async function composeNudge(provider: ChatModelProvider | undefined, input: ComposeInput): Promise<{ text: string; written: boolean }> {
  const topic = input.kind === 'topic' ? (input.topic ?? pickTopic(input.context.age)) : undefined;
  const fallback = () => ({ text: fallbackNudge(input.kind, input.language, { name: input.context.name, topic }), written: false });
  if (!provider) return fallback();
  try {
    const result = await provider.generate({
      system: `${PERSONA_SECTIONS.IDENTITY}\n\n${PERSONA_SECTIONS.VOICE}\n\n${PERSONA_SECTIONS.CONTEXT}\n\n${profileBlock(input.context)}\n\nWrite in ${languageName(input.language)}. Reply with only the message text, under 50 words, plain prose.`,
      prompt: TASKS[input.kind]({ plan: input.plan?.activity?.slice(0, 240), aim: input.plan?.aim, topic }),
      temperature: 0.8,
      maxTokens: 400,
    });
    const text = plainDashes(result.text).trim().replace(/^["“]|["”]$/g, '');
    if (text.length < 10 || text.length > 600) return fallback();
    return { text, written: true };
  } catch {
    return fallback();
  }
}
