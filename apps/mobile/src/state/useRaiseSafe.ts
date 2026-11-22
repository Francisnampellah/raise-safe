import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import { getNotificationSettings, registerPushToken, removePushToken, setNotificationRhythm, type NotificationSettings, type NudgeRhythm } from '../lib/api';
import { childOf, forgetPushToken, lastNotificationTap, onNotificationReceived, onNotificationTapped, pushAllowed, registerForPush, savedPushToken } from '../features/notifications/push';
import {
  createActivityFeedback, createChild, createChildMemory, createSupportRequest, createWeeklyCheckIn, deleteAccount, deleteChild, deleteChildMemory,
  deleteBehavior, getActivityFeedback, getChildMemories, getDevelopment, setMilestone, type Milestones, type MilestoneStatus, getChildProgress, getChildren, getConversation, createPlan, getPlans, getPastChat, getPastChats, startNewChat, getSupportRequests, getWeeklyCheckIns,
  getWeeklyReminderPreference, logOut, requestSignInCode, sendConversationMessage, updateChild, updateLanguage, updateWeeklyReminderPreference, verifySignInCode,
  type ActivityFeedback, type ActivityFeedbackStatus, type AuthResult, type Child, type ChildMemory, type ChildProgress, type ConversationMessage, type PastChat,
  type DailyGuidance, type DevelopmentalStage, type SupportRequest, type TrackedBehavior, type WeeklyCheckIn, type WeeklyReminderPreference,
} from '../lib/api';
import { clearSession, loadSession, saveSession } from '../features/auth/session';
import { loadLanguage, saveLanguage } from '../features/auth/language';
import { clearPlanHistory, loadPlanHistory, savePlanToHistory, todayKey, type SavedPlan } from '../features/plans/history';
import { deviceLanguage, isLanguage, t as translate, translateApiError, type Language, type LanguageParams, type TranslationKey } from '../i18n';
import type { AppTab } from '../components/ui';

const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/** A message the parent just sent that the server has not stored yet stays on screen when a reload arrives. */
const withUnsent = (loaded: ConversationMessage[], current: ConversationMessage[]) => [...loaded, ...current.filter((m) => m.id.startsWith('pending-'))];

export type Sheet = null | 'urgent' | 'delete-child' | 'delete-account' | 'switch-child';
export type WizardMode = null | 'create' | 'edit';

