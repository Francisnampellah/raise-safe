import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireSession } from './session';
import { authController, type AuthContext } from './controller';

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(10).max(128),
});
const emailSchema = z.object({ email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()) });
const verifyCodeSchema = emailSchema.extend({ code: z.string().regex(/^\d{6}$/, 'Enter the six-digit code from your email.') });

export const authRoutes = new Hono<AuthContext>();

authRoutes.post('/request-code', zValidator('json', emailSchema), (c) => authController.requestCode(c, c.req.valid('json').email));
authRoutes.post('/verify-code', zValidator('json', verifyCodeSchema), (c) => {
  const input = c.req.valid('json');
  return authController.verifyCode(c, input.email, input.code);
});
authRoutes.post('/signup', zValidator('json', credentialsSchema), (c) => authController.signUp(c, c.req.valid('json')));
authRoutes.post('/login', zValidator('json', credentialsSchema), (c) => authController.logIn(c, c.req.valid('json')));
authRoutes.post('/logout', requireSession, (c) => authController.logOut(c));
authRoutes.delete('/account', requireSession, (c) => authController.deleteAccount(c));
