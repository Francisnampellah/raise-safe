import { clearCoachNotes, removeChild, removeMemory, type WriteDeps } from './writes';

/**
 * Destructive requests made through the coach never run straight away. The coach asks the parent to confirm,
 * the request is stored here, and it runs only if the parent confirms in a LATER message, within a few minutes.
 * An action created during the current turn can never be confirmed in the same turn, so the model cannot
 * confirm on the parent's behalf. Account deletion is deliberately not an action: it stays in the app.
 */
export const ACTION_KINDS = ['delete_child', 'delete_memory', 'clear_coach_notes'] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

export const CONFIRMATION_WINDOW_MS = 10 * 60_000;

export type OpenAction = { id: string; kind: ActionKind; summary: string };

/** Records a request that needs confirming. Any earlier open request from this parent is replaced. */
export async function requestAction(deps: WriteDeps, input: { kind: ActionKind; payload: Record<string, string>; summary: string }, now: Date = new Date()): Promise<OpenAction> {
  await deps.db.pendingAction.updateMany({ where: { userId: deps.userId, resolvedAt: null }, data: { resolvedAt: now } });
  const id = crypto.randomUUID();
  await deps.db.pendingAction.create({
    data: { id, userId: deps.userId, kind: input.kind, payload: JSON.stringify(input.payload), summary: input.summary.slice(0, 300), createdAt: now, expiresAt: new Date(now.getTime() + CONFIRMATION_WINDOW_MS) },
  });
  return { id, kind: input.kind, summary: input.summary };
}

/** The request still waiting for a yes or no, if any. */
export async function openAction(deps: WriteDeps, now: Date = new Date()): Promise<OpenAction | null> {
  const row = await deps.db.pendingAction.findFirst({ where: { userId: deps.userId, resolvedAt: null, expiresAt: { gt: now } }, orderBy: { createdAt: 'desc' }, select: { id: true, kind: true, summary: true } });
  return row ? { id: row.id, kind: row.kind as ActionKind, summary: row.summary } : null;
}

export type ConfirmResult =
  | { status: 'done'; kind: ActionKind; summary: string; deletedChildId?: string }
  | { status: 'nothing_to_confirm' }
  | { status: 'too_soon' }
  | { status: 'failed' };

/**
 * Runs the open request. `turnStartedAt` is when the parent's current message was sent: only requests created
 * before it, in an earlier turn, can be confirmed.
 */
export async function confirmAction(deps: WriteDeps, turnStartedAt: Date, now: Date = new Date()): Promise<ConfirmResult> {
  const row = await deps.db.pendingAction.findFirst({ where: { userId: deps.userId, resolvedAt: null, expiresAt: { gt: now } }, orderBy: { createdAt: 'desc' } });
  if (!row) return { status: 'nothing_to_confirm' };
  if (row.createdAt.getTime() >= turnStartedAt.getTime()) return { status: 'too_soon' };
  // Claim it first so a repeated confirmation cannot run it twice.
  const claimed = await deps.db.pendingAction.updateMany({ where: { id: row.id, resolvedAt: null }, data: { resolvedAt: now } });
  if (claimed.count !== 1) return { status: 'nothing_to_confirm' };

  let payload: Record<string, string> = {};
  try { payload = JSON.parse(row.payload) as Record<string, string>; } catch { return { status: 'failed' }; }
  const kind = row.kind as ActionKind;
  let ok = false;
  if (kind === 'delete_child' && payload.childId) ok = await removeChild(deps, payload.childId);
  else if (kind === 'delete_memory' && payload.memoryId) ok = await removeMemory(deps, payload.memoryId);
  else if (kind === 'clear_coach_notes' && payload.childId) ok = await clearCoachNotes(deps, payload.childId);
  return ok ? { status: 'done', kind, summary: row.summary, ...(kind === 'delete_child' ? { deletedChildId: payload.childId } : {}) } : { status: 'failed' };
}

/** Drops the open request without running it. */
export async function cancelAction(deps: WriteDeps, now: Date = new Date()): Promise<boolean> {
  const result = await deps.db.pendingAction.updateMany({ where: { userId: deps.userId, resolvedAt: null }, data: { resolvedAt: now } });
  return result.count > 0;
}
