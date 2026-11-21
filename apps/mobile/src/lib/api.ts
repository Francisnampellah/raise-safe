// A local URL can still be supplied through EXPO_PUBLIC_API_URL for development.
// The deployed Worker is the default so Expo Go and physical devices work without
// requiring a LAN-accessible development server.
const deployedApiUrl = 'https://raise-safe-api.prome.workers.dev';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? deployedApiUrl;

/**
 * The API normally answers with `{ error: "message" }`, but request validation answers with
 * `{ error: { name, message } }` where `message` is a JSON list of issues. Turn either shape
 * into text a parent can read instead of "[object Object]".
 */
function apiError(error: unknown, fallback: string): string {
  if (typeof error === 'string' && error.trim()) return error;
  if (error && typeof error === 'object') {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string') {
      try {
        const issues: unknown = JSON.parse(message);
        if (Array.isArray(issues)) {
          const paths = issues.flatMap((issue) => (Array.isArray(issue?.path) ? issue.path.map(String) : []));
          if (paths.includes('email')) return 'Enter a valid email address.';
          if (paths.includes('code')) return 'Enter the six-digit code from your email.';
          return 'Check what you entered and try again.';
        }
      } catch {
        if (message.trim()) return message;
      }
    }
  }
  return fallback;
}

export type Child = {
  id: string;
  name: string;
  age: number | null;
  gender: 'girl' | 'boy' | 'non_binary' | null;
  interests: string | null;
  challenges: string | null;
  goals: string | null;
  createdAt: string;
};

export type AuthResult = {
  user: { id: string; email: string };
  session: { token: string; expiresAt: string };
};

export type DailyGuidance = {
  dailyFocus: string;
  activity: string;
  conversationStarter: string;
  reflection: string;
  safetyNote: string;
  /** The one-line aim of the library activity, such as "Aim: practising calm". Absent on older plans. */
  aimLine?: string;
  activityKey?: string;
};

export type ActivityFeedbackStatus = 'completed' | 'skipped' | 'helpful' | 'not_a_fit';

export type ActivityFeedback = {
  id: string;
  status: ActivityFeedbackStatus;
  note: string | null;
  createdAt: string;
};
export type WeeklyCheckIn = { id: string; wins: string | null; challenge: string | null; nextStep: string | null; createdAt: string };
export type SupportRequest = { id: string; message: string; status: 'open' | 'delivery_pending'; createdAt: string };
export type WeeklyReminderPreference = { enabled: boolean; weekday: number; hour: number; timezone: string; lastSentAt: string | null };
export type ChildMemory = { id: string; category: 'preference' | 'strength' | 'routine' | 'strategy'; note: string; createdAt: string };
export type ChildProgress = { activityUpdates: number; completedActivities: number; helpfulActivities: number; weeklyCheckIns: number; savedMemories: number; latestCheckIn: { wins: string | null; challenge: string | null; nextStep: string | null; createdAt: string } | null };

export type ChatAttachment =
  | { type: 'plan'; plan: DailyGuidance; planId?: string }
  | { type: 'progress'; progress: ChildProgress }
  | { type: 'saved'; kind: 'memory' | 'feedback' | 'profile' | 'behavior' | 'child' | 'checkin' | 'milestone' | 'setting' | 'support'; text: string }
  | { type: 'switch_child'; childId: string; name: string };

export type ConversationMessage = {
  id: string;
  role: 'parent' | 'coach';
  content: string;
  source: string | null;
  why: string | null;
  attachments?: ChatAttachment[];
  /** True while the coach could not be reached and still owes this message an answer. */
  pending?: boolean;
  createdAt: string;
};

export async function checkApiHealth() {
  const response = await fetch(`${API_URL}/v1/health`);
  if (!response.ok) throw new Error('Raise Safe API is unavailable');
  return response.json() as Promise<{ status: string }>;
}

export async function requestSignInCode(email: string, language: 'en' | 'sw') {
  const response = await fetch(`${API_URL}/v1/auth/request-code`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, language }),
  });
  const body = await response.json() as { error?: unknown };
  if (!response.ok) throw new Error(apiError(body.error, 'Could not send a sign-in code'));
}

