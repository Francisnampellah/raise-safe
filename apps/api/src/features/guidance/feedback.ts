import { z } from 'zod';

export const activityFeedbackStatuses = ['completed', 'skipped', 'helpful', 'not_a_fit'] as const;

export const activityFeedbackSchema = z.object({
  status: z.enum(activityFeedbackStatuses),
  note: z.string().trim().max(500).optional(),
  /** The plan this is about. Optional so older app versions keep working. */
  planId: z.string().uuid().optional(),
});
