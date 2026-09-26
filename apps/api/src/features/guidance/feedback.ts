import { z } from 'zod';

export const activityFeedbackStatuses = ['completed', 'skipped', 'helpful', 'not_a_fit'] as const;

export const activityFeedbackSchema = z.object({
  status: z.enum(activityFeedbackStatuses),
  note: z.string().trim().max(500).optional(),
});
