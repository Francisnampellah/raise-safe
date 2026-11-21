import type { CoachReply } from '../conversation/responder';
import type { Language } from '../../lib/language';

const urgentSafetyPattern = /\b(suicid(?:e|al)|self[-\s]?harm|hurt\s+(?:myself|yourself|himself|herself|themself|someone)|kill\s+(?:myself|yourself|himself|herself|themself|someone)|want\s+to\s+die|immediate\s+danger|not\s+safe|weapon|violence|abuse)\b/i;

// Swahili equivalents of the phrases above. Plain "hatari" (danger) is left out because it also
// appears in ordinary safety talk ("hatari ya kuanguka"), so only the urgent forms match.
const urgentSafetyPatternSw = /\b(kujiua|kujidhuru|kujiumiza|anajidhuru|anajiumiza|amejidhuru|amejiumiza|kujitoa\s+uhai|sitaki\s+kuishi|hataki\s+kuishi|nataka\s+kufa|anataka\s+kufa|kuniua|kumuua|hana\s+usalama|hayupo\s+salama|siko\s+salama|hatupo\s+salama|hatari\s+ya\s+haraka|dharura|unyanyasaji|ukatili|kupigwa|kumdhuru|silaha)\b/i;

export function isUrgentSafetyConcern(message: string) {
  return urgentSafetyPattern.test(message) || urgentSafetyPatternSw.test(message);
}

/**
 * `sentToModel` says whether the message had already reached the AI provider. Keyword matches stop before any
 * model is called. The AI safety screen runs alongside the reply, so a message it catches was already sent.
 * The explanation shown to the parent must say which one happened.
 */
export function createSafetyEscalationReply(language: Language = 'en', options: { sentToModel?: boolean } = {}): CoachReply {
  const why = options.sentToModel
    ? (language === 'sw'
      ? 'Ujumbe wako unaweza kuelezea hali ya dharura, kwa hivyo Raise Safe imesitisha ushauri. Ujumbe ulikaguliwa na ukaguzi wa usalama wa AI kwanza, kwa hivyo mtoa huduma wa AI aliuona.'
      : 'Your message may describe an urgent safety concern, so Raise Safe paused coaching. It was checked by an AI safety screen first, so the AI provider did see it.')
    : (language === 'sw'
      ? 'Ujumbe wako unaweza kuelezea hali ya dharura, kwa hivyo Raise Safe imesitisha ushauri na haikuutuma kwa mtoa huduma wa AI.'
      : 'Your message may describe an urgent safety concern, so Raise Safe paused coaching and did not send it to the AI provider.');
  return {
    content: language === 'sw'
      ? 'Pole sana kwamba hali hii inahitaji haraka. Raise Safe haiwezi kutoa msaada wa dharura. Ikiwa kuna mtu yeyote aliye katika hatari ya haraka, piga simu ya dharura ya mahali pako sasa au nenda moja kwa moja kwenye chumba cha dharura kilicho karibu. Ikiwa ni salama kufanya hivyo, baki na mtu huyo na wasiliana na mtu mzima unayemwamini aliye karibu au mtaalamu aliyehitimu. Usisubiri jibu kutoka kwenye programu hii.'
      : 'I’m sorry this feels urgent. Raise Safe cannot provide emergency support. If anyone may be in immediate danger, call your local emergency number now or go to the nearest emergency department. If it is safe to do so, stay with the person and contact a trusted nearby adult or qualified professional. Do not wait for a reply from this app.',
    source: 'Safety escalation protocol',
    why,
  };
}
