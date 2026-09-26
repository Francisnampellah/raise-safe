import { createDailyGuidance, type GuidanceProfile } from '../guidance/plan';

export type CoachingContext = GuidanceProfile & {
  latestFeedback?: { status: string; note: string | null };
};

export type CoachReply = {
  content: string;
  source: string;
  why: string;
};

export interface CoachResponder {
  reply(parentMessage: string, context: CoachingContext): CoachReply;
}

class DeterministicCoachResponder implements CoachResponder {
  reply(parentMessage: string, context: CoachingContext): CoachReply {
    const guidance = createDailyGuidance(context);
    const feedbackContext = context.latestFeedback
      ? ` You recently marked an activity as ${context.latestFeedback.status.replaceAll('_', ' ')}${context.latestFeedback.note ? ` and noted “${context.latestFeedback.note}”` : ''}.`
      : '';

    return {
      content: `For ${context.name}, start with this small next step: ${guidance.activity}\n\nYou could ask: ${guidance.conversationStarter}\n\n${guidance.reflection}${feedbackContext}\n\nThis is practical parenting support, not a diagnosis or emergency service. For urgent safety concerns, contact local emergency or qualified professional support.`,
      source: 'Saved child profile, today’s deterministic guidance, and your latest activity feedback',
      why: `I used ${context.name}'s saved age, interests, challenge, and goal to keep this suggestion specific. Your message (“${parentMessage.slice(0, 120)}”) is stored in this private conversation.`,
    };
  }
}

export const coachResponder: CoachResponder = new DeterministicCoachResponder();