export async function verifySignInCode(email: string, code: string, language: 'en' | 'sw') {
  const response = await fetch(`${API_URL}/v1/auth/verify-code`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code, language }),
  });
  const body = await response.json() as { error?: unknown } & Partial<AuthResult>;
  if (!response.ok || !body.user || !body.session) throw new Error(apiError(body.error, 'Could not verify your sign-in code'));
  return body as AuthResult;
}

/** Keeps reminder emails and new codes in the language the parent is reading in. */
export async function updateLanguage(token: string, language: 'en' | 'sw') {
  const response = await fetch(`${API_URL}/v1/auth/language`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ language }),
  });
  if (!response.ok) throw new Error('Could not save your language preference');
}

export async function logOut(token: string) {
  await fetch(`${API_URL}/v1/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
}

export async function deleteAccount(token: string) {
  const response = await fetch(`${API_URL}/v1/auth/account`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const body = await response.json() as { error?: unknown };
    throw new Error(apiError(body.error, 'Could not delete your account'));
  }
}

export async function getChildren(token: string) {
  const response = await fetch(`${API_URL}/v1/children`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { error?: unknown; children?: Child[] };
  if (!response.ok || !body.children) throw new Error(apiError(body.error, 'Could not load child profiles'));
  return body.children;
}

export async function createChild(
  token: string,
  input: {
    name: string;
    age?: number;
    gender?: 'girl' | 'boy' | 'non_binary';
    interests?: string;
    challenges?: string;
    goals?: string;
  },
) {
  const response = await fetch(`${API_URL}/v1/children`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });
  const body = await response.json() as { error?: unknown; child?: Child };
  if (!response.ok || !body.child) throw new Error(apiError(body.error, 'Could not create child profile'));
  return body.child;
}

export async function updateChild(token: string, childId: string, input: Partial<Omit<Child, 'id' | 'createdAt'>>) {
  const response = await fetch(`${API_URL}/v1/children/${childId}`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  });
  const body = await response.json() as { error?: unknown; child?: Child };
  if (!response.ok || !body.child) throw new Error(apiError(body.error, 'Could not update child profile'));
  return body.child;
}

export async function deleteChild(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const body = await response.json() as { error?: unknown };
    throw new Error(apiError(body.error, 'Could not delete child profile'));
  }
}

export type DevelopmentalStage = { key: string; label: string; ages: string; summary: string; typical: string[]; helps: string[] };
export type BehaviorStatus = 'emerging' | 'ongoing' | 'improving' | 'resolved';
export type TrackedBehavior = {
  id: string; label: string; status: BehaviorStatus; note: string | null; mentions: number; firstSeenAt: string; updatedAt: string;
  trend: 'better' | 'worse' | 'steady' | 'new'; history: { status: BehaviorStatus; note: string | null; createdAt: string }[];
};

export type MilestoneStatus = 'achieved' | 'not_yet' | 'lost';
export type MilestoneItem = { key: string; domain: 'social' | 'language' | 'thinking' | 'movement'; domainLabel: string; text: string; byMonths: number; status: MilestoneStatus | 'unknown' };
export type Milestones = { items: MilestoneItem[]; watch: { key: string; text: string; reason: 'past_typical' | 'lost' }[] };

export async function setMilestone(token: string, childId: string, key: string, status: MilestoneStatus) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/milestones`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ key, status }) });
  if (!response.ok) throw new Error('Could not save that milestone');
}

