import type { Context } from 'hono';
import type { DatabaseClient } from '../../lib/prisma';
import type { Language } from '../../lib/language';
import { AuthServiceError, deleteAccount, logIn, logOut, requestCode, setLanguage, signUp, verifyCode, type AuthEnvironment, type Credentials } from './service';

export type AuthContext = { Bindings: AuthEnvironment; Variables: { userId: string; prisma: DatabaseClient } };
type AuthHttpContext = Context<AuthContext>;

const execute = async (c: AuthHttpContext, action: () => Promise<Response>) => {
  try { return await action(); }
  catch (error) {
    if (error instanceof AuthServiceError) return c.json({ error: error.message }, error.status);
    throw error;
  }
};

export const authController = {
  requestCode: (c: AuthHttpContext, email: string, language?: Language) => execute(c, async () => { await requestCode(c.env, email, language); return c.json({ message: 'A sign-in code is on its way.' }, 202); }),
  verifyCode: (c: AuthHttpContext, email: string, code: string, language?: Language) => execute(c, async () => c.json(await verifyCode(c.get('prisma'), c.env, email, code, language))),
  signUp: (c: AuthHttpContext, input: Credentials) => execute(c, async () => c.json(await signUp(c.get('prisma'), input), 201)),
  logIn: (c: AuthHttpContext, input: Credentials) => execute(c, async () => c.json(await logIn(c.get('prisma'), input))),
  setLanguage: (c: AuthHttpContext, language: Language) => execute(c, async () => c.json({ language: await setLanguage(c.env, c.get('userId'), language) })),
  logOut: (c: AuthHttpContext) => execute(c, async () => { await logOut(c.get('prisma'), c.req.header('authorization')!.slice(7)); return c.body(null, 204); }),
  deleteAccount: (c: AuthHttpContext) => execute(c, async () => { await deleteAccount(c.get('prisma'), c.get('userId')); return c.body(null, 204); }),
};