export function useRaiseSafe() {
  /* auth */
  const [restoring, setRestoring] = useState(true);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [awaitingCode, setAwaitingCode] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [sessionExpired, setSessionExpired] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(0);
  const [token, setToken] = useState<string | null>(null);
  const [parentEmail, setParentEmail] = useState('');

  /* children */
  const [children, setChildren] = useState<Child[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const activeChild = children.find((child) => child.id === selectedChildId) ?? children[0];

  /* language */
  const [language, setLanguageState] = useState<Language>(() => deviceLanguage());
  const languageRef = useRef<Language>(language);
  languageRef.current = language;
  const tokenRef = useRef<string | null>(token);
  tokenRef.current = token;
  const activeChildRef = useRef<Child | undefined>(activeChild);
  activeChildRef.current = activeChild;
  const tr = useCallback((key: TranslationKey, params?: LanguageParams) => translate(languageRef.current, key, params), []);
  const errorText = useCallback((error: unknown, key: TranslationKey) => {
    const lang = languageRef.current;
    const raw = error instanceof Error ? error.message : '';
    return translateApiError(lang, raw, translate(lang, key));
  }, []);

  /* navigation */
  const [tab, setTab] = useState<AppTab>('today');
  const [coachOpen, setCoachOpen] = useState(false);
  const [planView, setPlanView] = useState<'plan' | 'checkin'>('plan');
  const [youView, setYouView] = useState<'profile' | 'support'>('profile');
  const [articleId, setArticleId] = useState<string | null>(null);
  const [kidsDetailOpen, setKidsDetailOpen] = useState(false);
  const [planDetailKey, setPlanDetailKey] = useState<string | null>(null);
  const [planHistory, setPlanHistory] = useState<SavedPlan[]>([]);
  const [planHistoryLoading, setPlanHistoryLoading] = useState(false);
  const [guidancePlanId, setGuidancePlanId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [toast, setToast] = useState('');

  /* wizard */
  const [wizardMode, setWizardMode] = useState<WizardMode>(null);
  const [wizardStep, setWizardStep] = useState(1);
  const [childName, setChildName] = useState('');
  const [childAge, setChildAge] = useState('');
  const [childGender, setChildGender] = useState<NonNullable<Child['gender']> | ''>('');
  const [childInterests, setChildInterests] = useState('');
  const [childChallenges, setChildChallenges] = useState('');
  const [childGoals, setChildGoals] = useState('');
  const [wizardError, setWizardError] = useState('');
  const [wizardBusy, setWizardBusy] = useState(false);

  /* plan */
  const [guidance, setGuidance] = useState<DailyGuidance | null>(null);
  const guidanceRef = useRef<DailyGuidance | null>(guidance);
  guidanceRef.current = guidance;
  const [guidanceError, setGuidanceError] = useState('');
  const [guidanceLoading, setGuidanceLoading] = useState(false);
  const [feedback, setFeedback] = useState<ActivityFeedback[]>([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState('');
  const [feedbackNote, setFeedbackNote] = useState('');
  const [feedbackStatus, setFeedbackStatus] = useState<ActivityFeedbackStatus | null>(null);
  const [feedbackSending, setFeedbackSending] = useState(false);
  const [feedbackSaved, setFeedbackSaved] = useState(false);

  /* coach */
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [conversationLoading, setConversationLoading] = useState(false);
  const [conversationSending, setConversationSending] = useState(false);
  const [conversationError, setConversationError] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [pastChats, setPastChats] = useState<PastChat[] | null>(null);
  const [viewedChat, setViewedChat] = useState<{ chat: PastChat; messages: ConversationMessage[] } | null>(null);
  const [safetyMode, setSafetyMode] = useState(false);

  /* reflect */
  const [checkIns, setCheckIns] = useState<WeeklyCheckIn[]>([]);
  const [reflectStep, setReflectStep] = useState(1);
  const [wins, setWins] = useState('');
  const [challenge, setChallenge] = useState('');
  const [nextStep, setNextStep] = useState('');
  const [reflectSaving, setReflectSaving] = useState(false);
  const [reflectError, setReflectError] = useState('');
  const [reminder, setReminder] = useState<WeeklyReminderPreference | null>(null);
  const [reminderSaving, setReminderSaving] = useState(false);
  const [notify, setNotify] = useState<NotificationSettings | null>(null);
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [progress, setProgress] = useState<ChildProgress | null>(null);
  const [progressLoading, setProgressLoading] = useState(false);
  const [progressError, setProgressError] = useState('');

  /* you */
  const [memories, setMemories] = useState<ChildMemory[]>([]);
  const [development, setDevelopment] = useState<{ stage: DevelopmentalStage | null; behaviors: TrackedBehavior[]; milestones: Milestones }>({ stage: null, behaviors: [], milestones: { items: [], watch: [] } });
  const [memoryCategory, setMemoryCategory] = useState<ChildMemory['category']>('preference');
  const [memoryNote, setMemoryNote] = useState('');
  const [memorySaving, setMemorySaving] = useState(false);
  const [memoryError, setMemoryError] = useState('');
  const [supportRequests, setSupportRequests] = useState<SupportRequest[]>([]);
  const [supportMessage, setSupportMessage] = useState('');
  const [supportSending, setSupportSending] = useState(false);
  const [supportError, setSupportError] = useState('');
  const [deleting, setDeleting] = useState(false);

  /* ---------- language ---------- */
  /** Switches the interface language, remembers it, and refreshes anything the server wrote for us. */
  const applyLanguage = useCallback((next: Language) => {
    if (!isLanguage(next) || next === languageRef.current) return;
    languageRef.current = next;
    setLanguageState(next);
    void saveLanguage(next);
    const authToken = tokenRef.current;
    if (authToken) void updateLanguage(authToken, next).catch(() => undefined);
    const child = activeChildRef.current;
    if (!authToken || !child) return;
    void getDevelopment(authToken, child.id, next).then(setDevelopment).catch(() => undefined);
  }, []);

  /* ---------- loaders ---------- */
  const loadFeedback = useCallback(async (childId: string, t: string) => {
    setFeedbackLoading(true); setFeedbackError('');
    try { setFeedback(await getActivityFeedback(t, childId)); }
    catch (error) { setFeedbackError(errorText(error, 'error.feedbackLoad')); }
    finally { setFeedbackLoading(false); }
  }, [errorText]);

  // The chat is one for the whole family. The pages that show a single child (Today, Plan, Growth) quietly follow whichever
  // child the coach last talked about, so there is nothing for the parent to pick.
  const followRef = useRef<(childId: string) => void>(() => undefined);
  const followChat = useCallback((list: ConversationMessage[]) => {
    const last = [...list].reverse().find((m) => m.role === 'coach' && m.childId);
    if (last?.childId) followRef.current(last.childId);
  }, []);

  const loadConversation = useCallback(async (_childId: string, t: string) => {
    setConversationLoading(true); setConversationError('');
    try { const loaded = (await getConversation(t)).messages; setMessages((list) => withUnsent(loaded, list)); }
    catch (error) { setConversationError(errorText(error, 'error.conversationLoad')); }
    finally { setConversationLoading(false); }
  }, [errorText]);

  const loadProgress = useCallback(async (childId: string, t: string) => {
    setProgressLoading(true); setProgressError('');
    try { setProgress(await getChildProgress(t, childId)); }
    catch (error) { setProgressError(errorText(error, 'error.connection')); }
    finally { setProgressLoading(false); }
  }, [errorText]);

  const historyChildRef = useRef<string | null>(null);
  const loadHistory = useCallback((childId: string) => {
    historyChildRef.current = childId;
    setPlanHistoryLoading(true);
    const fromServer = tokenRef.current
      ? getPlans(tokenRef.current, childId).then((plans) => {
          // One entry per day, newest wins, so the list reads the same as the device cache.
          const seen = new Set<string>();
          return plans.filter((p) => (seen.has(p.dateKey) ? false : (seen.add(p.dateKey), true))).map((p): SavedPlan => ({ dateKey: p.dateKey, createdAt: p.createdAt, plan: p.plan, id: p.id }));
        })
      : Promise.reject(new Error('signed out'));
    fromServer.catch(() => loadPlanHistory(childId))
      .then((entries) => {
        // A newer load (another child) has taken over; drop this result.
        if (historyChildRef.current !== childId) return;
        setPlanHistory(entries);
        // `guidance` is memory only, so after a restart or child switch today's saved plan has to be
        // restored from history, or the Today hero asks to make it again and the plan can't be rated.
        const today = entries.find((entry) => entry.dateKey === todayKey());
        if (today && !guidanceRef.current) { setGuidance(today.plan); setGuidancePlanId(today.id ?? null); }
      })
      .catch(() => { if (historyChildRef.current === childId) setPlanHistory([]); })
      .finally(() => { if (historyChildRef.current === childId) setPlanHistoryLoading(false); });
  }, []);

  const loadChildData = useCallback((childId: string, t: string) => {
    void loadFeedback(childId, t);
    void loadConversation(childId, t);
    void loadProgress(childId, t);
    void getWeeklyCheckIns(t, childId).then(setCheckIns).catch(() => setReflectError(tr('error.weeksLoad')));
    void getDevelopment(t, childId, languageRef.current).then(setDevelopment).catch(() => undefined);
    void getChildMemories(t, childId).then(setMemories).catch(() => setMemoryError(tr('error.memoriesLoad')));
    void loadHistory(childId);
  }, [loadFeedback, loadConversation, loadProgress, tr, loadHistory]);

  const resetChildData = () => {
    setGuidance(null); setGuidanceError(''); setFeedback([]); setFeedbackNote(''); setFeedbackStatus(null); setFeedbackSaved(false);
    setConversationError(''); setSafetyMode(false);
    setCheckIns([]); setProgress(null); setMemories([]); setDevelopment({ stage: null, behaviors: [], milestones: { items: [], watch: [] } });
    setReflectStep(1); setWins(''); setChallenge(''); setNextStep('');
    setPlanHistory([]); setPlanDetailKey(null); setGuidancePlanId(null);
  };

  const resetAll = () => {
    resetChildData();
    setToken(null); setParentEmail(''); setChildren([]); setSelectedChildId(null); setSupportRequests([]); setReminder(null); setNotify(null);
    setTab('today'); setPlanView('plan'); setYouView('profile'); setKidsDetailOpen(false); setSheet(null); setWizardMode(null); setCoachOpen(false);
    setAwaitingCode(false); setCode('');
  };

  const enterSession = useCallback(async (session: AuthResult) => {
    setToken(session.session.token);
    setParentEmail(session.user.email);
    void updateLanguage(session.session.token, languageRef.current).catch(() => undefined);
    try {
      const kids = await getChildren(session.session.token);
      setChildren(kids);
      setSelectedChildId(kids[0]?.id ?? null);
      setTab('today');
      void getSupportRequests(session.session.token).then(setSupportRequests).catch(() => undefined);
      void getWeeklyReminderPreference(session.session.token).then(setReminder).catch(() => undefined);
      void getNotificationSettings(session.session.token).then(setNotify).catch(() => undefined);
      // If the parent already allowed notifications, keep this device registered without asking again.
      void (async () => {
        if (!(await pushAllowed())) return;
        const device = await registerForPush(false);
        if (device.status === 'registered') await registerPushToken(session.session.token, device.token, Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'other').catch(() => undefined);
      })();
      if (kids[0]) loadChildData(kids[0].id, session.session.token);
    } catch {
      await clearSession();
      setToken(null); setParentEmail('');
      setSessionExpired(true);
    }
  }, [loadChildData]);

  // While the coach owes the parent an answer, check back every so often so the reply appears on its own.
  const hasWaiting = messages.some((m) => m.pending);
  useEffect(() => {
    if (!hasWaiting || !token) return;
    const timer = setInterval(() => { void getConversation(token).then((c) => { setMessages((list) => withUnsent(c.messages, list)); followChat(c.messages); }).catch(() => undefined); }, 20_000);
    return () => clearInterval(timer);
  }, [hasWaiting, token, followChat]);

  useEffect(() => {
    void (async () => {
      const [saved, storedLanguage] = await Promise.all([loadSession(), loadLanguage()]);
      if (storedLanguage) {
        languageRef.current = storedLanguage;
        setLanguageState(storedLanguage);
      }
      if (saved) await enterSession(saved);
      setRestoring(false);
    })();
  }, [enterSession]);

  useEffect(() => {
    if (!resendAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [resendAt]);
  const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000));

  /* ---------- auth ---------- */
  const sendCode = async () => {
    const trimmed = email.trim();
    if (!trimmed) { setAuthError(tr('error.emailRequired')); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) { setAuthError(tr('error.invalidEmail')); return; }
    setAuthBusy(true); setAuthError('');
    try {
      await requestSignInCode(trimmed, languageRef.current);
      setAwaitingCode(true); setSessionExpired(false); setCode('');
      setResendAt(Date.now() + 60_000); setNow(Date.now());
    } catch (error) { setAuthError(errorText(error, 'error.sendCode')); }
    finally { setAuthBusy(false); }
  };

  const verifyCode = async () => {
    setAuthBusy(true); setAuthError('');
    try {
      const result = await verifySignInCode(email.trim(), code, languageRef.current);
      await saveSession(result);
      await enterSession(result);
      setCode(''); setAwaitingCode(false);
    } catch (error) { setAuthError(errorText(error, 'error.codeMismatch')); }
    finally { setAuthBusy(false); }
  };

  const useDifferentEmail = () => { setAwaitingCode(false); setCode(''); setAuthError(''); };

  const signOut = async () => {
    // Stop pushes for this account on this device before the session goes.
    const device = await savedPushToken();
    if (token && device) await removePushToken(token, device).catch(() => undefined);
    await forgetPushToken();
    if (token) await logOut(token).catch(() => undefined);
    await clearSession();
    resetAll();
    setSessionExpired(false);
  };

  /* ---------- children ---------- */
  const openWizard = (mode: 'create' | 'edit', step = 1) => {
    setCoachOpen(false);
    if (mode === 'edit' && activeChild) {
      setChildName(activeChild.name); setChildAge(activeChild.age?.toString() ?? ''); setChildGender(activeChild.gender ?? '');
      setChildInterests(activeChild.interests ?? ''); setChildChallenges(activeChild.challenges ?? ''); setChildGoals(activeChild.goals ?? '');
    } else {
      setChildName(''); setChildAge(''); setChildGender(''); setChildInterests(''); setChildChallenges(''); setChildGoals('');
    }
    setWizardError(''); setWizardStep(step); setWizardMode(mode); setSheet(null);
  };
  const closeWizard = () => { setWizardMode(null); setWizardError(''); };

  const validateChild = () => {
    const name = childName.trim();
    const ageText = childAge.trim();
    const age = ageText ? Number(ageText) : null;
    if (!name) { setWizardError(tr('error.childName')); setWizardStep(1); return null; }
    if (age !== null && (!Number.isInteger(age) || age < 0 || age > 25)) { setWizardError(tr('error.childAge')); setWizardStep(1); return null; }
    return { name, age };
  };

  const saveChild = async () => {
    if (!token) return;
    const valid = validateChild();
    if (!valid) return;
    setWizardBusy(true); setWizardError('');
    try {
      if (wizardMode === 'edit' && activeChild) {
        const updated = await updateChild(token, activeChild.id, { name: valid.name, age: valid.age, gender: childGender || null, interests: childInterests.trim() || null, challenges: childChallenges.trim() || null, goals: childGoals.trim() || null });
        setChildren((list) => list.map((item) => (item.id === updated.id ? updated : item)));
        setToast(tr('toast.profileUpdated', { name: updated.name }));
      } else {
        const created = await createChild(token, {
          name: valid.name,
          ...(valid.age !== null ? { age: valid.age } : {}),
          ...(childGender ? { gender: childGender } : {}),
          ...(childInterests.trim() ? { interests: childInterests.trim() } : {}),
          ...(childChallenges.trim() ? { challenges: childChallenges.trim() } : {}),
          ...(childGoals.trim() ? { goals: childGoals.trim() } : {}),
        });
        setChildren((list) => [created, ...list]);
        setSelectedChildId(created.id);
        resetChildData();
        // Be honest about what exists: the profile is saved. The plan is made next, and the Plan tab shows it loading.
        setToast(tr('toast.profileSaved', { name: created.name }));
        void generatePlan(created);
      }
      setWizardMode(null);
    } catch (error) { setWizardError(errorText(error, 'error.childSave')); }
    finally { setWizardBusy(false); }
  };

  const selectChild = (child: Child) => {
    setSheet(null);
    if (child.id === activeChild?.id) return;
    setSelectedChildId(child.id);
    resetChildData();
    setPlanDetailKey(null);
    if (token) loadChildData(child.id, token);
  };

  useEffect(() => {
    followRef.current = (childId) => {
      const target = children.find((child) => child.id === childId);
      if (target && target.id !== activeChildRef.current?.id) selectChild(target);
    };
  });

  const openKidsDetail = (child: Child) => {
    selectChild(child);
    setKidsDetailOpen(true);
  };
  const closeKidsDetail = () => setKidsDetailOpen(false);

  const openPlanDetail = (dateKey: string) => setPlanDetailKey(dateKey);
  const closePlanDetail = () => setPlanDetailKey(null);

  const confirmDelete = async () => {
    if (!token) return;
    setDeleting(true);
    try {
      if (sheet === 'delete-account') {
        await deleteAccount(token);
        await clearSession();
        resetAll();
        setSessionExpired(false);
        return;
      }
      if (!activeChild) return;
      await deleteChild(token, activeChild.id);
      void clearPlanHistory(activeChild.id).catch(() => undefined);
      const remaining = children.filter((child) => child.id !== activeChild.id);
      setChildren(remaining); setSelectedChildId(remaining[0]?.id ?? null);
      resetChildData();
      setKidsDetailOpen(false);
      if (remaining[0]) loadChildData(remaining[0].id, token);
      setSheet(null);
      setToast(tr('toast.removed', { name: activeChild.name }));
    } catch (error) { setSheet(null); setToast(errorText(error, 'error.delete')); }
    finally { setDeleting(false); }
  };

  /* ---------- plan ---------- */
  const generatePlan = async (child: Child) => {
    if (!token) return;
    setTab('plan'); setPlanView('plan'); setPlanDetailKey(null);
    setGuidanceLoading(true); setGuidanceError(''); setFeedbackStatus(null); setFeedbackSaved(false);
    try {
      const created = await createPlan(token, child.id, languageRef.current, todayKey());
      const made = created.guidance;
      // The server keeps the plan. The device copy is a cache so it still opens offline.
      void savePlanToHistory(child.id, made, created.id).then(() => { if (activeChildRef.current?.id === child.id) loadHistory(child.id); }).catch(() => undefined);
      if (activeChildRef.current?.id === child.id) {
        setGuidance(made); setGuidancePlanId(created.id);
        setPlanDetailKey(null); // the Plan tab shows today's plan itself
      }
    }
    catch (error) { setGuidanceError(errorText(error, 'error.guidance')); }
    finally { setGuidanceLoading(false); }
  };
  const makePlan = async () => { if (activeChild) await generatePlan(activeChild); };

  /** Opens today's plan straight from Today, skipping the list. Falls back to the list if it isn't saved yet. */
  const openTodayPlan = () => { setTab('plan'); setPlanView('plan'); setPlanDetailKey(null); };

  const sendFeedback = async (status: ActivityFeedbackStatus) => {
    if (!token || !activeChild) return;
    setFeedbackSending(true); setFeedbackError(''); setFeedbackStatus(status); setFeedbackSaved(false);
    try {
      const note = feedbackNote.trim();
      const saved = await createActivityFeedback(token, activeChild.id, { status, ...(note ? { note } : {}), ...(guidancePlanId ? { planId: guidancePlanId } : {}) });
      setFeedback((list) => [saved, ...list]);
      void loadProgress(activeChild.id, token);
      setFeedbackNote(''); setFeedbackSaved(true);
    } catch (error) { setFeedbackError(errorText(error, 'error.feedbackSave')); setFeedbackStatus(null); }
    finally { setFeedbackSending(false); }
  };

  /* ---------- coach ---------- */
  const sendMessage = async (quick?: string) => {
    if (!token) return;
    const text = (quick ?? draft).trim();
    if (!text) { setConversationError(tr('error.messageEmpty')); return; }
    if (text.length > 1000) { setConversationError(tr('error.messageLong')); return; }
    setConversationSending(true); setConversationError('');
    // Show the parent's message straight away so the thinking indicator appears after it, not before.
    const pendingId = `pending-${Date.now()}`;
    setMessages((list) => [...list, { id: pendingId, role: 'parent', content: text, source: null, why: null, createdAt: new Date().toISOString() }]);
    setDraft('');
    try {
      const result = await sendConversationMessage(token, text, languageRef.current, todayKey());
      const created = result.messages;
      setMessages((list) => [...list.filter((m) => m.id !== pendingId), ...created]);
      followChat(created);
      // The server detects the language of each message; the interface follows it.
      applyLanguage(result.language);
      // If the notes check failed for this message, say so, rather than letting the parent think it was remembered.
      if (result.notes === 'failed') setToast(tr('toast.notesFailed'));
      else if (result.notes === 'off' && !result.pending) setToast(tr('toast.notesOff'));
      // Earlier waiting messages were answered during this send; reload so they show as answered.
      if (result.resolvedPending) void getConversation(token).then((c) => setMessages((list) => withUnsent(c.messages, list))).catch(() => undefined);
      // A plan made in chat becomes today's plan, so it can be rated from the Today tab too.
      const plan = created.flatMap((m) => m.attachments ?? []).find((a) => a.type === 'plan');
      if (plan?.type === 'plan') {
        setGuidance(plan.plan); setGuidancePlanId(plan.planId ?? null); setFeedbackStatus(null); setFeedbackSaved(false);
        // Keep it on the device too, so it survives a restart and can be opened from Today like any other plan.
        const childId = activeChild.id;
        void savePlanToHistory(childId, plan.plan, plan.planId).then(() => { if (activeChildRef.current?.id === childId) loadHistory(childId); }).catch(() => undefined);
      }
      const attachments = created.flatMap((m) => m.attachments ?? []);
      if (attachments.some((a) => a.type === 'progress')) void loadProgress(activeChild.id, token);
      // The coach can save a memory or log feedback mid-chat; refresh those lists so other tabs match.
      if (attachments.some((a) => a.type === 'saved' && a.kind === 'memory')) void getChildMemories(token, activeChild.id).then(setMemories).catch(() => undefined);
      if (attachments.some((a) => a.type === 'saved' && (a.kind === 'behavior' || a.kind === 'profile' || a.kind === 'milestone'))) void getDevelopment(token, activeChild.id, languageRef.current).then(setDevelopment).catch(() => undefined);
      // The coach can edit, add or remove children, so reload the whole family and keep the app on a child that still exists.
      if (attachments.some((a) => a.type === 'saved' && (a.kind === 'profile' || a.kind === 'child' || a.kind === 'setting'))) {
        const currentId = activeChild.id;
        void getChildren(token).then((kids) => {
          setChildren(kids);
          if (!kids.some((kid) => kid.id === currentId)) {
            // The child this chat was about is gone: move to another, or leave the app on its empty state.
            resetChildData(); setKidsDetailOpen(false);
            setSelectedChildId(kids[0]?.id ?? null);
            if (kids[0]) loadChildData(kids[0].id, token);
          }
        }).catch(() => undefined);
      }
      // A weekly check-in saved in chat shows up in Plan and Growth.
      if (attachments.some((a) => a.type === 'saved' && a.kind === 'checkin')) { void getWeeklyCheckIns(token, activeChild.id).then(setCheckIns).catch(() => undefined); void loadProgress(activeChild.id, token); }
      if (attachments.some((a) => a.type === 'saved' && a.kind === 'feedback')) { void loadFeedback(activeChild.id, token); void loadProgress(activeChild.id, token); }
      if (created.some((m) => m.role === 'coach' && m.source === 'Safety escalation protocol')) setSafetyMode(true);
    } catch (error) {
      setMessages((list) => list.filter((m) => m.id !== pendingId));
      setDraft(text);
      setConversationError(errorText(error, 'error.sendMessage'));
    }
    finally { setConversationSending(false); }
  };

  const newChat = async () => {
    if (!token || conversationSending) return;
    setConversationError('');
    try { await startNewChat(token); setMessages([]); setSafetyMode(false); setPastChats(null); }
    catch (error) { setConversationError(errorText(error, 'error.newChat')); }
  };

  /** Past chats are archived, not deleted; this opens the list, and `viewPastChat` shows one read-only. */
  const openHistory = async () => {
    if (!token) return;
    setHistoryOpen(true); setViewedChat(null); setConversationError('');
    try { setPastChats(await getPastChats(token)); }
    catch (error) { setConversationError(errorText(error, 'error.pastChats')); setPastChats([]); }
  };
  const viewPastChat = async (chat: PastChat) => {
    if (!token) return;
    try { setViewedChat({ chat, messages: await getPastChat(token, chat.id) }); }
    catch (error) { setConversationError(errorText(error, 'error.pastChat')); }
  };
  const closeHistory = () => { if (viewedChat) setViewedChat(null); else setHistoryOpen(false); };

  /* ---------- reflect ---------- */
  const saveReflection = async () => {
    if (!token || !activeChild) return;
    const input = { ...(wins.trim() ? { wins: wins.trim() } : {}), ...(challenge.trim() ? { challenge: challenge.trim() } : {}), ...(nextStep.trim() ? { nextStep: nextStep.trim() } : {}) };
    if (!Object.keys(input).length) { setReflectError(tr('error.reflectionEmpty')); setReflectStep(1); return; }
    setReflectSaving(true); setReflectError('');
    try {
      const saved = await createWeeklyCheckIn(token, activeChild.id, input);
      setCheckIns((list) => [saved, ...list]);
      void loadProgress(activeChild.id, token);
      setWins(''); setChallenge(''); setNextStep(''); setReflectStep(1);
      setToast(tr('toast.reflectionSaved'));
    } catch (error) { setReflectError(errorText(error, 'error.checkinSave')); }
    finally { setReflectSaving(false); }
  };

  const saveReminder = async (next: Omit<WeeklyReminderPreference, 'lastSentAt'>) => {
    if (!token) return;
    setReminderSaving(true);
    try { setReminder(await updateWeeklyReminderPreference(token, { ...next, timezone: deviceTimeZone() })); }
    catch (error) { setToast(errorText(error, 'error.reminderSave')); }
    finally { setReminderSaving(false); }
  };

  /* ---------- you ---------- */
  const saveMemory = async () => {
    if (!token || !activeChild) return;
    const note = memoryNote.trim();
    if (!note) { setMemoryError(tr('error.memoryEmpty')); return; }
    setMemorySaving(true); setMemoryError('');
    try {
      const saved = await createChildMemory(token, activeChild.id, { category: memoryCategory, note });
      setMemories((list) => [saved, ...list]);
      setMemoryNote('');
      void loadProgress(activeChild.id, token);
    } catch (error) { setMemoryError(errorText(error, 'error.memorySave')); }
    finally { setMemorySaving(false); }
  };

  const doRemoveBehavior = async (id: string) => {
    if (!token || !activeChild) return;
    try { await deleteBehavior(token, activeChild.id, id); setDevelopment((value) => ({ ...value, behaviors: value.behaviors.filter((item) => item.id !== id) })); }
    catch (error) { setToast(errorText(error, 'error.behaviorRemove')); }
  };

  const doRemoveMemory = async (id: string) => {
    if (!token || !activeChild) return;
    try { await deleteChildMemory(token, activeChild.id, id); setMemories((list) => list.filter((m) => m.id !== id)); }
    catch (error) { setMemoryError(errorText(error, 'error.memoryDelete')); }
  };

  /** Deleting is permanent, so ask once, in plain words, before doing it. */
  const confirmRemove = (what: string, action: () => void) =>
    Alert.alert(tr('confirm.removeTitle'), tr('confirm.removeBody', { what }), [
      { text: tr('common.cancel'), style: 'cancel' },
      { text: tr('common.delete'), style: 'destructive', onPress: action },
    ]);
  /** The parent says whether the child does something yet. Updates at once and puts it back if saving fails. */
  const answerMilestone = (key: string, status: MilestoneStatus) => {
    if (!token || !activeChild) return;
    const before = development.milestones;
    const mark = (list: Milestones['items']) => list.map((item) => (item.key === key ? { ...item, status } : item));
    setDevelopment((current) => ({ ...current, milestones: { ...current.milestones, items: mark(current.milestones.items) } }));
    void setMilestone(token, activeChild.id, key, status)
      .then(() => getDevelopment(token, activeChild.id, languageRef.current).then(setDevelopment))
      .catch(() => { setDevelopment((current) => ({ ...current, milestones: before })); });
  };

  const removeBehavior = (id: string, label = '') => confirmRemove(label, () => void doRemoveBehavior(id));
  const removeMemory = (id: string, note = '') => confirmRemove(note, () => void doRemoveMemory(id));

  const sendSupport = async () => {
    if (!token) return;
    const text = supportMessage.trim();
    if (text.length < 10) { setSupportError(tr('error.supportShort')); return; }
    setSupportSending(true); setSupportError('');
    try {
      const saved = await createSupportRequest(token, text);
      setSupportRequests((list) => [saved, ...list]);
      setSupportMessage('');
      setToast(tr(saved.status === 'open' ? 'toast.supportSent' : 'toast.supportSaved'));
    } catch (error) { setSupportError(errorText(error, 'error.supportSend')); }
    finally { setSupportSending(false); }
  };

  const openSupport = () => { setSheet(null); setCoachOpen(false); setTab('profile'); setYouView('support'); };

  const openCoach = () => {
    setCoachOpen(true); setHistoryOpen(false); setViewedChat(null);
    if (token) void loadConversation('', token);
  };
  const closeCoach = () => setCoachOpen(false);

  // A message the coach started can arrive while the app is closed. Reload the open chat when the app comes back,
  // and when a notification arrives while it is open.
  const refreshChat = useCallback(() => {
    if (token) void getConversation(token).then((c) => { setMessages((list) => withUnsent(c.messages, list)); followChat(c.messages); }).catch(() => undefined);
  }, [token, followChat]);
  useEffect(() => {
    const appState = AppState.addEventListener('change', (state) => { if (state === 'active') refreshChat(); });
    const received = onNotificationReceived(refreshChat);
    return () => { appState.remove(); received.remove(); };
  }, [refreshChat]);

  // Tapping a coach notification opens that child's chat.
  const tapRef = useRef<(childId: string | null) => void>(() => undefined);
  useEffect(() => {
    tapRef.current = (childId) => {
      const target = childId ? children.find((child) => child.id === childId) : undefined;
      if (!token || !target) return;
      setSheet(null); setSelectedChildId(target.id);
      if (target.id !== activeChild?.id) { resetChildData(); loadChildData(target.id, token); }
      setCoachOpen(true); setHistoryOpen(false); setViewedChat(null);
      void loadConversation(target.id, token);
    };
  });
  useEffect(() => {
    const tapped = onNotificationTapped((response) => tapRef.current(childOf(response)));
    return () => tapped.remove();
  }, []);
  // The tap that launched the app: handled once, after the family has loaded.
  const launchTapHandled = useRef(false);
  useEffect(() => {
    if (launchTapHandled.current || !token || !children.length) return;
    launchTapHandled.current = true;
    void lastNotificationTap().then((response) => { if (response) tapRef.current(childOf(response)); }).catch(() => undefined);
  }, [token, children.length]);

  const enablePush = async () => {
    if (!token) return;
    setNotifyBusy(true);
    try {
      const device = await registerForPush(true);
      if (device.status === 'denied') { setToast(tr('notify.denied')); return; }
      if (device.status === 'unavailable') { setToast(tr('notify.unavailable')); return; }
      await registerPushToken(token, device.token, Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'other');
      setNotify((current) => (current ? { ...current, pushRegistered: true } : { rhythm: 'normal', pushRegistered: true }));
      setToast(tr('notify.on'));
    } catch (error) { setToast(errorText(error, 'error.notifySave')); }
    finally { setNotifyBusy(false); }
  };

  const saveRhythm = async (rhythm: NudgeRhythm) => {
    if (!token || !notify) return;
    const before = notify;
    setNotify({ ...notify, rhythm });
    setNotifyBusy(true);
    try { await setNotificationRhythm(token, rhythm); }
    catch (error) { setNotify(before); setToast(errorText(error, 'error.notifySave')); }
    finally { setNotifyBusy(false); }
  };

  const goTab = (next: AppTab) => {
    setTab(next);
    if (next === 'plan') setPlanView('plan');
    if (next === 'profile') { setYouView('profile'); setKidsDetailOpen(false); }
    if (next === 'study') setArticleId(null);
  };

  /** Opens one article straight from Today. */
  const openArticle = (id: string) => { setTab('study'); setArticleId(id); };

  /** Weekly check-in lives under Plan; this opens it from anywhere (Today tile, Growth empty state). */
  const openCheckin = () => { setTab('plan'); setPlanView('checkin'); };

  /**
   * One back rule for the whole app. Returns true when it consumed the press, false when the app should exit.
   * Sheets and the coach are modals that handle their own back press, so they are not listed here.
   */
  const goBack = (): boolean => {
    if (wizardMode) { closeWizard(); return true; }
    if (coachOpen) { closeCoach(); return true; }
    if (sheet) { setSheet(null); return true; }
    if (tab === 'profile' && youView === 'support') { setYouView('profile'); return true; }
    if (tab === 'profile' && kidsDetailOpen) { setKidsDetailOpen(false); return true; }
    if (tab === 'study' && articleId) { setArticleId(null); return true; }
    if (tab === 'plan' && planView === 'plan' && planDetailKey) { setPlanDetailKey(null); return true; }
    if (tab === 'plan' && planView !== 'plan') { setPlanView('plan'); return true; }
    if (tab !== 'today') { setTab('today'); return true; }
    return false;
  };

  const dismissToast = useCallback(() => setToast(''), []);

  return {
    language, setLanguage: applyLanguage, tr,
    restoring, email, setEmail, code, setCode, awaitingCode, authBusy, authError, sessionExpired, resendIn, token, parentEmail,
    sendCode, verifyCode, useDifferentEmail, signOut,
    children, activeChild, selectChild,
    tab, goTab, goBack, openCheckin, articleId, setArticleId, openArticle, coachOpen, openCoach, closeCoach, planView, setPlanView, youView, setYouView, kidsDetailOpen, openKidsDetail, closeKidsDetail, planHistory, planHistoryLoading, planDetailKey, openPlanDetail, openTodayPlan, closePlanDetail, sheet, setSheet, toast, dismissToast,
    wizardMode, wizardStep, setWizardStep, childName, setChildName, childAge, setChildAge, childGender, setChildGender, childInterests, setChildInterests, childChallenges, setChildChallenges, childGoals, setChildGoals,
    wizardError, wizardBusy, openWizard, closeWizard, saveChild,
    guidance, guidanceError, guidanceLoading, makePlan, feedback, feedbackLoading, feedbackError, feedbackNote, setFeedbackNote, feedbackStatus, feedbackSending, feedbackSaved, sendFeedback,
    messages, draft, setDraft, conversationLoading, conversationSending, conversationError, safetyMode, sendMessage, setSafetyMode, newChat, historyOpen, pastChats, viewedChat, openHistory, viewPastChat, closeHistory,
    checkIns, reflectStep, setReflectStep, wins, setWins, challenge, setChallenge, nextStep, setNextStep, reflectSaving, reflectError, saveReflection,
    reminder, reminderSaving, saveReminder, notify, notifyBusy, enablePush, saveRhythm, progress, progressLoading, progressError, loadProgress,
    development, answerMilestone, removeBehavior, memories, memoryCategory, setMemoryCategory, memoryNote, setMemoryNote, memorySaving, memoryError, saveMemory, removeMemory,
    supportRequests, supportMessage, setSupportMessage, supportSending, supportError, sendSupport, openSupport, deleting, confirmDelete,
  };
}

export type RaiseSafe = ReturnType<typeof useRaiseSafe>;
