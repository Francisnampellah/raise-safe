import { describe, expect, it, vi } from 'vitest';
import { cancelAction, confirmAction, requestAction } from './actions';
import { mapOutcome, recordOutcome } from './writes';
import { ACTION_TOOL_DECLARATIONS, buildToolbox } from './tools';
import { confirmationGuidance } from '../conversation/responder';

/** A tiny in-memory stand-in for the parts of the database the confirmation flow touches. */
function fakeDb() {
  const actions: { id: string; userId: string; kind: string; payload: string; summary: string; createdAt: Date; expiresAt: Date; resolvedAt: Date | null }[] = [];
  const calls = { childDeleted: [] as string[], memoryDeleted: [] as string[], notesCleared: [] as string[], supportSent: 0 };
  const matches = (row: (typeof actions)[number], where: Record<string, unknown>) =>
    (!('userId' in where) || row.userId === where.userId)
    && (!('id' in where) || row.id === where.id)
    && (!('resolvedAt' in where) || (where.resolvedAt === null ? row.resolvedAt === null : true))
    && (!('expiresAt' in where) || row.expiresAt.getTime() > (where.expiresAt as { gt: Date }).gt.getTime());
  const db = {
    pendingAction: {
      create: async ({ data }: { data: (typeof actions)[number] }) => { actions.push({ ...data, resolvedAt: null }); return data; },
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: { resolvedAt: Date } }) => {
        const rows = actions.filter((row) => matches(row, where));
        rows.forEach((row) => { row.resolvedAt = data.resolvedAt; });
        return { count: rows.length };
      },
      findFirst: async ({ where }: { where: Record<string, unknown> }) => actions.filter((row) => matches(row, where)).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null,
    },
    child: {
      deleteMany: async ({ where }: { where: { id: string } }) => { calls.childDeleted.push(where.id); return { count: 1 }; },
      findFirst: async () => ({ id: 'c1' }),
      count: async () => 1,
    },
    childMemory: {
      deleteMany: async ({ where }: { where: { id: string } }) => { calls.memoryDeleted.push(where.id); return { count: 1 }; },
      findFirst: async ({ where }: { where: { id: string } }) => ({ id: where.id, note: 'Loves drawing' }),
    },
    conversation: { updateMany: async ({ where }: { where: { childId: string } }) => { calls.notesCleared.push(where.childId); return { count: 1 }; } },
  };
  return { db, actions, calls };
}

const deps = (db: unknown) => ({ db: db as never, d1: {} as never, userId: 'u1' });
const minutes = (n: number) => new Date(Date.now() + n * 60_000);

describe('mapping plain-language outcomes', () => {
  it.each([
    ['we did it and he loved it', 'helpful'],
    ['it really helped her settle', 'helpful'],
    ['we skipped it, no time', 'skipped'],
    ['we did not try it', 'skipped'],
    ['it did not suit her', 'not_a_fit'],
    ["didn't work for us", 'not_a_fit'],
    ['we did it', 'completed'],
    ['we finished it yesterday', 'completed'],
    ['ilisaidia sana', 'helpful'],
    ['hatukufanya', 'skipped'],
    ['haikufaa', 'not_a_fit'],
    ['tulifanya', 'completed'],
    ['not_a_fit', 'not_a_fit'],
    ['Helpful', 'helpful'],
  ])('maps %j to %s', (said, expected) => {
    expect(mapOutcome(said)).toBe(expected);
  });

  it('returns null when it is not clear, so the coach asks instead of guessing', () => {
    expect(mapOutcome('hmm maybe')).toBeNull();
    expect(mapOutcome('')).toBeNull();
  });
});

