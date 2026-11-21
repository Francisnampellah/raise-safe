import { beforeEach, describe, expect, it, vi } from 'vitest';
import { processScreenRetries } from './pending';

const turn = vi.hoisted(() => ({ runScreenOnly: vi.fn(), runTurn: vi.fn(), storeCoachReply: vi.fn() }));
vi.mock('./turn', () => ({ runScreenOnly: turn.runScreenOnly, runTurn: turn.runTurn, storeCoachReply: turn.storeCoachReply }));

type Row = { id: string; content: string; createdAt: Date; screenPending: number };
const conversation = { id: 'c1', userId: 'u1', childId: 'k1', summary: null, summarizedMessages: 0, child: { name: 'Amani' } };

function fakeDb(rows: Row[]) {
  return {
    conversationMessage: {
      updateMany: async ({ where, data }: { where: { id?: string; screenPending?: unknown }; data: { screenPending: number } }) => {
        if (where.id) {
          const row = rows.find((item) => item.id === where.id);
          if (!row || row.screenPending === 2) return { count: 0 };
          row.screenPending = data.screenPending;
          return { count: 1 };
        }
        // The "give up on old messages" sweep.
        const old = rows.filter((row) => row.screenPending > 0 && Date.now() - row.createdAt.getTime() > 24 * 3_600_000);
        old.forEach((row) => { row.screenPending = 0; });
        return { count: old.length };
      },
      findMany: async () => rows.filter((row) => row.screenPending === 1 && Date.now() - row.createdAt.getTime() <= 24 * 3_600_000).map((row) => ({ ...row, conversation })),
      update: async ({ where, data }: { where: { id: string }; data: { screenPending: number } }) => { rows.find((row) => row.id === where.id)!.screenPending = data.screenPending; },
    },
  };
}
const deps = (db: unknown) => ({ db: db as never, d1: {} as never, router: {} as never, defer: () => undefined });
const row = (id: string, hoursAgo: number): Row => ({ id, content: `message ${id}`, createdAt: new Date(Date.now() - hoursAgo * 3_600_000), screenPending: 1 });

describe('screening retry', () => {
  beforeEach(() => { turn.runScreenOnly.mockReset(); turn.storeCoachReply.mockReset(); });

  it('screens again, records facts and clears the flag', async () => {
    const rows = [row('a', 1)];
    turn.runScreenOnly.mockResolvedValue({ kind: 'saved' });
    expect(await processScreenRetries(deps(fakeDb(rows)))).toEqual({ retried: 1, stillFailing: 0, expired: 0 });
    expect(rows[0].screenPending).toBe(0);
    expect(turn.storeCoachReply).not.toHaveBeenCalled();
  });

  it('adds a safety message when the late screen finds danger', async () => {
    const rows = [row('a', 2)];
    turn.runScreenOnly.mockResolvedValue({ kind: 'urgent', reply: { content: 'safety', source: 's', why: 'w', attachments: [] } });
    await processScreenRetries(deps(fakeDb(rows)));
    expect(turn.storeCoachReply).toHaveBeenCalledTimes(1);
    expect(rows[0].screenPending).toBe(0);
  });

  it('puts the message back and stops while the model is still down', async () => {
    const rows = [row('a', 1), row('b', 1)];
    turn.runScreenOnly.mockResolvedValue({ kind: 'failed' });
    const result = await processScreenRetries(deps(fakeDb(rows)));
    expect(turn.runScreenOnly).toHaveBeenCalledTimes(1);
    expect(result.stillFailing).toBe(1);
    expect(rows.map((item) => item.screenPending)).toEqual([1, 1]);
  });

  it('treats an error like an outage and gives up on messages older than a day', async () => {
    const rows = [row('old', 30), row('new', 1)];
    turn.runScreenOnly.mockRejectedValue(new Error('boom'));
    const result = await processScreenRetries(deps(fakeDb(rows)));
    expect(result.expired).toBe(1);
    expect(rows[0].screenPending).toBe(0);
    expect(rows[1].screenPending).toBe(1);
  });
});
