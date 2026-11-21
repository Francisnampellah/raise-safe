import { findChildByName, type ProfileUpdate } from '../conversation/screen';
import { coreToolbox, field, firstName, type ChatAttachment, type CoachingContext, type CoachTools, type ToolCall, type ToolDeclaration, type ToolRunResult, type Toolbox } from '../conversation/responder';
import { listPlans } from '../guidance/repository';
import { createSupportRequest, type SupportEnv } from '../support/service';
import { getWeeklyReminder } from '../reminders/reminder.service';
import type { Language } from '../../lib/language';
import { cancelAction, confirmAction, requestAction } from './actions';
import { addChild, editChildProfile, listMemories, NUDGE_RHYTHMS, readCoachNotes, recordMilestone, recordOutcome, renameChild, saveCheckIn, saveMemory, setLanguage, setNudgeRhythm, setWeeklyReminder, MEMORY_CATEGORIES, type WriteDeps } from './writes';

/**
 * What the coach can DO for a parent when asked, on top of talking. Every tool is a thin wrapper over the shared
 * write path in writes.ts; none talks to the database directly. Destructive tools only ask for confirmation
 * (see actions.ts). Account deletion is intentionally absent: it stays in the app.
 */
type Member = { id: string; name: string; age: number | null; gender: string | null; interests: string | null; challenges: string | null; goals: string | null };

export type ToolSetup = {
  deps: WriteDeps;
  currentChildId: string;
  /** All of the parent's children. The tools update this list as children are added, renamed or removed. */
  family: Member[];
  context: CoachingContext;
  language: Language;
  /** Where the parent is talking from, for example "app". Only some channels can show a child switch. */
  channel: string;
  /** When the parent's current message was sent. Confirmations must come from a later message than the request. */
  turnStartedAt: Date;
  progress: CoachTools;
  supportEnv: SupportEnv;
};

export type CoachToolbox = Toolbox & { state: { currentChildDeleted: boolean } };

const str = (description: string) => ({ type: 'STRING', description });
const int = (description: string) => ({ type: 'INTEGER', description });
const bool = (description: string) => ({ type: 'BOOLEAN', description });
const oneOf = (values: readonly string[], description: string) => ({ type: 'STRING', enum: [...values], description });
const object = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'OBJECT', properties, ...(required.length ? { required } : {}) });
const childArg = str("First name of the child this is about. Leave out for the child the chat is about.");

const text = (language: Language, en: string, sw: string) => (language === 'sw' ? sw : en);