export async function getDevelopment(token: string, childId: string, language: 'en' | 'sw' = 'en') {
  const response = await fetch(`${API_URL}/v1/children/${childId}/development?lang=${language}`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { error?: unknown; stage?: DevelopmentalStage | null; behaviors?: TrackedBehavior[]; milestones?: Milestones };
  if (!response.ok || !body.behaviors) throw new Error(apiError(body.error, 'Could not load development'));
  return { stage: body.stage ?? null, behaviors: body.behaviors, milestones: body.milestones ?? { items: [], watch: [] } };
}

export async function deleteBehavior(token: string, childId: string, behaviorId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/behaviors/${behaviorId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const body = await response.json() as { error?: unknown };
    throw new Error(apiError(body.error, 'Could not remove behavior'));
  }
}

export async function getChildMemories(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/memories`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { error?: unknown; memories?: ChildMemory[] };
  if (!response.ok || !body.memories) throw new Error(apiError(body.error, 'Could not load memories'));
  return body.memories;
}

export async function createChildMemory(token: string, childId: string, input: Pick<ChildMemory, 'category' | 'note'>) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/memories`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  const body = await response.json() as { error?: unknown; memory?: ChildMemory };
  if (!response.ok || !body.memory) throw new Error(apiError(body.error, 'Could not save memory'));
  return body.memory;
}

export async function deleteChildMemory(token: string, childId: string, memoryId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/memories/${memoryId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const body = await response.json() as { error?: unknown };
    throw new Error(apiError(body.error, 'Could not delete memory'));
  }
}

export type StoredPlan = { id: string; dateKey: string; source: 'coach' | 'chat' | 'template'; createdAt: string; plan: DailyGuidance };

/** Asks the coach to write today's plan. It is stored on the server and returned with its id. */
export async function createPlan(token: string, childId: string, language: 'en' | 'sw', date: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/plans`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ language, date }),
  });
  const body = await response.json() as { error?: unknown; guidance?: DailyGuidance; plan?: { id: string; dateKey: string; source: StoredPlan['source']; createdAt: string } };
  if (!response.ok || !body.guidance || !body.plan) throw new Error(apiError(body.error, 'Could not create today’s guidance'));
  return { guidance: body.guidance, ...body.plan };
}

export async function getPlans(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/plans`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { error?: unknown; plans?: StoredPlan[] };
  if (!response.ok || !body.plans) throw new Error(apiError(body.error, 'Could not load plans'));
  return body.plans;
}

export async function getCoachNotes(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/coach-notes`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { error?: unknown; summary?: string | null };
  if (!response.ok) throw new Error(apiError(body.error, 'Could not load notes'));
  return body.summary ?? null;
}

export async function clearCoachNotes(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/coach-notes`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ summary: '' }),
  });
  if (!response.ok) throw new Error('Could not clear notes');
}

export async function getActivityFeedback(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/activity-feedback`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await response.json() as { error?: unknown; feedback?: ActivityFeedback[] };
  if (!response.ok || !body.feedback) throw new Error(apiError(body.error, 'Could not load activity feedback'));
  return body.feedback;
}

export async function getChildProgress(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/progress`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { error?: unknown; progress?: ChildProgress };
  if (!response.ok || !body.progress) throw new Error(apiError(body.error, 'Could not load progress'));
  return body.progress;
}

export async function createActivityFeedback(token: string, childId: string, input: { status: ActivityFeedbackStatus; note?: string; planId?: string }) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/activity-feedback`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const body = await response.json() as { error?: unknown; feedback?: ActivityFeedback };
  if (!response.ok || !body.feedback) throw new Error(apiError(body.error, 'Could not save activity feedback'));
  return body.feedback;
}

export async function getWeeklyCheckIns(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/check-ins`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { error?: unknown; checkIns?: WeeklyCheckIn[] };
  if (!response.ok || !body.checkIns) throw new Error(apiError(body.error, 'Could not load weekly check-ins'));
  return body.checkIns;
}

