export type Language = 'en' | 'sw';

export const LANGUAGES = ['en', 'sw'] as const;

export const languageName = (language: Language) => (language === 'sw' ? 'Swahili' : 'English');

// Swahili and English share a few short words, so detection counts several hits before switching.
// Very short messages still switch on a word that only appears in Swahili ("asante", "hapana").
const SWAHILI = new Set(`
  na ya wa kwa ni za la kwamba lakini au hata pia sana tu bado tena kila siku wiki mwezi mwaka
  hii hiyo hilo huyu yule hawa wale hizi hizo
  mimi wewe yeye sisi ninyi wao yangu wangu yake wake yetu wetu yao
  nini kwanini vipi lini wapi nani je
  moja mbili tatu nne tano sita saba nane tisa kumi
  mtoto watoto mwanangu baba mama dada kaka rafiki jirani
  shule chakula usingizi ndoto asubuhi mchana jioni usiku leo kesho jana sasa
  kulala kula kunywa kucheza kusoma kuandika kwenda kuja kufanya kusema
  analia anacheka anaogopa anapenda hapendi hataki anasema alisema amesema
  hasira huzuni furaha woga tabia mazoea malezi
  ndiyo hapana sawa asante karibu pole tafadhali habari
`.split(/\s+/).filter(Boolean));

const ENGLISH = new Set(`
  the and is are was were to of in on for with that this it he she they i you not but at be been
  have has had do does did my his her their we me him them as so if when what why how can will
  would should could just get got about there here from by or an a very really too also because
  after before again still only more most some any no yes ok okay please thanks thank hello hi
  child children kid kids son daughter school food sleep night morning today tomorrow yesterday
`.split(/\s+/).filter(Boolean));

const STRONG_SWAHILI = new Set(`
  ndiyo hapana sawa asante karibu pole tafadhali habari nini kwanini vipi lini wapi nani je
  mimi wewe yeye sisi ninyi wao mwanangu mtoto watoto usingizi chakula shule giza
  anaogopa anapenda hapendi hataki analia amesema alisema
`.split(/\s+/).filter(Boolean));

const words = (text: string) => text.toLowerCase().match(/\p{L}+/gu) ?? [];

/** Rough Swahili/English detection, used to pick reply and fixed-copy language. */
export function detectLanguage(text: string, fallback: Language = 'en'): Language {
  const tokens = words(text);
  if (!tokens.length) return fallback;
  // One or two words are usually "ok", "thanks" or a name, which say nothing reliable about the
  // language, so keep whatever the parent was already using unless the word is clearly Swahili.
  if (tokens.length < 3) return tokens.some((word) => STRONG_SWAHILI.has(word)) ? 'sw' : fallback;
  const swahili = new Set(tokens.filter((word) => SWAHILI.has(word)));
  const english = new Set(tokens.filter((word) => ENGLISH.has(word)));
  if (tokens.some((word) => STRONG_SWAHILI.has(word)) && swahili.size >= english.size) return 'sw';
  if (swahili.size >= 2 && swahili.size > english.size) return 'sw';
  if (english.size && english.size >= swahili.size) return 'en';
  return fallback;
}

export function asLanguage(value: unknown, fallback: Language = 'en'): Language {
  return value === 'sw' ? 'sw' : value === 'en' ? 'en' : fallback;
}