export const ACTION_TOOL_DECLARATIONS: ToolDeclaration[] = [
  { name: 'list_plans', description: 'List the most recent plans made for a child, newest first, with their ids and activities.', parameters: object({ child: childArg }) },
  { name: 'rate_plan', description: "Record how a plan went, in the parent's own words (for example 'we did it and he loved it', 'we skipped it', 'it did not suit her'). Use when the parent tells you how an activity went.", parameters: object({ outcome: str("How it went, in the parent's own words, or one of completed, skipped, helpful, not_a_fit."), note: str('Anything extra worth keeping, in a short phrase.'), plan_id: str('Id from list_plans. Leave out for the latest plan.'), child: childArg }, ['outcome']) },
  { name: 'list_children', description: "List the parent's children.", parameters: object({}) },
  { name: 'add_child', description: 'Add a child profile when the parent asks you to.', parameters: object({ name: str('First name.'), age: int('Age in years, 0 to 25.'), gender: oneOf(['girl', 'boy', 'non_binary'], 'Only if the parent said it.'), interests: str('Interests.'), challenges: str('Current challenges.'), goals: str('Goals.') }, ['name']) },
  { name: 'update_child', description: "Change ONE thing in a child's profile that the parent asked to change.", parameters: object({ child: childArg, field: oneOf(['name', 'age', 'gender', 'interests', 'challenges', 'goals'], 'Which part of the profile.'), value: str('The new value. For age, a number.'), mode: oneOf(['add', 'replace'], 'For interests, challenges and goals: add to what is there, or replace it. Default add.') }, ['field', 'value']) },
  { name: 'delete_child', description: "Start deleting a child's profile and everything saved about them. This does NOT delete yet: it asks the parent to confirm in their next message.", parameters: object({ child: str('First name of the child to delete.') }, ['child']) },
  { name: 'save_memory', description: 'Save a lasting fact about a child that the parent asked you to remember.', parameters: object({ child: childArg, category: oneOf(MEMORY_CATEGORIES, 'preference, strength, routine, or a strategy that works.'), note: str('The fact, in one short plain sentence.') }, ['category', 'note']) },
  { name: 'list_memories', description: 'List the saved facts about a child, with their ids.', parameters: object({ child: childArg }) },
  { name: 'delete_memory', description: 'Start removing one saved fact. This does NOT delete yet: it asks the parent to confirm in their next message. Get the id from list_memories.', parameters: object({ memory_id: str('Id from list_memories.') }, ['memory_id']) },
  { name: 'read_coach_notes', description: 'Read the private notes you keep about earlier chats, to tell the parent what you remember.', parameters: object({ child: childArg }) },
  { name: 'clear_coach_notes', description: 'Start clearing your private notes about earlier chats. This does NOT clear yet: it asks the parent to confirm in their next message.', parameters: object({ child: childArg }) },
  { name: 'confirm_action', description: 'Carry out the delete or clear the parent was asked to confirm, ONLY after their latest message clearly says yes.', parameters: object({}) },
  { name: 'cancel_action', description: 'Drop the delete or clear that was waiting for confirmation, when the parent says no or changes their mind.', parameters: object({}) },
  { name: 'record_milestone', description: "Record what the parent says about one developmental milestone for the child, using a key from the MILESTONES list in the prompt. Use only when the parent tells you the child does it, does not do it yet, or has stopped doing it. Never guess.", parameters: object({ milestone_key: str('Key from the MILESTONES list.'), status: str('achieved, not_yet or lost.'), note: str('Anything extra the parent said, in a short phrase.'), child: childArg }, ['milestone_key', 'status']) },
  { name: 'save_check_in', description: 'Save a weekly reflection the parent has just shared. Use at least one of wins, challenge, next_step.', parameters: object({ child: childArg, wins: str('What went well.'), challenge: str('What was hard.'), next_step: str('What to try next.') }) },
  { name: 'set_weekly_reminder', description: 'Turn the weekly check-in reminder email on or off, or change its day and hour.', parameters: object({ enabled: bool('On or off.'), weekday: int('0 is Sunday, 6 is Saturday.'), hour: int('Hour of the day, 0 to 23, in the parent time zone.'), timezone: str('IANA time zone such as Africa/Dar_es_Salaam. Leave out to keep the current one.') }, ['enabled']) },
  { name: 'set_language', description: "Change the language the app uses for the parent.", parameters: object({ language: oneOf(['en', 'sw'], 'en for English, sw for Swahili.') }, ['language']) },
  { name: 'switch_child', description: 'Show another child in the app when the parent asks to look at or switch to them.', parameters: object({ child: str('First name.') }, ['child']) },
  { name: 'set_nudge_rhythm', description: 'Change how often you may start a conversation with the parent: normal, light (less often) or off.', parameters: object({ rhythm: oneOf(NUDGE_RHYTHMS, 'normal, light or off.') }, ['rhythm']) },
  { name: 'contact_support', description: 'Send a message to the Raise Safe team when the parent asks for a person to help, or reports a problem with the app.', parameters: object({ message: str('What the parent needs, in their own words, at least 10 characters.') }, ['message']) },
];

