export type GuidanceProfile = {
  name: string;
  age: number | null;
  gender?: string | null;
  interests: string | null;
  challenges: string | null;
  goals: string | null;
};

export type DailyGuidance = {
  dailyFocus: string;
  activity: string;
  conversationStarter: string;
  reflection: string;
  safetyNote: string;
};

const clean = (value: string | null) => value?.trim() || undefined;

export function createDailyGuidance(profile: GuidanceProfile): DailyGuidance {
  const interests = clean(profile.interests);
  const challenge = clean(profile.challenges);
  const goal = clean(profile.goals);
  const ageContext = profile.age === null ? 'at their pace' : `in a way that fits a ${profile.age}-year-old`;
  const focus = goal ?? challenge ?? 'notice one small moment when your child is doing well';

  return {
    dailyFocus: `Today, support ${profile.name} to ${focus} — ${ageContext}.`,
    activity: interests
      ? `Set aside 10 calm minutes for ${interests}. Let ${profile.name} choose one small part, then name one effort you noticed.`
      : `Offer ${profile.name} a choice between two simple activities. Follow their lead for 10 minutes and describe what you notice.`,
    conversationStarter: challenge
      ? `“I noticed ${challenge}. What feels hardest about that today?”`
      : `“What was one part of today that felt good, and one part that felt tricky?”`,
    reflection: goal
      ? `Afterward, ask yourself: what helped ${profile.name} move one small step toward “${goal}”?`
      : `Afterward, write down one strength ${profile.name} showed today.`,
    safetyNote: 'Keep this plan flexible. Pause if either of you feels overwhelmed, and seek qualified professional support for safety, health, or urgent concerns.',
  };
}
