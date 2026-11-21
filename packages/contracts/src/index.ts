import { z } from 'zod';

export const createChildSchema = z.object({
  name: z.string().trim().min(1).max(80),
  age: z.number().int().min(0).max(25).optional(),
  gender: z.enum(['girl', 'boy', 'non_binary']).optional(),
  interests: z.string().trim().max(500).optional(),
  challenges: z.string().trim().max(500).optional(),
  goals: z.string().trim().max(500).optional(),
});

export type CreateChildInput = z.infer<typeof createChildSchema>;
