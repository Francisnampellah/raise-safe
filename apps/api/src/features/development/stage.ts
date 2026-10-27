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

const STAGES: (DevelopmentalStage & { from: number; to: number })[] = [
  {
    from: 0, to: 1, key: 'infant', label: 'Infant', ages: '0 to 1',
    summary: 'Learning to trust, communicate needs and explore through senses and movement.',
    typical: ['Crying is the main way of communicating', 'Separation worry begins', 'Sleep patterns shift often', 'Putting everything in the mouth'],
    helps: ['Responding warmly and consistently', 'Predictable routines', 'Talking, singing and reading together'],
  },
  {
    from: 2, to: 3, key: 'toddler', label: 'Toddler', ages: '2 to 3',
    summary: 'Wanting independence before having the words or self-control for it.',
    typical: ['Tantrums and big feelings', 'Saying "no" and "mine"', 'Testing limits', 'Struggling with transitions and sharing', 'Limited language to explain feelings'],
    helps: ['Simple choices between two options', 'Naming feelings', 'Short, consistent limits', 'Warnings before transitions'],
  },
  {
    from: 4, to: 5, key: 'preschool', label: 'Preschool', ages: '4 to 5',
    summary: 'Growing imagination and friendships, still learning to manage emotions.',
    typical: ['Vivid imagination and big questions', 'Bossiness or fibbing while testing ideas', 'Fears of the dark or monsters', 'Learning turn-taking and rules', 'Emotional outbursts when tired'],
    helps: ['Pretend play', 'Practising turn-taking', 'Calm bedtime routines', 'Explaining the reasons for rules'],
  },
  {
    from: 6, to: 8, key: 'early_school', label: 'Early school age', ages: '6 to 8',
    summary: 'Building skills, friendships and a sense of competence at school.',
    typical: ['Worry about fitting in or doing well', 'Arguing back and testing rules', 'Strong sense of fairness', 'Tiredness and after-school meltdowns', 'Sibling rivalry'],
    helps: ['Praising effort over results', 'Problem-solving together', 'Predictable homework and bedtime routines', 'One-on-one time'],
  },
  {
    from: 9, to: 12, key: 'middle_childhood', label: 'Pre-teen', ages: '9 to 12',
    summary: 'Growing independence, peer influence and early puberty changes.',
    typical: ['Wanting more privacy and say', 'Friendship dramas', 'Mood swings as puberty begins', 'Pushing back on rules', 'More screen and social media interest'],
    helps: ['Listening before advising', 'Clear, agreed screen rules', 'Open talks about changing bodies', 'Respecting growing independence'],
  },
  {
    from: 13, to: 17, key: 'teen', label: 'Teen', ages: '13 to 17',
    summary: 'Forming identity and independence, with strong emotions and peer focus.',
    typical: ['Withdrawing from family and spending time alone', 'Moodiness and sleeping late', 'Risk-taking and testing limits', 'Heavy focus on friends', 'Strong opinions and arguments'],
    helps: ['Staying calm and choosing timing carefully', 'Respect and autonomy within clear limits', 'Regular low-pressure connection', 'Being available without pushing'],
  },
  {
    from: 18, to: 25, key: 'young_adult', label: 'Young adult', ages: '18 to 25',
    summary: 'Moving toward independence in study, work and relationships.',
    typical: ['Figuring out direction and identity', 'Wanting independence while still needing support', 'Stress about money, study or work'],
    helps: ['Treating them as an adult', 'Offering advice when asked', 'Staying warm and reliable'],
  },
];

export function developmentalStage(age: number | null | undefined): DevelopmentalStage | null {
  if (age === null || age === undefined || !Number.isFinite(age)) return null;
  const found = STAGES.find((stage) => age >= stage.from && age <= stage.to);
  if (!found) return null;
  const { from: _from, to: _to, ...stage } = found;
  return stage;
}

/** The stage a child moved into when going from one age to another, or null if it did not change. */
export function stageChange(previousAge: number | null | undefined, newAge: number | null | undefined): DevelopmentalStage | null {
  const before = developmentalStage(previousAge);
  const after = developmentalStage(newAge);
  return after && before && before.key !== after.key ? after : null;
}
