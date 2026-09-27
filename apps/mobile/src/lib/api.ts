// A local URL can still be supplied through EXPO_PUBLIC_API_URL for development.
// The deployed Worker is the default so Expo Go and physical devices work without
// requiring a LAN-accessible development server.
const deployedApiUrl = 'https://raise-safe-api.prome.workers.dev';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? deployedApiUrl;

export type Child = {
  id: string;
  name: string;
  age: number | null;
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

export type ConversationMessage = {
  id: string;
  role: 'parent' | 'coach';
  content: string;
  source: string | null;
  why: string | null;
  createdAt: string;
};

export async function checkApiHealth() {
  const response = await fetch(`${API_URL}/v1/health`);
  if (!response.ok) throw new Error('Raise Safe API is unavailable');
  return response.json() as Promise<{ status: string }>;
}

export async function signUp(email: string, password: string) {
  const response = await fetch(`${API_URL}/v1/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await response.json() as { error?: string } & Partial<AuthResult>;
  if (!response.ok || !body.user || !body.session) throw new Error(body.error ?? 'Could not create account');
  return body as AuthResult;
}

export async function logIn(email: string, password: string) {
  const response = await fetch(`${API_URL}/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await response.json() as { error?: string } & Partial<AuthResult>;
  if (!response.ok || !body.user || !body.session) throw new Error(body.error ?? 'Could not sign in');
  return body as AuthResult;
}

export async function requestSignInCode(email: string) {
  const response = await fetch(`${API_URL}/v1/auth/request-code`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }),
  });
  const body = await response.json() as { error?: string };
  if (!response.ok) throw new Error(body.error ?? 'Could not send a sign-in code');
}

export async function verifySignInCode(email: string, code: string) {
  const response = await fetch(`${API_URL}/v1/auth/verify-code`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code }),
  });
  const body = await response.json() as { error?: string } & Partial<AuthResult>;
  if (!response.ok || !body.user || !body.session) throw new Error(body.error ?? 'Could not verify your sign-in code');
  return body as AuthResult;
}

export async function logOut(token: string) {
  await fetch(`${API_URL}/v1/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
}

export async function deleteAccount(token: string) {
  const response = await fetch(`${API_URL}/v1/auth/account`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const body = await response.json() as { error?: string };
    throw new Error(body.error ?? 'Could not delete your account');
  }
}

export async function getChildren(token: string) {
  const response = await fetch(`${API_URL}/v1/children`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { error?: string; children?: Child[] };
  if (!response.ok || !body.children) throw new Error(body.error ?? 'Could not load child profiles');
  return body.children;
}

export async function createChild(
  token: string,
  input: {
    name: string;
    age?: number;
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
  const body = await response.json() as { error?: string; child?: Child };
  if (!response.ok || !body.child) throw new Error(body.error ?? 'Could not create child profile');
  return body.child;
}

export async function updateChild(token: string, childId: string, input: Partial<Omit<Child, 'id' | 'createdAt'>>) {
  const response = await fetch(`${API_URL}/v1/children/${childId}`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  });
  const body = await response.json() as { error?: string; child?: Child };
  if (!response.ok || !body.child) throw new Error(body.error ?? 'Could not update child profile');
  return body.child;
}

export async function deleteChild(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const body = await response.json() as { error?: string };
    throw new Error(body.error ?? 'Could not delete child profile');
  }
}

export async function getChildMemories(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/memories`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { error?: string; memories?: ChildMemory[] };
  if (!response.ok || !body.memories) throw new Error(body.error ?? 'Could not load memories');
  return body.memories;
}

export async function createChildMemory(token: string, childId: string, input: Pick<ChildMemory, 'category' | 'note'>) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/memories`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  const body = await response.json() as { error?: string; memory?: ChildMemory };
  if (!response.ok || !body.memory) throw new Error(body.error ?? 'Could not save memory');
  return body.memory;
}

export async function deleteChildMemory(token: string, childId: string, memoryId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/memories/${memoryId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const body = await response.json() as { error?: string };
    throw new Error(body.error ?? 'Could not delete memory');
  }
}

export async function getDailyGuidance(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/guidance`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await response.json() as { error?: string; guidance?: DailyGuidance };
  if (!response.ok || !body.guidance) throw new Error(body.error ?? 'Could not create today\'s guidance');
  return body.guidance;
}

