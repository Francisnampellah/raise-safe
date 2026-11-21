import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireSession } from './session';
import { limitByIp } from '../../lib/rateLimit';
import { authController, type AuthContext } from './controller';

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(10).max(128),
});
const emailSchema = z.object({ email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()), language: z.enum(['en', 'sw']).optional() });
const verifyCodeSchema = emailSchema.extend({ code: z.string().regex(/^\d{6}$/, 'Enter the six-digit code from your email.') });
const languageSchema = z.object({ language: z.enum(['en', 'sw']) });

export const authRoutes = new Hono<AuthContext>();

authRoutes.post('/request-code', limitByIp('request-code', 20, 3_600_000, 'Too many sign-in attempts from this connection. Please try again later.'), zValidator('json', emailSchema), (c) => authController.requestCode(c, c.req.valid('json').email, c.req.valid('json').language));
authRoutes.post('/verify-code', limitByIp('verify-code', 60, 3_600_000, 'Too many sign-in attempts from this connection. Please try again later.'), zValidator('json', verifyCodeSchema), (c) => {
  const input = c.req.valid('json');
  return authController.verifyCode(c, input.email, input.code, input.language);
});
authRoutes.patch('/language', requireSession, zValidator('json', languageSchema), (c) => authController.setLanguage(c, c.req.valid('json').language));
authRoutes.post('/logout', requireSession, (c) => authController.logOut(c));
authRoutes.delete('/account', requireSession, (c) => authController.deleteAccount(c));
