import * as SecureStore from 'expo-secure-store';
import type { AuthResult } from '../../lib/api';

const SESSION_KEY = 'raise-safe-session';

export type StoredSession = AuthResult;

export async function saveSession(session: StoredSession) {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
}

export async function loadSession(): Promise<StoredSession | null> {
  const value = await SecureStore.getItemAsync(SESSION_KEY);
  if (!value) return null;

  try {
    const session = JSON.parse(value) as StoredSession;
    if (!session.session?.token || !session.user?.email || new Date(session.session.expiresAt) <= new Date()) {
      await clearSession();
      return null;
    }
    return session;
  } catch {
    await clearSession();
    return null;
  }
}

export function clearSession() {
  return SecureStore.deleteItemAsync(SESSION_KEY);
}