describe('confirming destructive actions', () => {
  it('cannot be confirmed in the same turn it was requested', async () => {
    const { db, calls } = fakeDb();
    const sentAt = new Date(Date.now() - 1000);
    await requestAction(deps(db), { kind: 'delete_child', payload: { childId: 'c1' }, summary: 'delete Amani' });
    expect(await confirmAction(deps(db), sentAt)).toEqual({ status: 'too_soon' });
    expect(calls.childDeleted).toEqual([]);
  });

  it('runs when the parent confirms in a later message, once only', async () => {
    const { db, calls } = fakeDb();
    await requestAction(deps(db), { kind: 'delete_child', payload: { childId: 'c1' }, summary: 'delete Amani' }, new Date(Date.now() - 60_000));
    const first = await confirmAction(deps(db), new Date());
    expect(first).toMatchObject({ status: 'done', kind: 'delete_child', deletedChildId: 'c1' });
    expect(await confirmAction(deps(db), new Date())).toEqual({ status: 'nothing_to_confirm' });
    expect(calls.childDeleted).toEqual(['c1']);
  });

  it('lapses after the confirmation window', async () => {
    const { db, calls } = fakeDb();
    await requestAction(deps(db), { kind: 'delete_memory', payload: { memoryId: 'm1' }, summary: 'x' }, new Date(Date.now() - 11 * 60_000));
    expect(await confirmAction(deps(db), new Date())).toEqual({ status: 'nothing_to_confirm' });
    expect(calls.memoryDeleted).toEqual([]);
  });

  it('keeps only the latest request, and cancelling drops it', async () => {
    const { db, calls } = fakeDb();
    const earlier = new Date(Date.now() - 120_000);
    await requestAction(deps(db), { kind: 'delete_child', payload: { childId: 'c1' }, summary: 'a' }, earlier);
    await requestAction(deps(db), { kind: 'clear_coach_notes', payload: { childId: 'c2' }, summary: 'b' }, new Date(Date.now() - 60_000));
    expect(await cancelAction(deps(db))).toBe(true);
    expect(await confirmAction(deps(db), new Date())).toEqual({ status: 'nothing_to_confirm' });
    expect(calls.childDeleted).toEqual([]);
    expect(calls.notesCleared).toEqual([]);
  });

  it('tells the model when a confirmation is waiting, and only then', () => {
    expect(confirmationGuidance(null)).toBe('');
    expect(confirmationGuidance({ id: 'a', summary: 'delete Amani' })).toContain('confirm_action');
  });
});

