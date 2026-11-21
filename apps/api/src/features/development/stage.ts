import type { Language } from '../../lib/language';

/**
 * General developmental stages by age, used to calibrate what is typical. These are broad,
 * widely accepted descriptions, not assessments: children vary a lot, and none of this is diagnostic.
 */
export type DevelopmentalStage = {
  key: 'infant' | 'toddler' | 'preschool' | 'early_school' | 'middle_childhood' | 'teen' | 'young_adult';
  label: string;
  ages: string;
  summary: string;
  /** Behaviours and needs that are common at this stage. */
  typical: string[];
  /** What tends to help parents at this stage. */
  helps: string[];
};

type StageCopy = Pick<DevelopmentalStage, 'label' | 'ages' | 'summary' | 'typical' | 'helps'>;

const STAGES: { from: number; to: number; key: DevelopmentalStage['key']; en: StageCopy; sw: StageCopy }[] = [
  {
    from: 0, to: 1, key: 'infant',
    en: {
      label: 'Infant', ages: '0 to 1',
      summary: 'Learning to trust, communicate needs and explore through senses and movement.',
      typical: ['Crying is the main way of communicating', 'Separation worry begins', 'Sleep patterns shift often', 'Putting everything in the mouth'],
      helps: ['Responding warmly and consistently', 'Predictable routines', 'Talking, singing and reading together'],
    },
    sw: {
      label: 'Mtoto mchanga', ages: '0 hadi 1',
      summary: 'Kujifunza kuamini, kuwasilisha mahitaji na kugundua kupitia hisia na mwendo.',
      typical: ['Kulia ndiyo njia kuu ya kuwasiliana', 'Wasiwasi wa kutengana huanza', 'Mwelekeo wa usingizi hubadilika mara nyingi', 'Kuyaweka kila kitu mdomoni'],
      helps: ['Kuitikia kwa upendo na uthabiti', 'Ratiba zinazotabirika', 'Kuzungumza, kuimba na kusoma pamoja'],
    },
  },
  {
    from: 2, to: 3, key: 'toddler',
    en: {
      label: 'Toddler', ages: '2 to 3',
      summary: 'Wanting independence before having the words or self-control for it.',
      typical: ['Tantrums and big feelings', 'Saying "no" and "mine"', 'Testing limits', 'Struggling with transitions and sharing', 'Limited language to explain feelings'],
      helps: ['Simple choices between two options', 'Naming feelings', 'Short, consistent limits', 'Warnings before transitions'],
    },
    sw: {
      label: 'Mtoto mdogo', ages: '2 hadi 3',
      summary: 'Kutaka uhuru kabla ya kuwa na maneno au uwezo wa kujizuia.',
      typical: ['Vipindi vya hasira na hisia kubwa', 'Kusema “hapana” na “yangu”', 'Kujaribu mipaka', 'Kugumu na mabadiliko na kushirikiana', 'Lugha ndogo ya kueleza hisia'],
      helps: ['Chaguo rahisi kati ya mbili', 'Kutaja hisia', 'Mipaka mifupi na thabiti', 'Tahadhari kabla ya mabadiliko'],
    },
  },
  {
    from: 4, to: 5, key: 'preschool',
    en: {
      label: 'Preschool', ages: '4 to 5',
      summary: 'Growing imagination and friendships, still learning to manage emotions.',
      typical: ['Vivid imagination and big questions', 'Bossiness or fibbing while testing ideas', 'Fears of the dark or monsters', 'Learning turn-taking and rules', 'Emotional outbursts when tired'],
      helps: ['Pretend play', 'Practising turn-taking', 'Calm bedtime routines', 'Explaining the reasons for rules'],
    },
    sw: {
      label: 'Mtoto wa chekechea', ages: '4 hadi 5',
      summary: 'Mawazo na urafiki vinakua, bado anajifunza kudhibiti hisia.',
      typical: ['Mawazo hai na maswali makubwa', 'Kujifanya bosi au kusema uongo wakati wa kujaribu mawazo', 'Hofu ya giza au majini', 'Kujifunza kupokezana na kanuni', 'Milipuko ya hisia anapochoka'],
      helps: ['Mchezo wa kujifanya', 'Kufanya mazoezi ya kupokezana', 'Ratiba tulivu za kulala', 'Kueleza sababu za kanuni'],
    },
  },
  {
    from: 6, to: 8, key: 'early_school',
    en: {
      label: 'Early school age', ages: '6 to 8',
      summary: 'Building skills, friendships and a sense of competence at school.',
      typical: ['Worry about fitting in or doing well', 'Arguing back and testing rules', 'Strong sense of fairness', 'Tiredness and after-school meltdowns', 'Sibling rivalry'],
      helps: ['Praising effort over results', 'Problem-solving together', 'Predictable homework and bedtime routines', 'One-on-one time'],
    },
    sw: {
      label: 'Mtoto wa shule ya msingi', ages: '6 hadi 8',
      summary: 'Kujenga ujuzi, urafiki na hisia ya uwezo shuleni.',
      typical: ['Wasiwasi kuhusu kutosheleza au kufanya vizuri', 'Kubishana na kujaribu kanuni', 'Hisia kali ya haki', 'Uchovu na milipuko baada ya shule', 'Mashindano kati ya ndugu'],
      helps: ['Kusifu jitihada kuliko matokeo', 'Kutatua matatizo pamoja', 'Ratiba zinazotabirika za kazi za nyumbani na kulala', 'Wakati wa faragha na kila mtoto'],
    },
  },
  {
    from: 9, to: 12, key: 'middle_childhood',
    en: {
      label: 'Pre-teen', ages: '9 to 12',
      summary: 'Growing independence, peer influence and early puberty changes.',
      typical: ['Wanting more privacy and say', 'Friendship dramas', 'Mood swings as puberty begins', 'Pushing back on rules', 'More screen and social media interest'],
      helps: ['Listening before advising', 'Clear, agreed screen rules', 'Open talks about changing bodies', 'Respecting growing independence'],
    },
    sw: {
      label: 'Mtoto mkubwa', ages: '9 hadi 12',
      summary: 'Uhuru unaokua, ushawishi wa wenza na mabadiliko ya mapema ya ujana.',
      typical: ['Kutaka faragha zaidi na sauti', 'Tafrani za urafiki', 'Kubadilika hisia anapoanza ujana', 'Kupinga kanuni', 'Kuvutiwa zaidi na skrini na mitandao'],
      helps: ['Kusikiliza kabla ya kushauri', 'Kanuni wazi za skrini zilizokubaliwa', 'Mazungumzo wazi kuhusu mwili unaobadilika', 'Kuheshimu uhuru unaokua'],
    },
  },
  {
    from: 13, to: 17, key: 'teen',
    en: {
      label: 'Teen', ages: '13 to 17',
      summary: 'Forming identity and independence, with strong emotions and peer focus.',
      typical: ['Withdrawing from family and spending time alone', 'Moodiness and sleeping late', 'Risk-taking and testing limits', 'Heavy focus on friends', 'Strong opinions and arguments'],
      helps: ['Staying calm and choosing timing carefully', 'Respect and autonomy within clear limits', 'Regular low-pressure connection', 'Being available without pushing'],
    },
    sw: {
      label: 'Kijana', ages: '13 hadi 17',
      summary: 'Kujenga utambulisho na uhuru, akiwa na hisia kali na kuzingatia wenza.',
      typical: ['Kujitenga na familia na kuwa peke yake', 'Kubadilika hisia na kulala hadi kuchelewa', 'Kuchukua hatari na kujaribu mipaka', 'Kuzingatia sana marafiki', 'Maoni na mabishano makali'],
      helps: ['Kubaki mtulivu na kuchagua muda kwa makini', 'Heshima na uhuru ndani ya mipaka wazi', 'Kuwasiliana mara kwa mara bila shinikizo', 'Kuwepo bila kusukuma'],
    },
  },
  {
    from: 18, to: 25, key: 'young_adult',
    en: {
      label: 'Young adult', ages: '18 to 25',
      summary: 'Moving toward independence in study, work and relationships.',
      typical: ['Figuring out direction and identity', 'Wanting independence while still needing support', 'Stress about money, study or work'],
      helps: ['Treating them as an adult', 'Offering advice when asked', 'Staying warm and reliable'],
    },
    sw: {
      label: 'Kijana mzima', ages: '18 hadi 25',
      summary: 'Kuelekea uhuru katika masomo, kazi na mahusiano.',
      typical: ['Kutafuta mwelekeo na utambulisho', 'Kutaka uhuru huku akihitaji msaada', 'Wasiwasi kuhusu pesa, masomo au kazi'],
      helps: ['Kumtendea kama mtu mzima', 'Kutoa ushauri anapoomba', 'Kubaki mwenye upendo na wa kutegemewa'],
    },
  },
];

export function developmentalStage(age: number | null | undefined, language: Language = 'en'): DevelopmentalStage | null {
  if (age === null || age === undefined || !Number.isFinite(age)) return null;
  const found = STAGES.find((stage) => age >= stage.from && age <= stage.to);
  if (!found) return null;
  return { key: found.key, ...found[language] };
}

/** The stage a child moved into when going from one age to another, or null if it did not change. */
export function stageChange(previousAge: number | null | undefined, newAge: number | null | undefined, language: Language = 'en'): DevelopmentalStage | null {
  const before = developmentalStage(previousAge, language);
  const after = developmentalStage(newAge, language);
  return after && before && before.key !== after.key ? after : null;
}
