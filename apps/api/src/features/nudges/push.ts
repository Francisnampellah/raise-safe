import type { DatabaseClient } from '../../lib/prisma';
import type { Language } from '../../lib/language';

/**
 * Push delivery through the Expo push service, plus the list of devices to deliver to. A push only says that the
 * coach sent a message; the message itself, which can mention a child, stays in the chat and is never put on a lock
 * screen. Tokens and message text are never logged.
 */
const EXPO_ENDPOINT = 'https://exp.host/--/api/v2/push/send';
export const TOKEN_PATTERN = /^(Exponent|Expo)PushToken\[[^\]\s]{8,200}\]$/;
export type Platform = 'ios' | 'android' | 'other';

export const pushCopy = (language: Language) => language === 'sw'
  ? { title: 'Raise Safe', body: 'Kocha wako amekutumia ujumbe.' }
  : { title: 'Raise Safe', body: 'Your coach sent you a message.' };

export async function registerPushToken(db: DatabaseClient, input: { userId: string; token: string; platform: Platform }): Promise<boolean> {
  if (!TOKEN_PATTERN.test(input.token)) return false;
  const now = new Date();
  // A token belongs to one device. If someone else signed in on it before, it moves to the current account.
  await db.pushToken.upsert({
    where: { token: input.token },
    create: { id: crypto.randomUUID(), userId: input.userId, token: input.token, platform: input.platform, createdAt: now },
    update: { userId: input.userId, platform: input.platform, disabledAt: null },
  });
  return true;
}

export async function removePushToken(db: DatabaseClient, userId: string, token: string): Promise<void> {
  await db.pushToken.deleteMany({ where: { userId, token } });
}

export async function hasActivePushToken(db: DatabaseClient, userId: string): Promise<boolean> {
  return (await db.pushToken.count({ where: { userId, disabledAt: null } })) > 0;
}

type ExpoTicket = { status?: string; details?: { error?: string } };

/** Sends one push to every active device of the parent. Returns how many were accepted. Never throws. */
export async function sendPush(db: DatabaseClient, userId: string, language: Language, data: Record<string, unknown>, fetchImpl: typeof fetch = fetch): Promise<{ sent: number }> {
  try {
    const devices = await db.pushToken.findMany({ where: { userId, disabledAt: null }, select: { id: true, token: true } });
    if (!devices.length) return { sent: 0 };
    const copy = pushCopy(language);
    const response = await fetchImpl(EXPO_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(devices.map((device) => ({ to: device.token, title: copy.title, body: copy.body, sound: 'default', data }))),
    });
    if (!response.ok) return { sent: 0 };
    const tickets = ((await response.json()) as { data?: ExpoTicket[] }).data ?? [];
    let sent = 0;
    const now = new Date();
    for (const [index, ticket] of tickets.entries()) {
      const device = devices[index];
      if (!device) continue;
      if (ticket.status === 'ok') { sent += 1; await db.pushToken.update({ where: { id: device.id }, data: { lastUsedAt: now } }); }
      // The device uninstalled the app or turned notifications off for good: stop using this token.
      else if (ticket.details?.error === 'DeviceNotRegistered') await db.pushToken.update({ where: { id: device.id }, data: { disabledAt: now } });
    }
    return { sent };
  } catch (error) {
    console.error('push.send.failed', { name: error instanceof Error ? error.name : 'unknown' });
    return { sent: 0 };
  }
}
