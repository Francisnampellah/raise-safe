import * as SecureStore from 'expo-secure-store';
import type { DailyGuidance } from '../../lib/api';

export type SavedPlan = {
  dateKey: string; // local calendar day, 'YYYY-MM-DD'
  createdAt: string; // ISO timestamp of when the plan was made
  plan: DailyGuidance;
  id?: string; // server id, so a rating can be tied to this plan
};

const indexKey = (childId: string) => `raise-safe-plans-${childId}`;
const planKey = (childId: string, dateKey: string) => `raise-safe-plans-${childId}-${dateKey}`;
const MAX_PLANS = 30;

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day so "today's plan" matches the user's own day, not UTC. */
export function todayKey(at: Date = new Date()) {
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}

export async function savePlanToHistory(childId: string, plan: DailyGuidance, id?: string): Promise<SavedPlan> {
  const createdAt = new Date();
  const dateKey = todayKey(createdAt);
  const entry: SavedPlan = { dateKey, createdAt: createdAt.toISOString(), plan, ...(id ? { id } : {}) };
  await SecureStore.setItemAsync(planKey(childId, dateKey), JSON.stringify(entry));

  const index = await loadIndex(childId);
  const next = [dateKey, ...index.filter((key) => key !== dateKey)];
  const evicted = next.slice(MAX_PLANS);
  await SecureStore.setItemAsync(indexKey(childId), JSON.stringify(next.slice(0, MAX_PLANS)));
  for (const key of evicted) await SecureStore.deleteItemAsync(planKey(childId, key));
  return entry;
}

export async function loadPlanHistory(childId: string): Promise<SavedPlan[]> {
  const index = await loadIndex(childId);
  const entries = await Promise.all(
    index.map(async (dateKey) => {
      try {
        const value = await SecureStore.getItemAsync(planKey(childId, dateKey));
        const entry = value ? (JSON.parse(value) as SavedPlan) : null;
        return entry && entry.dateKey === dateKey && entry.plan?.dailyFocus ? entry : null;
      } catch {
        return null;
      }
    }),
  );
  // Newest first; today's plan is always index[0] in a healthy index.
  return entries.filter((entry): entry is SavedPlan => entry !== null).sort((a, b) => (a.dateKey < b.dateKey ? 1 : -1));
}

export function clearPlanHistory(childId: string) {
  return loadIndex(childId).then((index) =>
    Promise.all([
      ...index.map((dateKey) => SecureStore.deleteItemAsync(planKey(childId, dateKey))),
      SecureStore.deleteItemAsync(indexKey(childId)),
    ]),
  );
}

async function loadIndex(childId: string): Promise<string[]> {
  try {
    const value = await SecureStore.getItemAsync(indexKey(childId));
    const index = value ? (JSON.parse(value) as string[]) : [];
    return Array.isArray(index) ? index : [];
  } catch {
    return [];
  }
}
