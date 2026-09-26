import { describe, expect, it } from 'vitest';
import { createSafetyEscalationReply, isUrgentSafetyConcern } from './escalation';

describe('safety escalation', () => {
  it.each(['My child is not safe at home.', 'I am worried they may self-harm.', 'There is immediate danger.'])('detects urgent safety language', (message) => {
    expect(isUrgentSafetyConcern(message)).toBe(true);
  });

  it('does not escalate ordinary parenting support', () => {
    expect(isUrgentSafetyConcern('How can I make bedtime less stressful?')).toBe(false);
  });

  it('returns a fixed non-AI emergency boundary', () => {
    const reply = createSafetyEscalationReply();
    expect(reply.source).toBe('Safety escalation protocol');
    expect(reply.content).toContain('local emergency number');
  });
});