export function buildToolbox(setup: ToolSetup): CoachToolbox {
  const core = coreToolbox(setup.context, setup.progress);
  const state = { currentChildDeleted: false };
  const { deps, language } = setup;

  const who = (spoken: unknown): { member: Member } | { error: string } => {
    const name = field(spoken, 80);
    const member = name ? findChildByName(setup.family, name) : setup.family.find((item) => item.id === setup.currentChildId);
    if (member) return { member };
    return { error: name ? `No single child is called "${name}". The children are: ${setup.family.map((item) => firstName(item.name)).join(', ') || 'none'}.` : 'No child profile.' };
  };
  const chip = (kind: Extract<ChatAttachment, { type: 'saved' }>['kind'], label: string): ChatAttachment => ({ type: 'saved', kind, text: label });

  async function run(call: ToolCall): Promise<ToolRunResult> {
    const args = call.args;
    switch (call.name) {
      case 'list_plans': {
        const target = who(args.child); if ('error' in target) return { response: target };
        const plans = await listPlans(deps.db, deps.userId, target.member.id, 5);
        return { response: { plans: plans.map((entry) => ({ id: entry.id, date: entry.dateKey, activity: entry.plan.activity })) } };
      }
      case 'rate_plan': {
        const target = who(args.child); if ('error' in target) return { response: target };
        const result = await recordOutcome(deps, { childId: target.member.id, outcome: field(args.outcome, 200), note: field(args.note, 500) || undefined, planId: field(args.plan_id, 60) || null });
        if (result.status === 'unclear') return { response: { status: 'unclear', hint: 'Ask the parent whether they did it, and whether it helped.' } };
        if (result.status !== 'saved') return { response: { error: 'Could not save that.' } };
        return { response: { status: 'saved', outcome: result.outcome }, attachments: [chip('feedback', text(language, result.outcome.replace('_', ' '), { completed: 'imekamilika', skipped: 'imeachwa', helpful: 'ilisaidia', not_a_fit: 'haikufaa' }[result.outcome])) ] };
      }
      case 'list_children':
        return { response: { children: setup.family.map((item) => ({ name: item.name, age: item.age })) } };
      case 'add_child': {
        const result = await addChild(deps, { name: field(args.name, 80), age: typeof args.age === 'number' ? args.age : undefined, gender: field(args.gender, 20) || undefined, interests: field(args.interests, 500), challenges: field(args.challenges, 500), goals: field(args.goals, 500) });
        if (result.status === 'limit') return { response: { error: 'The family already has the most children that can be saved.' } };
        if (result.status === 'invalid') return { response: { error: result.reason } };
        setup.family.push({ id: result.child.id, name: result.child.name, age: typeof args.age === 'number' ? args.age : null, gender: field(args.gender, 20) || null, interests: field(args.interests, 500) || null, challenges: field(args.challenges, 500) || null, goals: field(args.goals, 500) || null });
        return { response: { status: 'added', name: result.child.name }, attachments: [chip('child', text(language, `Added ${result.child.name}`, `Amemwongeza ${result.child.name}`))] };
      }
      case 'update_child': {
        const target = who(args.child); if ('error' in target) return { response: target };
        const fieldName = field(args.field, 20); const value = field(args.value, 500);
        if (!value) return { response: { error: 'value is empty' } };
        if (fieldName === 'name') {
          const before = firstName(target.member.name);
          return (await renameChild(deps, target.member, value))
            ? { response: { status: 'saved' }, attachments: [chip('profile', text(language, `${before} is now called ${firstName(value)}`, `${before} sasa anaitwa ${firstName(value)}`))] }
            : { response: { status: 'no_change' } };
        }
        let update: ProfileUpdate;
        if (fieldName === 'age') {
          const age = Number.parseInt(value, 10);
          if (!Number.isInteger(age) || age < 0 || age > 25) return { response: { error: 'age must be a whole number from 0 to 25' } };
          update = { child: target.member.name, field: 'age', value: age };
        } else if (fieldName === 'gender') {
          if (!['girl', 'boy', 'non_binary'].includes(value)) return { response: { error: 'gender must be girl, boy or non_binary' } };
          update = { child: target.member.name, field: 'gender', value: value as 'girl' | 'boy' | 'non_binary' };
        } else if (['interests', 'challenges', 'goals'].includes(fieldName)) {
          update = { child: target.member.name, field: fieldName as 'interests' | 'challenges' | 'goals', value, mode: field(args.mode, 10) === 'replace' ? 'replace' : 'add' };
        } else return { response: { error: 'field must be name, age, gender, interests, challenges or goals' } };
        const applied = await editChildProfile(deps, target.member, update, language);
        if (!applied) return { response: { status: 'no_change' } };
        return { response: { status: 'saved' }, attachments: [chip('profile', `${firstName(target.member.name)} ${applied.text}`)] };
      }
      case 'delete_child': {
        const target = who(args.child); if ('error' in target) return { response: target };
        await requestAction(deps, { kind: 'delete_child', payload: { childId: target.member.id }, summary: `delete ${firstName(target.member.name)}'s profile and everything saved about them` });
        return { response: { status: 'needs_confirmation', instruction: `Nothing has been deleted. Ask the parent, in your own words and briefly, to confirm that they want to delete ${firstName(target.member.name)}'s profile and everything saved about them, and say it cannot be undone. Do not call confirm_action in this turn.` } };
      }
      case 'save_memory': {
        const target = who(args.child); if ('error' in target) return { response: target };
        const result = await saveMemory(deps, { childId: target.member.id, category: field(args.category, 20), note: field(args.note, 500) });
        if (result.status === 'duplicate') return { response: { status: 'already_saved' } };
        if (result.status !== 'saved') return { response: { error: result.status === 'invalid' ? result.reason : 'Could not save that.' } };
        return { response: { status: 'saved' }, attachments: [chip('memory', target.member.id === setup.currentChildId ? field(args.note, 500) : `${firstName(target.member.name)}: ${field(args.note, 500)}`)] };
      }
      case 'list_memories': {
        const target = who(args.child); if ('error' in target) return { response: target };
        return { response: { memories: (await listMemories(deps, target.member.id)) ?? [] } };
      }
      case 'delete_memory': {
        const memoryId = field(args.memory_id, 60);
        const memory = memoryId ? await deps.db.childMemory.findFirst({ where: { id: memoryId, userId: deps.userId }, select: { id: true, note: true } }) : null;
        if (!memory) return { response: { error: 'No saved fact with that id. Use list_memories first.' } };
        await requestAction(deps, { kind: 'delete_memory', payload: { memoryId: memory.id }, summary: `remove the saved fact "${memory.note.slice(0, 120)}"` });
        return { response: { status: 'needs_confirmation', instruction: 'Nothing has been removed. Ask the parent briefly to confirm they want this fact removed. Do not call confirm_action in this turn.' } };
      }
      case 'read_coach_notes': {
        const target = who(args.child); if ('error' in target) return { response: target };
        const notes = await readCoachNotes(deps, target.member.id);
        return { response: { notes: notes ?? 'Nothing is saved yet.' } };
      }
      case 'clear_coach_notes': {
        const target = who(args.child); if ('error' in target) return { response: target };
        await requestAction(deps, { kind: 'clear_coach_notes', payload: { childId: target.member.id }, summary: `clear what you remember from earlier chats about ${firstName(target.member.name)}` });
        return { response: { status: 'needs_confirmation', instruction: 'Nothing has been cleared. Ask the parent briefly to confirm. Do not call confirm_action in this turn.' } };
      }
      case 'confirm_action': {
        const result = await confirmAction(deps, setup.turnStartedAt);
        if (result.status === 'done') {
          if (result.deletedChildId) {
            const index = setup.family.findIndex((item) => item.id === result.deletedChildId);
            if (index >= 0) setup.family.splice(index, 1);
            if (result.deletedChildId === setup.currentChildId) state.currentChildDeleted = true;
          }
          return { response: { status: 'done', what: result.summary }, attachments: [chip('setting', text(language, 'Done', 'Imefanyika'))] };
        }
        if (result.status === 'too_soon') return { response: { status: 'not_confirmed', hint: 'The parent has not answered yet. Ask them to confirm.' } };
        return { response: { status: result.status } };
      }
      case 'cancel_action':
        return { response: { status: (await cancelAction(deps)) ? 'cancelled' : 'nothing_to_cancel' } };
      case 'record_milestone': {
        const target = who(args.child); if ('error' in target) return { response: target };
        const result = await recordMilestone(deps, { childId: target.member.id, key: field(args.milestone_key, 60), status: field(args.status, 20), note: field(args.note, 300) || undefined });
        if (result.status === 'invalid') return { response: { error: 'Use a key from the MILESTONES list and a status of achieved, not_yet or lost.' } };
        if (result.status !== 'saved') return { response: { error: 'Could not save that.' } };
        return { response: { status: 'saved' }, attachments: [chip('milestone', text(language, 'Milestone noted', 'Hatua ya ukuaji imeandikwa'))] };
      }
      case 'save_check_in': {
        const target = who(args.child); if ('error' in target) return { response: target };
        const result = await saveCheckIn(deps, target.member.id, { wins: field(args.wins, 500), challenge: field(args.challenge, 500), nextStep: field(args.next_step, 500) });
        if (result.status !== 'saved') return { response: { error: 'Include at least one of wins, challenge or next_step.' } };
        return { response: { status: 'saved' }, attachments: [chip('checkin', text(language, 'Weekly check-in saved', 'Tathmini ya wiki imehifadhiwa'))] };
      }
      case 'set_weekly_reminder': {
        const current = await getWeeklyReminder(deps.d1, deps.userId);
        const result = await setWeeklyReminder(deps, {
          enabled: args.enabled === true,
          weekday: typeof args.weekday === 'number' ? args.weekday : current.weekday,
          hour: typeof args.hour === 'number' ? args.hour : current.hour,
          timezone: field(args.timezone, 60) || current.timezone,
        });
        if (result.status !== 'saved') return { response: { error: result.reason } };
        return { response: { status: 'saved' }, attachments: [chip('setting', args.enabled === true ? text(language, 'Weekly reminder on', 'Kikumbusho cha wiki kimewashwa') : text(language, 'Weekly reminder off', 'Kikumbusho cha wiki kimezimwa'))] };
      }
      case 'set_language': {
        const next = field(args.language, 5);
        if (next !== 'en' && next !== 'sw') return { response: { error: 'language must be en or sw' } };
        await setLanguage(deps, next);
        return { response: { status: 'saved' }, attachments: [chip('setting', next === 'sw' ? 'Kiswahili' : 'English')] };
      }
      case 'switch_child': {
        const target = who(args.child); if ('error' in target) return { response: target };
        if (setup.channel !== 'app') return { response: { status: 'not_needed', hint: `This channel has no child switcher. Just talk about ${firstName(target.member.name)}.` } };
        return { response: { status: 'switched', name: firstName(target.member.name) }, attachments: [{ type: 'switch_child', childId: target.member.id, name: target.member.name }] };
      }
      case 'set_nudge_rhythm': {
        const rhythm = field(args.rhythm, 10);
        if (!(NUDGE_RHYTHMS as readonly string[]).includes(rhythm)) return { response: { error: 'rhythm must be normal, light or off' } };
        await setNudgeRhythm(deps, rhythm as (typeof NUDGE_RHYTHMS)[number]);
        return { response: { status: 'saved' }, attachments: [chip('setting', { normal: text(language, 'Coach messages: normal', 'Ujumbe wa kocha: kawaida'), light: text(language, 'Coach messages: less often', 'Ujumbe wa kocha: mara chache'), off: text(language, 'Coach messages: off', 'Ujumbe wa kocha: umezimwa') }[rhythm as 'normal' | 'light' | 'off'])] };
      }
      case 'contact_support': {
        const message = field(args.message, 1000);
        if (message.length < 10) return { response: { error: 'Ask the parent for a little more detail first.' } };
        const result = await createSupportRequest(deps.db, deps.d1, setup.supportEnv, deps.userId, message);
        if (!result) return { response: { error: 'Could not send that.' } };
        return { response: { status: result.delivered ? 'sent' : 'saved_and_will_be_delivered' }, attachments: [chip('support', text(language, 'Sent to the Raise Safe team', 'Imetumwa kwa timu ya Raise Safe'))] };
      }
      default:
        return core.run(call);
    }
  }

  return { declarations: [...core.declarations, ...ACTION_TOOL_DECLARATIONS], run, state };
}