export async function createWeeklyCheckIn(token: string, childId: string, input: { wins?: string; challenge?: string; nextStep?: string }) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/check-ins`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  const body = await response.json() as { error?: unknown; checkIn?: WeeklyCheckIn };
  if (!response.ok || !body.checkIn) throw new Error(apiError(body.error, 'Could not save weekly check-in'));
  return body.checkIn;
}

export async function getWeeklyReminderPreference(token: string) {
  const response = await fetch(`${API_URL}/v1/reminders/weekly`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { error?: unknown; preference?: WeeklyReminderPreference };
  if (!response.ok || !body.preference) throw new Error(apiError(body.error, 'Could not load reminder preferences'));
  return body.preference;
}

export async function updateWeeklyReminderPreference(token: string, preference: Omit<WeeklyReminderPreference, 'lastSentAt'>) {
  const response = await fetch(`${API_URL}/v1/reminders/weekly`, {
    method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(preference),
  });
  const body = await response.json() as { error?: unknown; preference?: WeeklyReminderPreference };
  if (!response.ok || !body.preference) throw new Error(apiError(body.error, 'Could not save reminder preferences'));
  return body.preference;
}

export async function getSupportRequests(token: string) {
  const response = await fetch(`${API_URL}/v1/support`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { error?: unknown; requests?: SupportRequest[] };
  if (!response.ok || !body.requests) throw new Error(apiError(body.error, 'Could not load support requests'));
  return body.requests;
}

export async function createSupportRequest(token: string, message: string) {
  const response = await fetch(`${API_URL}/v1/support`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ message }),
  });
  const body = await response.json() as { error?: unknown; request?: SupportRequest };
  if (!response.ok || !body.request) throw new Error(apiError(body.error, 'Could not send your support request'));
  return body.request;
}

export async function getConversation(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/conversation`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await response.json() as { error?: unknown; conversation?: { id: string | null; messages: ConversationMessage[] } };
  if (!response.ok || !body.conversation) throw new Error(apiError(body.error, 'Could not load conversation'));
  return body.conversation;
}

export type PastChat = { id: string; startedAt: string; messages: number; preview: string };

/** Starts a new chat; the current one is archived and the coach keeps a summary of it. */
export async function startNewChat(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/conversation/archive`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error('Could not start a new chat');
}

export async function getPastChats(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/conversation/archive`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { chats?: PastChat[] };
  if (!response.ok || !body.chats) throw new Error('Could not load past chats');
  return body.chats;
}

export async function getPastChat(token: string, childId: string, chatId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/conversation/archive/${encodeURIComponent(chatId)}`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { messages?: ConversationMessage[] };
  if (!response.ok || !body.messages) throw new Error('Could not load that chat');
  return body.messages;
}

export async function sendConversationMessage(token: string, childId: string, message: string, language: 'en' | 'sw', date?: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/conversation/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, language, ...(date ? { date } : {}) }),
  });
  const body = await response.json() as { error?: unknown; messages?: ConversationMessage[]; language?: 'en' | 'sw'; notes?: 'on' | 'off' | 'failed'; pending?: boolean; resolvedPending?: boolean };
  if (!response.ok || !body.messages) throw new Error(apiError(body.error, 'Could not send your message'));
  return { messages: body.messages, language: body.language ?? language, notes: body.notes ?? 'on', pending: body.pending ?? false, resolvedPending: body.resolvedPending ?? false };
}

export type NudgeRhythm = 'normal' | 'light' | 'off';
export type NotificationSettings = { rhythm: NudgeRhythm; pushRegistered: boolean };

async function notifyCall<T>(token: string, path: string, method: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API_URL}/v1/notifications${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({})) as { error?: unknown } & T;
  if (!response.ok) throw new Error(apiError(data.error, 'Could not update notifications'));
  return data;
}

export const getNotificationSettings = (token: string) => notifyCall<NotificationSettings>(token, '/settings', 'GET');
export const setNotificationRhythm = (token: string, rhythm: NudgeRhythm) => notifyCall<{ rhythm: NudgeRhythm }>(token, '/settings', 'PUT', { rhythm });
export const registerPushToken = (token: string, pushToken: string, platform: 'ios' | 'android' | 'other') => notifyCall<{ registered: boolean }>(token, '/push-token', 'POST', { token: pushToken, platform });
export const removePushToken = (token: string, pushToken: string) => notifyCall<{ removed: boolean }>(token, '/push-token', 'DELETE', { token: pushToken });