export async function getActivityFeedback(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/activity-feedback`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await response.json() as { error?: string; feedback?: ActivityFeedback[] };
  if (!response.ok || !body.feedback) throw new Error(body.error ?? 'Could not load activity feedback');
  return body.feedback;
}

export async function getChildProgress(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/progress`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { error?: string; progress?: ChildProgress };
  if (!response.ok || !body.progress) throw new Error(body.error ?? 'Could not load progress');
  return body.progress;
}

export async function createActivityFeedback(token: string, childId: string, input: { status: ActivityFeedbackStatus; note?: string }) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/activity-feedback`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const body = await response.json() as { error?: string; feedback?: ActivityFeedback };
  if (!response.ok || !body.feedback) throw new Error(body.error ?? 'Could not save activity feedback');
  return body.feedback;
}

export async function getWeeklyCheckIns(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/check-ins`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { error?: string; checkIns?: WeeklyCheckIn[] };
  if (!response.ok || !body.checkIns) throw new Error(body.error ?? 'Could not load weekly check-ins');
  return body.checkIns;
}

export async function createWeeklyCheckIn(token: string, childId: string, input: { wins?: string; challenge?: string; nextStep?: string }) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/check-ins`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  const body = await response.json() as { error?: string; checkIn?: WeeklyCheckIn };
  if (!response.ok || !body.checkIn) throw new Error(body.error ?? 'Could not save weekly check-in');
  return body.checkIn;
}

export async function getWeeklyReminderPreference(token: string) {
  const response = await fetch(`${API_URL}/v1/reminders/weekly`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { error?: string; preference?: WeeklyReminderPreference };
  if (!response.ok || !body.preference) throw new Error(body.error ?? 'Could not load reminder preferences');
  return body.preference;
}

export async function updateWeeklyReminderPreference(token: string, preference: Omit<WeeklyReminderPreference, 'lastSentAt'>) {
  const response = await fetch(`${API_URL}/v1/reminders/weekly`, {
    method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(preference),
  });
  const body = await response.json() as { error?: string; preference?: WeeklyReminderPreference };
  if (!response.ok || !body.preference) throw new Error(body.error ?? 'Could not save reminder preferences');
  return body.preference;
}

export async function getSupportRequests(token: string) {
  const response = await fetch(`${API_URL}/v1/support`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json() as { error?: string; requests?: SupportRequest[] };
  if (!response.ok || !body.requests) throw new Error(body.error ?? 'Could not load support requests');
  return body.requests;
}

export async function createSupportRequest(token: string, message: string) {
  const response = await fetch(`${API_URL}/v1/support`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ message }),
  });
  const body = await response.json() as { error?: string; request?: SupportRequest };
  if (!response.ok || !body.request) throw new Error(body.error ?? 'Could not send your support request');
  return body.request;
}

export async function getConversation(token: string, childId: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/conversation`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await response.json() as { error?: string; conversation?: { id: string | null; messages: ConversationMessage[] } };
  if (!response.ok || !body.conversation) throw new Error(body.error ?? 'Could not load conversation');
  return body.conversation;
}

export async function sendConversationMessage(token: string, childId: string, message: string) {
  const response = await fetch(`${API_URL}/v1/children/${childId}/conversation/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  const body = await response.json() as { error?: string; messages?: ConversationMessage[] };
  if (!response.ok || !body.messages) throw new Error(body.error ?? 'Could not send your message');
  return body.messages;
}
