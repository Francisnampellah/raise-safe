import { asLanguage, detectLanguage } from '../../lib/language';
import { runScreenOnly, runTurn, storeCoachReply, type TurnDeps } from './turn';

/** A message claimed for processing but not finished after this long is treated as abandoned and tried again. */
const CLAIM_TIMEOUT_MS = 3 * 60_000;

export type PendingResult = { processed: number; remaining: number };

/**
 * Answers parent messages that were kept because the coach was unreachable when they were sent.
 * Oldest first, so the conversation reads in order. Stops at the first message that still cannot be
 * answered, since the model is evidently still down. Safe to run from several places at once: each
 * message is claimed before it is worked on.
 */
export async function processPending(deps: TurnDeps, options: { conversationId?: string; limit?: number } = {}): Promise<PendingResult> {
  const { db } = deps;
  const limit = options.limit ?? 10;
  const stale = new Date(Date.now() - CLAIM_TIMEOUT_MS);
  const waiting = await db.conversationMessage.findMany({
    where: {
      role: 'parent', archivedAt: null,
      ...(options.conversationId ? { conversationId: options.conversationId } : {}),
      OR: [{ pending: 1 }, { pending: 2, pendingClaimedAt: { lt: stale } }],
    },
    orderBy: { createdAt: 'asc' },
    take: limit,
    select: { id: true, content: true, createdAt: true, conversation: { select: { id: true, userId: true, childId: true, summary: true, summarizedMessages: true, child: { select: { name: true } } } } },
  });

  let processed = 0;
  for (const item of waiting) {
    // Claim it. If another worker got there first, leave it to them.
    const claimed = await db.conversationMessage.updateMany({
      where: { id: item.id, OR: [{ pending: 1 }, { pending: 2, pendingClaimedAt: { lt: stale } }] },
      data: { pending: 2, pendingClaimedAt: new Date() },
    });
    if (claimed.count !== 1) continue;

    const { conversation } = item;
    let result;
    try {
      result = await runTurn(deps, {
        userId: conversation.userId, childId: conversation.childId, childName: conversation.child.name,
        message: item.content, language: detectLanguage(item.content, asLanguage(undefined)), sentAt: item.createdAt, late: true,
        conversation: { id: conversation.id, summary: conversation.summary, summarizedMessages: conversation.summarizedMessages },
      });
    } catch {
      result = { kind: 'unavailable' as const };
    }
    if (result.kind === 'unavailable') {
      await db.conversationMessage.update({ where: { id: item.id }, data: { pending: 1, pendingClaimedAt: null } });
      break;
    }
    await storeCoachReply(db, conversation.id, result.reply);
    // If screening failed again for this message, hand it to the screening retry.
    await db.conversationMessage.update({ where: { id: item.id }, data: { pending: 0, pendingClaimedAt: null, ...(result.notes === 'failed' ? { screenPending: 1 } : {}) } });
    processed += 1;
  }

  const remaining = await db.conversationMessage.count({
    where: { role: 'parent', archivedAt: null, pending: { gt: 0 }, ...(options.conversationId ? { conversationId: options.conversationId } : {}) },
  });
  return { processed, remaining };
}

/** A message is not screened again after this long: what it said is old news by then. */
const SCREEN_RETRY_WINDOW_MS = 24 * 3_600_000;

export type ScreenRetryCounts = { retried: number; stillFailing: number; expired: number };

/**
 * Screens again the messages whose first screening failed, so a short outage does not leave facts unsaved or
 * a danger signal unnoticed. The coach's reply already went out; this only records facts, or, if the screen
 * now finds danger, adds a safety message to the conversation.
 */
export async function processScreenRetries(deps: TurnDeps, options: { limit?: number } = {}): Promise<ScreenRetryCounts> {
  const { db } = deps;
  const now = Date.now();
  const stale = new Date(now - CLAIM_TIMEOUT_MS);
  const oldest = new Date(now - SCREEN_RETRY_WINDOW_MS);
  // Give up on messages that have waited too long.
  const expired = await db.conversationMessage.updateMany({ where: { screenPending: { gt: 0 }, createdAt: { lt: oldest } }, data: { screenPending: 0 } });

  const waiting = await db.conversationMessage.findMany({
    where: { role: 'parent', screenPending: { gt: 0 }, createdAt: { gte: oldest }, OR: [{ screenPending: 1 }, { screenPending: 2, pendingClaimedAt: { lt: stale } }] },
    orderBy: { createdAt: 'asc' },
    take: options.limit ?? 10,
    select: { id: true, content: true, createdAt: true, conversation: { select: { id: true, userId: true, childId: true, summary: true, summarizedMessages: true, child: { select: { name: true } } } } },
  });

  let retried = 0;
  let stillFailing = 0;
  for (const item of waiting) {
    const claimed = await db.conversationMessage.updateMany({
      where: { id: item.id, OR: [{ screenPending: 1 }, { screenPending: 2, pendingClaimedAt: { lt: stale } }] },
      data: { screenPending: 2, pendingClaimedAt: new Date() },
    });
    if (claimed.count !== 1) continue;
    const { conversation } = item;
    let result;
    try {
      result = await runScreenOnly(deps, {
        userId: conversation.userId, childId: conversation.childId, childName: conversation.child.name,
        message: item.content, language: detectLanguage(item.content, asLanguage(undefined)), sentAt: item.createdAt,
        conversation: { id: conversation.id, summary: conversation.summary, summarizedMessages: conversation.summarizedMessages },
      });
    } catch {
      result = { kind: 'failed' as const };
    }
    if (result.kind === 'failed') {
      // The model is still down: put it back and stop, the next run tries again.
      await db.conversationMessage.update({ where: { id: item.id }, data: { screenPending: 1, pendingClaimedAt: null } });
      stillFailing += 1;
      break;
    }
    if (result.kind === 'urgent') await storeCoachReply(db, conversation.id, result.reply);
    await db.conversationMessage.update({ where: { id: item.id }, data: { screenPending: 0, pendingClaimedAt: null } });
    retried += 1;
  }
  return { retried, stillFailing, expired: expired.count };
}
