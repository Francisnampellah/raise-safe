import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireSession } from '../auth/session';
import { activityFeedbackSchema } from '../guidance/feedback';
import { childrenController, type ChildrenContext } from './controller';

const genderSchema = z.enum(['girl', 'boy', 'non_binary']);
const childSchema = z.object({
  name: z.string().trim().min(1).max(80),
  age: z.number().int().min(0).max(25).optional(),
  gender: genderSchema.optional(),
  interests: z.string().trim().max(500).optional(),
  challenges: z.string().trim().max(500).optional(),
  goals: z.string().trim().max(500).optional(),
});
const childIdSchema = z.object({ id: z.string().uuid() });
const childUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  age: z.number().int().min(0).max(25).nullable().optional(),
  gender: genderSchema.nullable().optional(),
  interests: z.string().trim().max(500).nullable().optional(),
  challenges: z.string().trim().max(500).nullable().optional(),
  goals: z.string().trim().max(500).nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, 'Provide at least one profile field to update.');
const checkInSchema = z.object({
  wins: z.string().trim().max(500).optional(),
  challenge: z.string().trim().max(500).optional(),
  nextStep: z.string().trim().max(500).optional(),
}).refine((value) => Boolean(value.wins || value.challenge || value.nextStep), 'Add at least one reflection.');

export const childrenRoutes = new Hono<ChildrenContext>();
childrenRoutes.use('*', requireSession);

childrenRoutes.get('/', (c) => childrenController.list(c));
childrenRoutes.get('/:id/guidance', zValidator('param', childIdSchema), (c) => childrenController.guidance(c, c.req.valid('param').id));
childrenRoutes.get('/:id/activity-feedback', zValidator('param', childIdSchema), (c) => childrenController.listFeedback(c, c.req.valid('param').id));
childrenRoutes.post('/:id/activity-feedback', zValidator('param', childIdSchema), zValidator('json', activityFeedbackSchema), (c) => childrenController.createFeedback(c, c.req.valid('param').id, c.req.valid('json')));
childrenRoutes.get('/:id/check-ins', zValidator('param', childIdSchema), (c) => childrenController.listCheckIns(c, c.req.valid('param').id));
childrenRoutes.get('/:id/progress', zValidator('param', childIdSchema), (c) => childrenController.progress(c, c.req.valid('param').id));
childrenRoutes.post('/:id/check-ins', zValidator('param', childIdSchema), zValidator('json', checkInSchema), (c) => childrenController.createCheckIn(c, c.req.valid('param').id, c.req.valid('json')));
childrenRoutes.patch('/:id', zValidator('param', childIdSchema), zValidator('json', childUpdateSchema), (c) => childrenController.update(c, c.req.valid('param').id, c.req.valid('json')));
childrenRoutes.delete('/:id', zValidator('param', childIdSchema), (c) => childrenController.delete(c, c.req.valid('param').id));
childrenRoutes.post('/', zValidator('json', childSchema), (c) => childrenController.create(c, c.req.valid('json')));
