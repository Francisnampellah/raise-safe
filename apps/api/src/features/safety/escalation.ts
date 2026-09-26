import type { CoachReply } from '../conversation/responder';

const urgentSafetyPattern = /\b(suicid(?:e|al)|self[-\s]?harm|hurt\s+(?:myself|yourself|himself|herself|themself|someone)|kill\s+(?:myself|yourself|himself|herself|themself|someone)|want\s+to\s+die|immediate\s+danger|not\s+safe|weapon|violence|abuse)\b/i;

export function isUrgentSafetyConcern(message: string) {
  return urgentSafetyPattern.test(message);
}

export function createSafetyEscalationReply(): CoachReply {
  return {
    content: 'I’m sorry this feels urgent. Raise Safe cannot provide emergency support. If anyone may be in immediate danger, call your local emergency number now or go to the nearest emergency department. If it is safe to do so, stay with the person and contact a trusted nearby adult or qualified professional. Do not wait for a reply from this app.',
    source: 'Safety escalation protocol',
    why: 'Your message may describe an urgent safety concern, so Raise Safe paused coaching and did not send it to the AI provider.',
  };
}