describe('the coach toolbox', () => {
  const family = [
    { id: 'c1', name: 'Amani', age: 6, gender: 'boy', interests: null, challenges: null, goals: null },
    { id: 'c2', name: 'Zuri', age: 5, gender: 'girl', interests: null, challenges: null, goals: null },
  ];
  const make = (db: unknown, over: Record<string, unknown> = {}) => buildToolbox({
    deps: deps(db), currentChildId: 'c1', family: family.map((child) => ({ ...child })), context: { name: 'Amani', age: 6 } as never,
    language: 'en', channel: 'app', turnStartedAt: new Date(), progress: { getProgress: vi.fn() } as never, supportEnv: {}, ...over,
  });

  it('never offers account deletion', () => {
    const names = [...ACTION_TOOL_DECLARATIONS.map((tool) => tool.name)];
    expect(names.some((name) => /account|delete_user|delete_all/.test(name))).toBe(false);
    expect(names).toEqual(expect.arrayContaining(['delete_child', 'delete_memory', 'clear_coach_notes', 'confirm_action', 'cancel_action']));
  });

  it('only asks for confirmation when told to delete a child; nothing is deleted yet', async () => {
    const { db, calls, actions } = fakeDb();
    const toolbox = make(db);
    const result = await toolbox.run({ name: 'delete_child', args: { child: 'Zuri' } });
    expect(result.response.status).toBe('needs_confirmation');
    expect(calls.childDeleted).toEqual([]);
    expect(actions).toHaveLength(1);
    // The model cannot confirm in the same turn.
    const confirm = await toolbox.run({ name: 'confirm_action', args: {} });
    expect(confirm.response.status).toBe('not_confirmed');
    expect(calls.childDeleted).toEqual([]);
  });

  it('deletes after a later confirmation and notes when the current child went', async () => {
    const { db, calls } = fakeDb();
    await requestAction(deps(db), { kind: 'delete_child', payload: { childId: 'c1' }, summary: 'delete Amani' }, new Date(Date.now() - 60_000));
    const toolbox = make(db);
    const done = await toolbox.run({ name: 'confirm_action', args: {} });
    expect(done.response.status).toBe('done');
    expect(calls.childDeleted).toEqual(['c1']);
    expect(toolbox.state.currentChildDeleted).toBe(true);
  });

  it('asks which child when a name does not match exactly one', async () => {
    const { db } = fakeDb();
    const result = await make(db).run({ name: 'delete_child', args: { child: 'Nobody' } });
    expect(String(result.response.error)).toContain('Amani, Zuri');
  });

  it('rejects an invalid age and an unclear rating without writing', async () => {
    const { db } = fakeDb();
    const toolbox = make(db);
    expect((await toolbox.run({ name: 'update_child', args: { field: 'age', value: '200' } })).response.error).toBeTruthy();
    expect((await toolbox.run({ name: 'rate_plan', args: { outcome: 'hmm maybe' } })).response.status).toBe('unclear');
  });

  it('refuses a support message that is too short', async () => {
    const { db } = fakeDb();
    expect((await make(db).run({ name: 'contact_support', args: { message: 'help' } })).response.error).toBeTruthy();
  });

  it('only switches the child on a channel that can show it', async () => {
    const { db } = fakeDb();
    const app = await make(db).run({ name: 'switch_child', args: { child: 'Zuri' } });
    expect(app.attachments).toEqual([{ type: 'switch_child', childId: 'c2', name: 'Zuri' }]);
    const other = await make(db, { channel: 'sms' }).run({ name: 'switch_child', args: { child: 'Zuri' } });
    expect(other.attachments).toBeUndefined();
    expect(other.response.status).toBe('not_needed');
  });

  it('rejects an unknown rhythm and falls back to the core tools for plans', async () => {
    const { db } = fakeDb();
    const toolbox = make(db);
    expect((await toolbox.run({ name: 'set_nudge_rhythm', args: { rhythm: 'constant' } })).response.error).toBeTruthy();
    const plan = await toolbox.run({ name: 'create_plan', args: { daily_focus: 'Calm', activity: 'Draw', conversation_starter: 'Hi', reflection: 'How?' } });
    expect(plan.attachments?.[0]).toMatchObject({ type: 'plan' });
  });
});

describe('one answer about a plan is recorded once', () => {
  function feedbackDb() {
    const rows: { id: string; status: string; note: string | null; planId: string | null; createdAt: Date }[] = [];
    const db = {
      child: { findFirst: async () => ({ id: 'c1' }) },
      plan: { findFirst: async () => ({ id: 'p1' }) },
      activityFeedback: {
        findFirst: async () => rows[rows.length - 1] ?? null,
        update: async ({ where, data }: { where: { id: string }; data: { status: string; note: string | null } }) => { Object.assign(rows.find((row) => row.id === where.id)!, data); },
        create: async ({ data }: { data: (typeof rows)[number] }) => { rows.push({ ...data, note: data.note ?? null }); return data; },
      },
    };
    return { db, rows };
  }
  const input = { childId: 'c1', planId: 'p1' };

  it('lets the coach rating replace what the screener recorded first', async () => {
    const { db, rows } = feedbackDb();
    await recordOutcome(deps(db), { ...input, outcome: 'completed', source: 'screen' });
    const result = await recordOutcome(deps(db), { ...input, outcome: 'helpful', note: 'she slept fast' });
    expect(result).toMatchObject({ status: 'saved', outcome: 'helpful' });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: 'helpful', note: 'she slept fast' });
  });
  it('lets the screener only fill a gap', async () => {
    const { db, rows } = feedbackDb();
    await recordOutcome(deps(db), { ...input, outcome: 'helpful' });
    expect(await recordOutcome(deps(db), { ...input, outcome: 'completed', source: 'screen' })).toEqual({ status: 'duplicate' });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.status).toBe('helpful');
  });
});
