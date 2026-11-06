import type { Context } from 'hono';
import { createDailyGuidance } from '../guidance/plan';
import { asLanguage } from '../../lib/language';
import * as childrenService from './service';

export type ChildrenContext = { Bindings: { DB: D1Database }; Variables: { userId: string; prisma: import('../../lib/prisma').DatabaseClient } };
type ChildrenHttpContext = Context<ChildrenContext>;

const notFound = (c: ChildrenHttpContext) => c.json({ error: 'Child profile not found' }, 404);

export const childrenController = {
  list: async (c: ChildrenHttpContext) => c.json({ children: await childrenService.listChildren(c.get('prisma'), c.get('userId')) }),
  guidance: async (c: ChildrenHttpContext, childId: string) => {
    const profile = await childrenService.getGuidanceProfile(c.get('prisma'), c.get('userId'), childId);
    return profile ? c.json({ guidance: createDailyGuidance(profile, asLanguage(c.req.query('lang'))) }) : notFound(c);
  },
  listFeedback: async (c: ChildrenHttpContext, childId: string) => {
    const feedback = await childrenService.listActivityFeedback(c.get('prisma'), c.get('userId'), childId);
    return feedback ? c.json({ feedback }) : notFound(c);
  },
  createFeedback: async (c: ChildrenHttpContext, childId: string, input: childrenService.FeedbackInput) => {
    const feedback = await childrenService.createActivityFeedback(c.get('prisma'), c.get('userId'), childId, input);
    return feedback ? c.json({ feedback }, 201) : notFound(c);
  },
  listCheckIns: async (c: ChildrenHttpContext, childId: string) => {
    const checkIns = await childrenService.listCheckIns(c.get('prisma'), c.env.DB, c.get('userId'), childId);
    return checkIns ? c.json({ checkIns }) : notFound(c);
  },
  createCheckIn: async (c: ChildrenHttpContext, childId: string, input: childrenService.CheckInInput) => {
    const checkIn = await childrenService.createCheckIn(c.get('prisma'), c.env.DB, c.get('userId'), childId, input);
    return checkIn ? c.json({ checkIn }, 201) : notFound(c);
  },
  progress: async (c: ChildrenHttpContext, childId: string) => {
    const progress = await childrenService.getProgress(c.get('prisma'), c.env.DB, c.get('userId'), childId);
    return progress ? c.json({ progress }) : notFound(c);
  },
  update: async (c: ChildrenHttpContext, childId: string, input: childrenService.ChildUpdate) => {
    const child = await childrenService.updateChild(c.get('prisma'), c.get('userId'), childId, input);
    return child ? c.json({ child }) : notFound(c);
  },
  delete: async (c: ChildrenHttpContext, childId: string) => {
    return (await childrenService.deleteChild(c.get('prisma'), c.get('userId'), childId)) ? c.body(null, 204) : notFound(c);
  },
  create: async (c: ChildrenHttpContext, input: childrenService.ChildInput) => c.json({ child: await childrenService.createChild(c.get('prisma'), c.get('userId'), input) }, 201),
};