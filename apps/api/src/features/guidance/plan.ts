import type { Language } from '../../lib/language';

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
  /** The library activity this plan is built from, and its aim as a ready-to-show line such as "Aim: practising calm". */
  activityKey?: string;
  aim?: string;
  aimLine?: string;
};

const clean = (value: string | null) => value?.trim() || undefined;

const copy = {
  en: {
    ageContext: (age: number) => `in a way that fits a ${age}-year-old`,
    focusDefault: 'notice one small moment when your child is doing well',
    dailyFocus: (name: string, focus: string, ageContext: string) => `Today, support ${name} to ${focus} — ${ageContext}.`,
    activityWithInterests: (name: string, interests: string) => `Set aside 10 calm minutes for ${interests}. Let ${name} choose one small part, then name one effort you noticed.`,
    activityPlain: (name: string) => `Offer ${name} a choice between two simple activities. Follow their lead for 10 minutes and describe what you notice.`,
    starterWithChallenge: (challenge: string) => `“I noticed ${challenge}. What feels hardest about that today?”`,
    starterPlain: '“What was one part of today that felt good, and one part that felt tricky?”',
    reflectionWithGoal: (name: string, goal: string) => `Afterward, ask yourself: what helped ${name} move one small step toward “${goal}”?`,
    reflectionPlain: (name: string) => `Afterward, write down one strength ${name} showed today.`,
    safetyNote: 'Keep this plan flexible. Pause if either of you feels overwhelmed, and seek qualified professional support for safety, health, or urgent concerns.',
  },
  sw: {
    ageContext: (age: number) => `kwa njia inayomfaa mtoto wa miaka ${age}`,
    focusDefault: 'kutambua wakati mmoja mdogo ambapo mtoto wako anafanya vizuri',
    dailyFocus: (name: string, focus: string, ageContext: string) => `Leo, saidia ${name} ${focus} — ${ageContext}.`,
    activityWithInterests: (name: string, interests: string) => `Tenga dakika 10 za utulivu kwa ajili ya ${interests}. Mruhusu ${name} achague sehemu moja ndogo, kisha taja jitihada moja uliyoona.`,
    activityPlain: (name: string) => `Mpe ${name} chaguo kati ya shughuli mbili rahisi. Fuata mwongozo wake kwa dakika 10 na eleza unachoona.`,
    starterWithChallenge: (challenge: string) => `“Nimeona ${challenge}. Ni kipi kinachokuwa kigumu zaidi kuhusu hilo leo?”`,
    starterPlain: '“Ni sehemu gani ya leo iliyokuwa nzuri, na sehemu gani iliyokuwa ngumu?”',
    reflectionWithGoal: (name: string, goal: string) => `Baadaye, jiulize: ni kipi kilichomsaidia ${name} kupiga hatua moja ndogo kuelekea “${goal}”?`,
    reflectionPlain: (name: string) => `Baadaye, andika nguvu moja ${name} aliyoonyesha leo.`,
    safetyNote: 'Weka mpango huu ukiwa rahisi kubadilika. Simama ikiwa mmoja wenu anahisi kuzidiwa, na tafuta msaada wa mtaalamu kwa masuala ya usalama, afya au hali za dharura.',
  },
} as const;

export function createDailyGuidance(profile: GuidanceProfile, language: Language = 'en'): DailyGuidance {
  const text = copy[language];
  const interests = clean(profile.interests);
  const challenge = clean(profile.challenges);
  const goal = clean(profile.goals);
  const ageContext = profile.age === null ? (language === 'sw' ? 'kwa kasi yake mwenyewe' : 'at their pace') : text.ageContext(profile.age);
  const focus = goal ?? challenge ?? text.focusDefault;

  return {
    dailyFocus: text.dailyFocus(profile.name, focus, ageContext),
    activity: interests ? text.activityWithInterests(profile.name, interests) : text.activityPlain(profile.name),
    conversationStarter: challenge ? text.starterWithChallenge(challenge) : text.starterPlain,
    reflection: goal ? text.reflectionWithGoal(profile.name, goal) : text.reflectionPlain(profile.name),
    safetyNote: text.safetyNote,
  };
}
