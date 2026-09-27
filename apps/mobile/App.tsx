import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { API_URL, checkApiHealth, createActivityFeedback, createChild, createChildMemory, createSupportRequest, createWeeklyCheckIn, deleteAccount, deleteChild, deleteChildMemory, getActivityFeedback, getChildMemories, getChildProgress, getChildren, getConversation, getDailyGuidance, getSupportRequests, getWeeklyCheckIns, getWeeklyReminderPreference, logOut, requestSignInCode, sendConversationMessage, updateChild, updateWeeklyReminderPreference, verifySignInCode, type ActivityFeedback, type ActivityFeedbackStatus, type AuthResult, type Child, type ChildMemory, type ChildProgress, type ConversationMessage, type DailyGuidance, type SupportRequest, type WeeklyCheckIn, type WeeklyReminderPreference } from './src/lib/api';
import { clearSession, loadSession, saveSession } from './src/features/auth/session';

type AppTab = 'home' | 'chat' | 'checkin' | 'plan' | 'progress' | 'profile';
const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

function WizardProgress({ step }: { step: number }) {
  return (
    <View style={styles.wizardProgress}>
      {[1, 2, 3].map((item) => <View key={item} style={[styles.wizardDot, item <= step && styles.wizardDotActive]} />)}
      <Text style={styles.wizardLabel}>Step {step} of 3</Text>
    </View>
  );
}

export default function App() {
  const [connection, setConnection] = useState('API connection has not been checked.');
  const [checking, setChecking] = useState(false);
  const [email, setEmail] = useState('');
  const [signInCode, setSignInCode] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [parentEmail, setParentEmail] = useState<string | null>(null);
  const [children, setChildren] = useState<Child[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [guidance, setGuidance] = useState<DailyGuidance | null>(null);
  const [guidanceError, setGuidanceError] = useState('');
  const [guidanceLoading, setGuidanceLoading] = useState(false);
  const [activityFeedback, setActivityFeedback] = useState<ActivityFeedback[]>([]);
  const [feedbackNote, setFeedbackNote] = useState('');
  const [feedbackError, setFeedbackError] = useState('');
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [messageDraft, setMessageDraft] = useState('');
  const [conversationLoading, setConversationLoading] = useState(false);
  const [conversationSending, setConversationSending] = useState(false);
  const [conversationError, setConversationError] = useState('');
  const [restoringSession, setRestoringSession] = useState(true);
  const [awaitingCode, setAwaitingCode] = useState(false);
  const [childName, setChildName] = useState('');
  const [childAge, setChildAge] = useState('');
  const [childInterests, setChildInterests] = useState('');
  const [childChallenges, setChildChallenges] = useState('');
  const [childGoals, setChildGoals] = useState('');
  const [childMessage, setChildMessage] = useState('');
  const [editingChild, setEditingChild] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmingAccountDeletion, setConfirmingAccountDeletion] = useState(false);
  const [checkIns, setCheckIns] = useState<WeeklyCheckIn[]>([]);
  const [weeklyWins, setWeeklyWins] = useState('');
  const [weeklyChallenge, setWeeklyChallenge] = useState('');
  const [weeklyNextStep, setWeeklyNextStep] = useState('');
  const [weeklyMessage, setWeeklyMessage] = useState('');
  const [safetyMode, setSafetyMode] = useState(false);
  const [supportRequests, setSupportRequests] = useState<SupportRequest[]>([]);
  const [supportMessage, setSupportMessage] = useState('');
  const [supportNotice, setSupportNotice] = useState('');
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportSubmitting, setSupportSubmitting] = useState(false);
  const [reminderPreference, setReminderPreference] = useState<WeeklyReminderPreference | null>(null);
  const [reminderNotice, setReminderNotice] = useState('');
  const [reminderSaving, setReminderSaving] = useState(false);
  const [memories, setMemories] = useState<ChildMemory[]>([]);
  const [memoryNote, setMemoryNote] = useState('');
  const [memoryCategory, setMemoryCategory] = useState<ChildMemory['category']>('preference');
  const [memoryNotice, setMemoryNotice] = useState('');
  const [memorySaving, setMemorySaving] = useState(false);
  const [progress, setProgress] = useState<ChildProgress | null>(null);
  const [progressLoading, setProgressLoading] = useState(false);
  const [progressError, setProgressError] = useState('');
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [childFormStep, setChildFormStep] = useState(1);
  const [weeklyFormStep, setWeeklyFormStep] = useState(1);

  const loadActivityFeedback = async (childId: string, token: string) => {
    setFeedbackLoading(true);
    setFeedbackError('');
    try {
      setActivityFeedback(await getActivityFeedback(token, childId));
    } catch (error) {
      setFeedbackError(error instanceof Error ? error.message : 'Could not load activity feedback');
    } finally {
      setFeedbackLoading(false);
    }
  };

  const loadConversation = async (childId: string, token: string) => {
    setConversationLoading(true);
    setConversationError('');
    try {
      const conversation = await getConversation(token, childId);
      setMessages(conversation.messages);
    } catch (error) {
      setConversationError(error instanceof Error ? error.message : 'Could not load conversation');
    } finally {
      setConversationLoading(false);
    }
  };

  const loadCheckIns = async (childId: string, token: string) => {
    try { setCheckIns(await getWeeklyCheckIns(token, childId)); } catch { setWeeklyMessage('Could not load weekly check-ins.'); }
  };

  const loadSupportRequests = async (token: string) => {
    try { setSupportRequests(await getSupportRequests(token)); } catch { setSupportNotice('Could not load support request history.'); }
  };

  const loadReminderPreference = async (token: string) => {
    try { setReminderPreference(await getWeeklyReminderPreference(token)); } catch { setReminderNotice('Could not load weekly reminder settings.'); }
  };

  const loadMemories = async (childId: string, token: string) => {
    try { setMemories(await getChildMemories(token, childId)); } catch { setMemoryNotice('Could not load saved memories.'); }
  };

  const loadProgress = async (childId: string, token: string) => {
    setProgressLoading(true);
    setProgressError('');
    try { setProgress(await getChildProgress(token, childId)); }
    catch (error) { setProgressError(error instanceof Error ? error.message : 'Could not load progress'); }
    finally { setProgressLoading(false); }
  };

  const restoreAuthenticatedSession = async (savedSession: AuthResult) => {
    setSessionToken(savedSession.session.token);
    setParentEmail(savedSession.user.email);
    try {
      const savedChildren = await getChildren(savedSession.session.token);
      setChildren(savedChildren);
      void loadSupportRequests(savedSession.session.token);
      void loadReminderPreference(savedSession.session.token);
      setSelectedChildId(savedChildren[0]?.id ?? null);
      setActiveTab('home');
      if (savedChildren[0]) {
        void loadActivityFeedback(savedChildren[0].id, savedSession.session.token);
        void loadConversation(savedChildren[0].id, savedSession.session.token);
        void loadCheckIns(savedChildren[0].id, savedSession.session.token);
        void loadMemories(savedChildren[0].id, savedSession.session.token);
        void loadProgress(savedChildren[0].id, savedSession.session.token);
      }
    } catch {
      await clearSession();
      setSessionToken(null);
      setParentEmail(null);
      setAuthMessage('Your session has expired. Please sign in again.');
    }
  };

  useEffect(() => {
    void (async () => {
      const savedSession = await loadSession();
      if (savedSession) await restoreAuthenticatedSession(savedSession);
      setRestoringSession(false);
    })();
  }, []);

  const handleCheckConnection = async () => {
    setChecking(true);
    try {
      const result = await checkApiHealth();
      setConnection(`API is ${result.status}. Mobile and backend are connected.`);
    } catch {
      setConnection(`Could not reach ${API_URL}. Check the deployed Worker or set EXPO_PUBLIC_API_URL.`);
    } finally {
      setChecking(false);
    }
  };

  const handleAuthentication = async () => {
    setChecking(true);
    try {
      if (!awaitingCode) {
        await requestSignInCode(email);
        setAwaitingCode(true);
        setAuthMessage('Check your email for a six-digit code. It expires in 10 minutes.');
        return;
      }
      const result = await verifySignInCode(email, signInCode);
      await saveSession(result);
      await restoreAuthenticatedSession(result);
      setSignInCode('');
      setAuthMessage(`Welcome, ${result.user.email}.`);
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : 'Could not create account');
    } finally {
      setChecking(false);
    }
  };

  const handleCreateChild = async () => {
    if (!sessionToken) return;
    const name = childName.trim();
    const ageText = childAge.trim();
    const age = ageText ? Number(ageText) : undefined;

    if (!name) {
      setChildMessage('Add your child\'s name to begin their raising plan.');
      return;
    }
    if (ageText && (age === undefined || !Number.isInteger(age) || age < 0 || age > 25)) {
      setChildMessage('Enter an age from 0 to 25, or leave it blank.');
      return;
    }

    setChecking(true);
    setChildMessage('');
    try {
      const child = await createChild(sessionToken, {
        name,
        ...(age !== undefined ? { age } : {}),
        ...(childInterests.trim() ? { interests: childInterests.trim() } : {}),
        ...(childChallenges.trim() ? { challenges: childChallenges.trim() } : {}),
        ...(childGoals.trim() ? { goals: childGoals.trim() } : {}),
      });
      setChildren((current) => [child, ...current]);
      setSelectedChildId(child.id);
      setGuidance(null);
      setGuidanceError('');
      setActivityFeedback([]);
      setFeedbackNote('');
      setFeedbackError('');
      setMessages([]);
      setMessageDraft('');
      setConversationError('');
      setChildName('');
      setChildAge('');
      setChildInterests('');
      setChildChallenges('');
      setChildGoals('');
      setChildFormStep(1);
      setChildMessage(`${child.name}'s raising plan is ready. Their profile is saved for personalized coaching.`);
    } catch (error) {
      setChildMessage(error instanceof Error ? error.message : 'Could not save child profile');
    } finally {
      setChecking(false);
    }
  };

  const startEditingChild = () => {
    if (!activeChild) return;
    setChildName(activeChild.name); setChildAge(activeChild.age?.toString() ?? '');
    setChildInterests(activeChild.interests ?? ''); setChildChallenges(activeChild.challenges ?? ''); setChildGoals(activeChild.goals ?? '');
    setChildMessage(''); setConfirmingDelete(false); setChildFormStep(1); setEditingChild(true);
  };

  const handleUpdateChild = async () => {
    if (!sessionToken || !activeChild) return;
    const age = childAge.trim() ? Number(childAge.trim()) : null;
    if (!childName.trim() || (age !== null && (!Number.isInteger(age) || age < 0 || age > 25))) {
      setChildMessage('Add a name and use an age from 0 to 25, or leave age blank.'); return;
    }
    setChecking(true);
    try {
      const child = await updateChild(sessionToken, activeChild.id, { name: childName.trim(), age, interests: childInterests.trim() || null, challenges: childChallenges.trim() || null, goals: childGoals.trim() || null });
      setChildren((current) => current.map((item) => item.id === child.id ? child : item));
      setEditingChild(false); setChildFormStep(1); setChildMessage(`${child.name}'s profile has been updated.`);
    } catch (error) { setChildMessage(error instanceof Error ? error.message : 'Could not update child profile'); }
    finally { setChecking(false); }
  };

  const handleDeleteChild = async () => {
    if (!sessionToken || !activeChild) return;
    if (!confirmingDelete) { setConfirmingDelete(true); setChildMessage(`Tap Delete profile again to permanently remove ${activeChild.name}'s profile and related activity history.`); return; }
    setChecking(true);
    try {
      await deleteChild(sessionToken, activeChild.id);
      const remaining = children.filter((child) => child.id !== activeChild.id);
      setChildren(remaining); setSelectedChildId(remaining[0]?.id ?? null); setGuidance(null); setActivityFeedback([]); setMessages([]); setEditingChild(false); setConfirmingDelete(false);
      setChildMessage(`${activeChild.name}'s profile has been removed.`);
    } catch (error) { setChildMessage(error instanceof Error ? error.message : 'Could not delete child profile'); }
    finally { setChecking(false); }
  };

  const handleWeeklyCheckIn = async () => {
    if (!sessionToken || !activeChild) return;
    const input = { ...(weeklyWins.trim() ? { wins: weeklyWins.trim() } : {}), ...(weeklyChallenge.trim() ? { challenge: weeklyChallenge.trim() } : {}), ...(weeklyNextStep.trim() ? { nextStep: weeklyNextStep.trim() } : {}) };
    if (Object.keys(input).length === 0) { setWeeklyMessage('Add at least one reflection before saving.'); return; }
    setChecking(true);
    try { const checkIn = await createWeeklyCheckIn(sessionToken, activeChild.id, input); setCheckIns((current) => [checkIn, ...current]); void loadProgress(activeChild.id, sessionToken); setWeeklyWins(''); setWeeklyChallenge(''); setWeeklyNextStep(''); setWeeklyFormStep(1); setWeeklyMessage('Weekly reflection saved.'); }
    catch (error) { setWeeklyMessage(error instanceof Error ? error.message : 'Could not save weekly check-in'); }
    finally { setChecking(false); }
  };

  const activeChild = children.find((child) => child.id === selectedChildId) ?? children[0];
  const progressSteps = [
    { label: 'Account created', complete: true },
    { label: 'Child profile added', complete: Boolean(activeChild) },
    { label: 'Goals or challenges added', complete: Boolean(activeChild?.goals || activeChild?.challenges) },
  ];
  const completedSteps = progressSteps.filter((step) => step.complete).length;

  const handleLogout = async () => {
    if (sessionToken) await logOut(sessionToken);
    await clearSession();
    setSessionToken(null);
    setParentEmail(null);
    setChildren([]);
    setSelectedChildId(null);
    setGuidance(null);
    setGuidanceError('');
    setActivityFeedback([]);
    setFeedbackNote('');
    setFeedbackError('');
    setMessages([]);
    setMessageDraft('');
    setConversationError('');
    setAuthMessage('You have been signed out.');
  };

  const handleDeleteAccount = async () => {
    if (!sessionToken) return;
    if (!confirmingAccountDeletion) {
      setConfirmingAccountDeletion(true);
      setAuthMessage('Tap Delete my account again to permanently remove your account, children, guidance feedback, and conversations.');
      return;
    }
    setChecking(true);
    try {
      await deleteAccount(sessionToken);
      await clearSession();
      setSessionToken(null); setParentEmail(null); setChildren([]); setSelectedChildId(null); setGuidance(null); setActivityFeedback([]); setMessages([]); setConfirmingAccountDeletion(false);
      setAuthMessage('Your account and associated Raise Safe data have been deleted.');
    } catch (error) { setAuthMessage(error instanceof Error ? error.message : 'Could not delete your account'); }
    finally { setChecking(false); }
  };

  const selectChild = (child: Child) => {
    setSelectedChildId(child.id);
    setGuidance(null);
    setGuidanceError('');
    setActivityFeedback([]);
    setFeedbackNote('');
    setFeedbackError('');
    setMessages([]);
    setMessageDraft('');
    setConversationError('');
    if (sessionToken) void loadActivityFeedback(child.id, sessionToken);
    if (sessionToken) void loadConversation(child.id, sessionToken);
    if (sessionToken) void loadCheckIns(child.id, sessionToken);
    if (sessionToken) void loadMemories(child.id, sessionToken);
    if (sessionToken) void loadProgress(child.id, sessionToken);
  };

  const handleLoadGuidance = async () => {
    if (!sessionToken || !activeChild) return;
    setGuidanceLoading(true);
    setGuidanceError('');
    try {
      setGuidance(await getDailyGuidance(sessionToken, activeChild.id));
    } catch (error) {
      setGuidanceError(error instanceof Error ? error.message : 'Could not create today\'s guidance');
    } finally {
      setGuidanceLoading(false);
    }
  };

  const handleActivityFeedback = async (status: ActivityFeedbackStatus) => {
    if (!sessionToken || !activeChild) return;
    const note = feedbackNote.trim();
    setFeedbackSubmitting(true);
    setFeedbackError('');
    try {
      const feedback = await createActivityFeedback(sessionToken, activeChild.id, { status, ...(note ? { note } : {}) });
      setActivityFeedback((current) => [feedback, ...current]);
      void loadProgress(activeChild.id, sessionToken);
      setFeedbackNote('');
    } catch (error) {
      setFeedbackError(error instanceof Error ? error.message : 'Could not save activity feedback');
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const handleSendMessage = async (quickReply?: string) => {
    if (!sessionToken || !activeChild) return;
    const message = (quickReply ?? messageDraft).trim();
    if (!message) {
      setConversationError('Write a short question or choose a quick reply.');
      return;
    }
    if (message.length > 1000) {
      setConversationError('Keep your message to 1,000 characters or fewer.');
      return;
    }

    setConversationSending(true);
    setConversationError('');
    try {
      const newMessages = await sendConversationMessage(sessionToken, activeChild.id, message);
      setMessages((current) => [...current, ...newMessages]);
      if (newMessages.some((newMessage) => newMessage.role === 'coach' && newMessage.source === 'Safety escalation protocol')) {
        setSafetyMode(true);
      }
      setMessageDraft('');
    } catch (error) {
      setConversationError(error instanceof Error ? error.message : 'Could not send your message');
    } finally {
      setConversationSending(false);
    }
  };

  const handleFeedbackQuickReply = async (status: ActivityFeedbackStatus, message: string) => {
    await handleActivityFeedback(status);
    await handleSendMessage(message);
  };

  const handleSupportRequest = async () => {
    if (!sessionToken) return;
    const message = supportMessage.trim();
    if (message.length < 10) {
      setSupportNotice('Please share a little more detail so a person can help.');
      return;
    }
    setSupportSubmitting(true);
    setSupportNotice('');
    try {
      const request = await createSupportRequest(sessionToken, message);
      setSupportRequests((current) => [request, ...current]);
      setSupportMessage('');
      setSupportOpen(false);
      setSupportNotice(request.status === 'open' ? 'Your request was sent to the support team. They can reply to your account email.' : 'Your request was saved. The support notification is being retried.');
    } catch (error) {
      setSupportNotice(error instanceof Error ? error.message : 'Could not send your support request');
    } finally {
      setSupportSubmitting(false);
    }
  };

  const saveReminderPreference = async (next: Omit<WeeklyReminderPreference, 'lastSentAt'>) => {
    if (!sessionToken) return;
    setReminderSaving(true);
    setReminderNotice('');
    try {
      const preference = await updateWeeklyReminderPreference(sessionToken, { ...next, timezone: deviceTimeZone() });
      setReminderPreference(preference);
      setReminderNotice(preference.enabled ? 'Weekly reminder is on.' : 'Weekly reminder is off.');
    } catch (error) {
      setReminderNotice(error instanceof Error ? error.message : 'Could not save weekly reminder settings.');
    } finally {
      setReminderSaving(false);
    }
  };

  const handleSaveMemory = async () => {
    if (!sessionToken || !activeChild) return;
    const note = memoryNote.trim();
    if (!note) { setMemoryNotice('Write one thing you would like to remember.'); return; }
    setMemorySaving(true);
    setMemoryNotice('');
    try {
      const memory = await createChildMemory(sessionToken, activeChild.id, { category: memoryCategory, note });
      setMemories((current) => [memory, ...current]);
      setMemoryNote('');
    } catch (error) { setMemoryNotice(error instanceof Error ? error.message : 'Could not save memory'); }
    finally { setMemorySaving(false); }
  };

  const handleDeleteMemory = async (memoryId: string) => {
    if (!sessionToken || !activeChild) return;
    try {
      await deleteChildMemory(sessionToken, activeChild.id, memoryId);
      setMemories((current) => current.filter((memory) => memory.id !== memoryId));
    } catch (error) { setMemoryNotice(error instanceof Error ? error.message : 'Could not delete memory'); }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
      <View style={styles.content}>
        <View style={styles.mark}>
          <Text style={styles.markText}>R</Text>
        </View>
        <Text style={styles.eyebrow}>RAISE SAFE</Text>
        <Text style={styles.title}>Parenting support that remembers your child.</Text>
        <Text style={styles.body}>
          Practical, compassionate guidance for everyday moments. Raise Safe is a coach, not a diagnostic or monitoring tool.
        </Text>
      </View>
      <View style={styles.footer}>
        {restoringSession ? <Text style={styles.connection}>Restoring your secure session…</Text> : !sessionToken ? (
          <>
            <TextInput accessibilityLabel="Email" autoCapitalize="none" keyboardType="email-address" onChangeText={setEmail} placeholder="Your email" style={styles.input} value={email} />
            {awaitingCode ? <TextInput accessibilityLabel="Six-digit sign-in code" keyboardType="number-pad" maxLength={6} onChangeText={setSignInCode} placeholder="Six-digit code" style={styles.input} value={signInCode} /> : null}
            <Pressable accessibilityRole="button" style={styles.button} onPress={handleAuthentication} disabled={checking}>
              <Text style={styles.buttonText}>{checking ? 'Connecting…' : awaitingCode ? 'Verify code' : 'Email me a sign-in code'}</Text>
            </Pressable>
            {awaitingCode ? <Pressable accessibilityRole="button" onPress={() => { setAwaitingCode(false); setSignInCode(''); setAuthMessage(''); }}><Text style={styles.secondaryAction}>Use a different email</Text></Pressable> : null}
            {authMessage ? <Text style={styles.connection}>{authMessage}</Text> : null}
          </>
        ) : (
          <>
            <View style={styles.appHeader}>
              <View>
                <Text style={styles.eyebrow}>RAISE SAFE</Text>
                <Text style={styles.stepTitle}>Welcome back</Text>
                <Text style={styles.stepBody}>{parentEmail}</Text>
              </View>
              <View style={styles.headerMark}><Text style={styles.headerMarkText}>R</Text></View>
            </View>
            {activeTab === 'home' ? <>
            <Text style={styles.screenTitle}>Today, one small step</Text>
            <Text style={styles.screenBody}>A calm place to notice what matters and choose what comes next.</Text>
            <View style={styles.safetyCard}>
              <Text style={styles.childListTitle}>Urgent safety help</Text>
              {safetyMode ? <>
                <Text style={styles.safetyUrgentText}>If anyone may be in immediate danger, call your local emergency number now or go to the nearest emergency department.</Text>
                <Text style={styles.planStatus}>If it is safe, stay with the person and contact a trusted nearby adult or qualified professional. Do not wait for Raise Safe to respond.</Text>
                <Pressable accessibilityRole="button" onPress={() => setSafetyMode(false)} style={styles.safetyDismissButton}><Text style={styles.feedbackButtonText}>I understand</Text></Pressable>
              </> : <>
                <Text style={styles.planStatus}>Raise Safe is not an emergency service. Open urgent guidance if you are worried someone could be harmed.</Text>
                <Pressable accessibilityRole="button" onPress={() => setSafetyMode(true)} style={styles.safetyOpenButton}><Text style={styles.guidanceButtonText}>Get urgent guidance</Text></Pressable>
              </>}
            </View>
            </> : null}
            {activeTab === 'profile' ? <>
            <View style={styles.supportCard}>
              <Text style={styles.childListTitle}>Talk to a human</Text>
              <Text style={styles.planStatus}>Send a private request to the Raise Safe support team. They can reply to your account email.</Text>
              {supportOpen ? <>
                <TextInput accessibilityLabel="Support request" editable={!supportSubmitting} maxLength={1000} multiline onChangeText={setSupportMessage} placeholder="What would you like help with?" style={[styles.input, styles.reflectionInput]} value={supportMessage} />
                <Pressable accessibilityRole="button" disabled={supportSubmitting} onPress={handleSupportRequest} style={styles.guidanceButton}><Text style={styles.guidanceButtonText}>{supportSubmitting ? 'Sending…' : 'Send support request'}</Text></Pressable>
                <Pressable accessibilityRole="button" disabled={supportSubmitting} onPress={() => setSupportOpen(false)}><Text style={styles.secondaryAction}>Cancel</Text></Pressable>
              </> : <Pressable accessibilityRole="button" onPress={() => setSupportOpen(true)} style={styles.supportOpenButton}><Text style={styles.feedbackButtonText}>Write to support</Text></Pressable>}
              {supportNotice ? <Text style={styles.planStatus}>{supportNotice}</Text> : null}
              {supportRequests.slice(0, 2).map((request) => <View key={request.id} style={styles.historyItem}><Text style={styles.historyStatus}>{request.status === 'open' ? 'Sent to support' : 'Delivery pending'}</Text><Text numberOfLines={2} style={styles.planStatus}>{request.message}</Text></View>)}
            </View>
            <View style={styles.privacyCard}>
              <Text style={styles.childListTitle}>Your privacy and app boundaries</Text>
              <Text style={styles.planStatus}>Raise Safe stores the child profiles, reflections, support requests, and memories you choose to save so they are available on your devices.</Text>
              <Text style={styles.planStatus}>Coaching is not diagnosis, monitoring, crisis care, or a replacement for a qualified professional. Urgent safety concerns should go to local emergency or professional services.</Text>
              <Text style={styles.planStatus}>You can permanently delete your account and saved family data below at any time.</Text>
            </View>
            </> : null}
            {activeTab === 'home' ? <>
            <View style={styles.progressCard}>
              <View style={styles.progressHeader}>
                <Text style={styles.childListTitle}>Onboarding status</Text>
                <Text style={styles.progressCount}>{completedSteps} of {progressSteps.length}</Text>
              </View>
              {progressSteps.map((step) => (
                <Text key={step.label} style={step.complete ? styles.progressComplete : styles.progressPending}>
                  {step.complete ? '✓' : '○'} {step.label}
                </Text>
              ))}
            </View>
            </> : null}
            {activeChild ? (
            activeTab === 'home' || activeTab === 'profile' ? <>
              <View style={styles.childList}>
                <Text style={styles.childListTitle}>{activeChild.name}'s plan</Text>
                <Text style={styles.planStatus}>{activeChild.goals || activeChild.challenges ? 'Profile complete — ready for tailored coaching.' : 'Profile saved — add a goal or challenge to personalize coaching.'}</Text>
                <View style={styles.feedbackActions}>
                  <Pressable accessibilityRole="button" onPress={startEditingChild} style={styles.feedbackButton}><Text style={styles.feedbackButtonText}>Edit profile</Text></Pressable>
                  <Pressable accessibilityRole="button" onPress={handleDeleteChild} style={styles.feedbackButton}><Text style={styles.errorText}>{confirmingDelete ? 'Confirm delete' : 'Delete profile'}</Text></Pressable>
                </View>
                {editingChild ? <View style={styles.profileEditor}>
                  <WizardProgress step={childFormStep} />
                  {childFormStep === 1 ? <>
                  <TextInput accessibilityLabel="Child name" onChangeText={setChildName} placeholder="Child's name" style={styles.input} value={childName} />
                  <TextInput accessibilityLabel="Child age" keyboardType="number-pad" onChangeText={setChildAge} placeholder="Age (optional)" style={styles.input} value={childAge} />
                  </> : null}
                  {childFormStep === 2 ? <>
                  <TextInput accessibilityLabel="Child interests" onChangeText={setChildInterests} placeholder="Interests (optional)" style={styles.input} value={childInterests} />
                  <TextInput accessibilityLabel="Child challenges" onChangeText={setChildChallenges} placeholder="Challenges (optional)" style={styles.input} value={childChallenges} />
                  <TextInput accessibilityLabel="Child goals" onChangeText={setChildGoals} placeholder="Goals (optional)" style={styles.input} value={childGoals} />
                  </> : null}
                  {childFormStep === 3 ? <View style={styles.confirmationBox}><Text style={styles.childListTitle}>Confirm profile</Text><Text style={styles.planStatus}>{childName || 'Your child'}{childAge ? `, age ${childAge}` : ''}</Text><Text style={styles.planStatus}>{childInterests || 'No interests added yet.'}</Text><Text style={styles.planStatus}>{childGoals || childChallenges || 'No goals or challenges added yet.'}</Text></View> : null}
                  <View style={styles.wizardActions}>
                    {childFormStep > 1 ? <Pressable accessibilityRole="button" onPress={() => setChildFormStep((step) => step - 1)} style={styles.feedbackButton}><Text style={styles.feedbackButtonText}>Back</Text></Pressable> : null}
                    {childFormStep < 3 ? <Pressable accessibilityRole="button" onPress={() => setChildFormStep((step) => step + 1)} style={styles.guidanceButton}><Text style={styles.guidanceButtonText}>Continue</Text></Pressable> : <Pressable accessibilityRole="button" disabled={checking} onPress={handleUpdateChild} style={styles.guidanceButton}><Text style={styles.guidanceButtonText}>{checking ? 'Saving…' : 'Save profile'}</Text></Pressable>}
                  </View>
                </View> : null}
                {childMessage ? <Text style={styles.planStatus}>{childMessage}</Text> : null}
                {children.length > 1 ? (
                  <View style={styles.childPicker}>
                    <Text style={styles.pickerLabel}>Choose a child</Text>
                    {children.map((child) => (
                      <Pressable key={child.id} accessibilityRole="button" onPress={() => selectChild(child)} style={[styles.childPickerButton, child.id === activeChild.id && styles.childPickerButtonActive]}>
                        <Text style={child.id === activeChild.id ? styles.childPickerTextActive : styles.childPickerText}>{child.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            </> : null
            ) : activeTab === 'home' ? <Text style={styles.sectionTitle}>Start your first raising plan</Text> : null}
            {activeChild && activeTab === 'profile' ? <View style={styles.memoryCard}>
              <Text style={styles.childListTitle}>Things to remember about {activeChild.name}</Text>
              <Text style={styles.planStatus}>Keep small preferences, strengths, routines, and strategies that work. These stay private to your account.</Text>
              <View style={styles.memoryCategories}>{(['preference', 'strength', 'routine', 'strategy'] as const).map((category) => <Pressable key={category} accessibilityRole="button" disabled={memorySaving} onPress={() => setMemoryCategory(category)} style={[styles.memoryCategoryButton, memoryCategory === category && styles.dayButtonActive]}><Text style={memoryCategory === category ? styles.dayButtonTextActive : styles.dayButtonText}>{category}</Text></Pressable>)}</View>
              <TextInput accessibilityLabel="Memory note" editable={!memorySaving} maxLength={500} multiline onChangeText={setMemoryNote} placeholder="For example: A five-minute drawing break helps after school." style={[styles.input, styles.reflectionInput]} value={memoryNote} />
              <Pressable accessibilityRole="button" disabled={memorySaving} onPress={handleSaveMemory} style={styles.guidanceButton}><Text style={styles.guidanceButtonText}>{memorySaving ? 'Saving…' : 'Save memory'}</Text></Pressable>
              {memoryNotice ? <Text style={styles.planStatus}>{memoryNotice}</Text> : null}
              {memories.length === 0 ? <Text style={styles.planStatus}>No memories saved yet.</Text> : memories.map((memory) => <View key={memory.id} style={styles.historyItem}><Text style={styles.historyStatus}>{memory.category}</Text><Text style={styles.planStatus}>{memory.note}</Text><Pressable accessibilityRole="button" onPress={() => void handleDeleteMemory(memory.id)}><Text style={styles.errorText}>Delete</Text></Pressable></View>)}
            </View> : null}
            {activeChild && activeTab === 'progress' ? <View style={styles.progressDashboard}>
              <Text style={styles.childListTitle}>{activeChild.name}'s progress</Text>
              <Text style={styles.planStatus}>A private summary of what you have noticed — not a score or diagnosis.</Text>
              {progressLoading ? <Text style={styles.planStatus}>Loading progress…</Text> : null}
              {progressError ? <Text style={styles.errorText}>{progressError}</Text> : null}
              {progress ? <>
                <View style={styles.progressMetrics}>
                  <View style={styles.metric}><Text style={styles.metricNumber}>{progress.completedActivities}</Text><Text style={styles.metricLabel}>activities completed</Text></View>
                  <View style={styles.metric}><Text style={styles.metricNumber}>{progress.helpfulActivities}</Text><Text style={styles.metricLabel}>marked helpful</Text></View>
                  <View style={styles.metric}><Text style={styles.metricNumber}>{progress.weeklyCheckIns}</Text><Text style={styles.metricLabel}>weekly check-ins</Text></View>
                  <View style={styles.metric}><Text style={styles.metricNumber}>{progress.savedMemories}</Text><Text style={styles.metricLabel}>things remembered</Text></View>
                </View>
                {progress.latestCheckIn ? <View style={styles.historyItem}><Text style={styles.historyStatus}>Latest reflection</Text>{progress.latestCheckIn.wins ? <Text style={styles.planStatus}>Win: {progress.latestCheckIn.wins}</Text> : null}{progress.latestCheckIn.challenge ? <Text style={styles.planStatus}>Challenge: {progress.latestCheckIn.challenge}</Text> : null}{progress.latestCheckIn.nextStep ? <Text style={styles.planStatus}>Next step: {progress.latestCheckIn.nextStep}</Text> : null}</View> : <Text style={styles.planStatus}>Save a weekly check-in to begin noticing patterns over time.</Text>}
                <Pressable accessibilityRole="button" disabled={progressLoading} onPress={() => sessionToken && void loadProgress(activeChild.id, sessionToken)} style={styles.supportOpenButton}><Text style={styles.feedbackButtonText}>Refresh progress</Text></Pressable>
              </> : null}
            </View> : null}
            {activeChild && activeTab === 'chat' ? (
              <View style={styles.chatCard}>
                <Text style={styles.childListTitle}>Chat with Raise Safe about {activeChild.name}</Text>
                <Text style={styles.planStatus}>Ask for a small next step. Suggestions use only the saved profile, daily guidance, and your latest activity feedback.</Text>
                {conversationLoading ? <Text style={styles.planStatus}>Loading your private conversation…</Text> : null}
                {conversationError ? <Text style={styles.errorText}>{conversationError}</Text> : null}
                {!conversationLoading && messages.length === 0 ? <Text style={styles.planStatus}>No messages yet. Start with what feels most present today.</Text> : null}
                <View style={styles.messageList}>
                  {messages.map((message) => (
                    <View key={message.id} style={message.role === 'parent' ? styles.parentMessage : styles.coachMessage}>
                      <Text style={message.role === 'parent' ? styles.parentMessageLabel : styles.coachMessageLabel}>{message.role === 'parent' ? 'YOU' : 'RAISE SAFE'}</Text>
                      <Text style={message.role === 'parent' ? styles.parentMessageText : styles.coachMessageText}>{message.content}</Text>
                      {message.role === 'coach' && message.source && message.why ? (
                        <View style={styles.messageContext}>
                          <Text style={styles.messageContextLabel}>WHY THIS WAS SUGGESTED</Text>
                          <Text style={styles.messageContextText}>{message.why}</Text>
                          <Text style={styles.messageContextLabel}>SOURCE</Text>
                          <Text style={styles.messageContextText}>{message.source}</Text>
                        </View>
                      ) : null}
                    </View>
                  ))}
                </View>
                <View style={styles.quickReplyRow}>
                  <Pressable accessibilityRole="button" disabled={conversationSending || feedbackSubmitting} onPress={() => handleFeedbackQuickReply('completed', 'We completed today’s activity. What could we try next?')} style={styles.quickReply}><Text style={styles.quickReplyText}>We completed it</Text></Pressable>
                  <Pressable accessibilityRole="button" disabled={conversationSending || feedbackSubmitting} onPress={() => handleFeedbackQuickReply('not_a_fit', 'Today’s activity did not fit. Can you suggest a smaller option?')} style={styles.quickReply}><Text style={styles.quickReplyText}>Not a fit today</Text></Pressable>
                  <Pressable accessibilityRole="button" disabled={conversationSending || feedbackSubmitting} onPress={() => handleFeedbackQuickReply('helpful', 'The activity felt helpful. How can we build on it tomorrow?')} style={styles.quickReply}><Text style={styles.quickReplyText}>It was helpful</Text></Pressable>
                </View>
                <TextInput accessibilityLabel="Message Raise Safe" editable={!conversationSending} maxLength={1000} multiline onChangeText={setMessageDraft} placeholder="What would you like support with?" style={[styles.input, styles.chatInput]} value={messageDraft} />
                <Pressable accessibilityRole="button" disabled={conversationSending} onPress={() => handleSendMessage()} style={styles.guidanceButton}>
                  <Text style={styles.guidanceButtonText}>{conversationSending ? 'Thinking…' : 'Send message'}</Text>
                </Pressable>
                <Text style={styles.safetyNote}>Raise Safe offers practical coaching, not diagnosis or emergency support. For urgent safety concerns, contact local emergency or qualified professional services.</Text>
              </View>
            ) : null}
            {activeChild && activeTab === 'checkin' ? (
              <View style={styles.guidanceCard}>
                <Text style={styles.childListTitle}>Weekly check-in for {activeChild.name}</Text>
                <Text style={styles.planStatus}>Capture what you noticed this week. These reflections stay private to your account.</Text>
                <View style={styles.reminderCard}>
                  <Text style={styles.guidanceLabel}>WEEKLY EMAIL REMINDER</Text>
                  <Text style={styles.planStatus}>Get one private reminder at your chosen time. It is off by default.</Text>
                  {reminderPreference ? <>
                    <Pressable accessibilityRole="button" disabled={reminderSaving} onPress={() => void saveReminderPreference({ ...reminderPreference, enabled: !reminderPreference.enabled })} style={reminderPreference.enabled ? styles.reminderOnButton : styles.reminderOffButton}>
                      <Text style={reminderPreference.enabled ? styles.guidanceButtonText : styles.feedbackButtonText}>{reminderPreference.enabled ? 'Reminder on — tap to turn off' : 'Turn on weekly reminder'}</Text>
                    </Pressable>
                    {reminderPreference.enabled ? <View style={styles.reminderOptions}>
                      <Text style={styles.pickerLabel}>Day</Text>
                      <View style={styles.dayPicker}>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, weekday) => <Pressable key={day} accessibilityRole="button" disabled={reminderSaving} onPress={() => void saveReminderPreference({ ...reminderPreference, weekday })} style={[styles.dayButton, reminderPreference.weekday === weekday && styles.dayButtonActive]}><Text style={reminderPreference.weekday === weekday ? styles.dayButtonTextActive : styles.dayButtonText}>{day}</Text></Pressable>)}</View>
                      <Text style={styles.pickerLabel}>Time</Text>
                      <View style={styles.feedbackActions}>{[{ label: '8 AM', hour: 8 }, { label: '1 PM', hour: 13 }, { label: '6 PM', hour: 18 }].map(({ label, hour }) => <Pressable key={hour} accessibilityRole="button" disabled={reminderSaving} onPress={() => void saveReminderPreference({ ...reminderPreference, hour })} style={[styles.feedbackButton, reminderPreference.hour === hour && styles.dayButtonActive]}><Text style={reminderPreference.hour === hour ? styles.dayButtonTextActive : styles.feedbackButtonText}>{label}</Text></Pressable>)}</View>
                    </View> : null}
                  </> : <Text style={styles.planStatus}>Loading reminder settings…</Text>}
                  {reminderNotice ? <Text style={styles.planStatus}>{reminderNotice}</Text> : null}
                </View>
                <WizardProgress step={weeklyFormStep} />
                {weeklyFormStep === 1 ? <TextInput accessibilityLabel="Weekly wins" maxLength={500} multiline onChangeText={setWeeklyWins} placeholder="What went well?" style={[styles.input, styles.reflectionInput]} value={weeklyWins} /> : null}
                {weeklyFormStep === 2 ? <><TextInput accessibilityLabel="Weekly challenge" maxLength={500} multiline onChangeText={setWeeklyChallenge} placeholder="What felt hard?" style={[styles.input, styles.reflectionInput]} value={weeklyChallenge} /><TextInput accessibilityLabel="Weekly next step" maxLength={500} multiline onChangeText={setWeeklyNextStep} placeholder="One small next step" style={[styles.input, styles.reflectionInput]} value={weeklyNextStep} /></> : null}
                {weeklyFormStep === 3 ? <View style={styles.confirmationBox}><Text style={styles.childListTitle}>Ready to save?</Text><Text style={styles.planStatus}>{weeklyWins || 'No win added.'}</Text><Text style={styles.planStatus}>{weeklyChallenge || 'No challenge added.'}</Text><Text style={styles.planStatus}>{weeklyNextStep || 'No next step added.'}</Text></View> : null}
                <View style={styles.wizardActions}>
                  {weeklyFormStep > 1 ? <Pressable accessibilityRole="button" onPress={() => setWeeklyFormStep((step) => step - 1)} style={styles.feedbackButton}><Text style={styles.feedbackButtonText}>Back</Text></Pressable> : null}
                  {weeklyFormStep < 3 ? <Pressable accessibilityRole="button" onPress={() => setWeeklyFormStep((step) => step + 1)} style={styles.guidanceButton}><Text style={styles.guidanceButtonText}>Continue</Text></Pressable> : <Pressable accessibilityRole="button" disabled={checking} onPress={handleWeeklyCheckIn} style={styles.guidanceButton}><Text style={styles.guidanceButtonText}>{checking ? 'Saving…' : 'Save reflection'}</Text></Pressable>}
                </View>
                {weeklyMessage ? <Text style={styles.planStatus}>{weeklyMessage}</Text> : null}
                {checkIns.slice(0, 2).map((checkIn) => <View key={checkIn.id} style={styles.historyItem}>{checkIn.wins ? <Text style={styles.planStatus}>Win: {checkIn.wins}</Text> : null}{checkIn.challenge ? <Text style={styles.planStatus}>Challenge: {checkIn.challenge}</Text> : null}{checkIn.nextStep ? <Text style={styles.planStatus}>Next: {checkIn.nextStep}</Text> : null}</View>)}
              </View>
            ) : null}
            {activeChild && activeTab === 'plan' ? (
              <View style={styles.guidanceCard}>
                <Text style={styles.childListTitle}>Today’s guidance for {activeChild.name}</Text>
                {guidanceLoading ? <Text style={styles.planStatus}>Creating a practical plan from {activeChild.name}'s profile…</Text> : null}
                {guidanceError ? <Text style={styles.errorText}>{guidanceError}</Text> : null}
                {guidance ? (
                  <View style={styles.guidanceContent}>
                    <Text style={styles.guidanceLabel}>DAILY FOCUS</Text>
                    <Text style={styles.planStatus}>{guidance.dailyFocus}</Text>
                    <Text style={styles.guidanceLabel}>ACTIVITY</Text>
                    <Text style={styles.planStatus}>{guidance.activity}</Text>
                    <Text style={styles.guidanceLabel}>TRY ASKING</Text>
                    <Text style={styles.planStatus}>{guidance.conversationStarter}</Text>
                    <Text style={styles.guidanceLabel}>REFLECT</Text>
                    <Text style={styles.planStatus}>{guidance.reflection}</Text>
                    <Text style={styles.safetyNote}>{guidance.safetyNote}</Text>
                  </View>
                ) : !guidanceLoading && !guidanceError ? <Text style={styles.planStatus}>Build a short, thoughtful plan when you are ready.</Text> : null}
                {guidance ? (
                  <View style={styles.feedbackSection}>
                    <Text style={styles.guidanceLabel}>ACTIVITY UPDATE</Text>
                    <Text style={styles.planStatus}>How did this activity fit today? A short note is optional.</Text>
                    <TextInput accessibilityLabel="Optional parent reflection" editable={!feedbackSubmitting} maxLength={500} multiline onChangeText={setFeedbackNote} placeholder="What worked, or what would you change?" style={[styles.input, styles.reflectionInput]} value={feedbackNote} />
                    <View style={styles.feedbackActions}>
                      <Pressable accessibilityRole="button" disabled={feedbackSubmitting} onPress={() => handleActivityFeedback('completed')} style={styles.feedbackButton}><Text style={styles.feedbackButtonText}>Completed</Text></Pressable>
                      <Pressable accessibilityRole="button" disabled={feedbackSubmitting} onPress={() => handleActivityFeedback('skipped')} style={styles.feedbackButton}><Text style={styles.feedbackButtonText}>Skipped</Text></Pressable>
                      <Pressable accessibilityRole="button" disabled={feedbackSubmitting} onPress={() => handleActivityFeedback('helpful')} style={styles.feedbackButton}><Text style={styles.feedbackButtonText}>Helpful</Text></Pressable>
                      <Pressable accessibilityRole="button" disabled={feedbackSubmitting} onPress={() => handleActivityFeedback('not_a_fit')} style={styles.feedbackButton}><Text style={styles.feedbackButtonText}>Not a fit</Text></Pressable>
                    </View>
                  </View>
                ) : null}
                <View style={styles.historySection}>
                  <Text style={styles.guidanceLabel}>RECENT ACTIVITY UPDATES</Text>
                  {feedbackLoading ? <Text style={styles.planStatus}>Loading activity history…</Text> : null}
                  {feedbackError ? <Text style={styles.errorText}>{feedbackError}</Text> : null}
                  {!feedbackLoading && !feedbackError && activityFeedback.length === 0 ? <Text style={styles.planStatus}>No activity updates yet. Your feedback stays visible only to you and is not used for scoring.</Text> : null}
                  {!feedbackLoading && activityFeedback.slice(0, 3).map((feedback) => (
                    <View key={feedback.id} style={styles.historyItem}>
                      <Text style={styles.historyStatus}>{feedback.status.replaceAll('_', ' ')}</Text>
                      {feedback.note ? <Text style={styles.planStatus}>{feedback.note}</Text> : null}
                    </View>
                  ))}
                </View>
                <Pressable accessibilityRole="button" style={styles.guidanceButton} onPress={handleLoadGuidance} disabled={guidanceLoading}>
                  <Text style={styles.guidanceButtonText}>{guidanceLoading ? 'Creating plan…' : guidance ? 'Refresh today’s plan' : 'Create today’s plan'}</Text>
                </Pressable>
              </View>
            ) : null}
            {activeTab === 'home' && !activeChild ? <View style={styles.profileEditor}>
              <WizardProgress step={childFormStep} />
              {childFormStep === 1 ? <><TextInput accessibilityLabel="Child name" autoCapitalize="words" maxLength={80} onChangeText={setChildName} placeholder="Child's name" style={styles.input} value={childName} /><TextInput accessibilityLabel="Child age" keyboardType="number-pad" maxLength={2} onChangeText={setChildAge} placeholder="Age (optional)" style={styles.input} value={childAge} /></> : null}
              {childFormStep === 2 ? <><TextInput accessibilityLabel="Child interests" maxLength={500} multiline onChangeText={setChildInterests} placeholder="What do they enjoy? (optional)" style={[styles.input, styles.multilineInput]} value={childInterests} /><TextInput accessibilityLabel="Child challenges" maxLength={500} multiline onChangeText={setChildChallenges} placeholder="A current challenge (optional)" style={[styles.input, styles.multilineInput]} value={childChallenges} /><TextInput accessibilityLabel="Child goals" maxLength={500} multiline onChangeText={setChildGoals} placeholder="What would you like support with? (optional)" style={[styles.input, styles.multilineInput]} value={childGoals} /></> : null}
              {childFormStep === 3 ? <View style={styles.confirmationBox}><Text style={styles.childListTitle}>Confirm {childName || 'child'}'s plan</Text><Text style={styles.planStatus}>{childAge ? `Age ${childAge}` : 'Age not added'}</Text><Text style={styles.planStatus}>{childGoals || childChallenges || 'No goals or challenges added yet.'}</Text></View> : null}
              <View style={styles.wizardActions}>{childFormStep > 1 ? <Pressable accessibilityRole="button" onPress={() => setChildFormStep((step) => step - 1)} style={styles.feedbackButton}><Text style={styles.feedbackButtonText}>Back</Text></Pressable> : null}{childFormStep < 3 ? <Pressable accessibilityRole="button" disabled={childFormStep === 1 && !childName.trim()} onPress={() => setChildFormStep((step) => step + 1)} style={styles.guidanceButton}><Text style={styles.guidanceButtonText}>Continue</Text></Pressable> : <Pressable accessibilityRole="button" style={styles.button} onPress={handleCreateChild} disabled={checking}><Text style={styles.buttonText}>{checking ? 'Saving…' : 'Create raising plan'}</Text></Pressable>}</View>
            </View> : null}
            {childMessage ? <Text style={styles.connection}>{childMessage}</Text> : null}
            <Pressable accessibilityRole="button" onPress={handleLogout}>
              <Text style={styles.secondaryAction}>Sign out</Text>
            </Pressable>
            <View style={styles.accountPrivacy}>
              <Text style={styles.safetyNote}>Privacy controls: deleting your account permanently removes your saved family data.</Text>
              <Pressable accessibilityRole="button" disabled={checking} onPress={handleDeleteAccount}>
                <Text style={styles.errorText}>{confirmingAccountDeletion ? 'Confirm: delete my account' : 'Delete my account'}</Text>
              </Pressable>
            </View>
          </>
        )}
        <Pressable accessibilityRole="button" onPress={handleCheckConnection} disabled={checking}>
          <Text style={styles.secondaryAction}>Check API connection</Text>
        </Pressable>
        <Text style={styles.connection}>{connection}</Text>
        <Text style={styles.support}>Talk to a human is always available.</Text>
            <View style={styles.tabBar}>
              {([['home', 'Home'], ['chat', 'Chat'], ['checkin', 'Check-in'], ['plan', 'Plan'], ['progress', 'Progress'], ['profile', 'Profile']] as const).map(([tab, label]) => <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: activeTab === tab }} onPress={() => setActiveTab(tab)} style={[styles.tabItem, activeTab === tab && styles.tabItemActive]}><Text style={[styles.tabLabel, activeTab === tab && styles.tabLabelActive]}>{label}</Text></Pressable>)}
            </View>
      </View>
      </ScrollView>
      <StatusBar style="dark" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    backgroundColor: '#F7F4EE',
    paddingHorizontal: 24,
    paddingVertical: 28,
  },
  content: {
    justifyContent: 'center',
    paddingTop: 28,
  },
  appHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  headerMark: {
    alignItems: 'center',
    backgroundColor: '#DDECE7',
    borderRadius: 18,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  headerMarkText: {
    color: '#234E52',
    fontSize: 20,
    fontWeight: '700',
  },
  screenTitle: {
    color: '#16383B',
    fontSize: 26,
    fontWeight: '700',
    lineHeight: 32,
  },
  screenBody: {
    color: '#4A5F61',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 16,
    marginTop: 6,
  },
  mark: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#234E52',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
  },
  markText: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '700',
  },
  eyebrow: {
    color: '#537276',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.8,
    marginBottom: 14,
  },
  title: {
    color: '#16383B',
    fontSize: 34,
    fontWeight: '700',
    lineHeight: 42,
    letterSpacing: -0.5,
  },
  body: {
    color: '#4A5F61',
    fontSize: 17,
    lineHeight: 26,
    marginTop: 18,
  },
  footer: {
    gap: 16,
    paddingVertical: 28,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  button: {
    alignItems: 'center',
    borderRadius: 14,
    backgroundColor: '#234E52',
    paddingVertical: 17,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderColor: '#D9E1DE',
    borderRadius: 12,
    borderWidth: 1,
    color: '#16383B',
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  secondaryAction: {
    color: '#234E52',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  stepTitle: {
    color: '#16383B',
    fontSize: 20,
    fontWeight: '700',
  },
  stepBody: {
    color: '#4A5F61',
    fontSize: 14,
    lineHeight: 20,
  },
  support: {
    color: '#537276',
    fontSize: 13,
    textAlign: 'center',
  },
  connection: {
    color: '#537276',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  childList: {
    backgroundColor: '#EEF3F1',
    borderRadius: 12,
    gap: 5,
    padding: 14,
  },
  childListTitle: {
    color: '#16383B',
    fontWeight: '700',
  },
  childName: {
    color: '#4A5F61',
  },
  planStatus: {
    color: '#4A5F61',
    fontSize: 14,
    lineHeight: 20,
  },
  progressCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#D9E1DE',
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 14,
  },
  progressHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  progressCount: {
    color: '#537276',
    fontSize: 13,
    fontWeight: '700',
  },
  progressComplete: {
    color: '#234E52',
    fontSize: 14,
  },
  progressPending: {
    color: '#758684',
    fontSize: 14,
  },
  sectionTitle: {
    color: '#16383B',
    fontSize: 17,
    fontWeight: '700',
  },
  multilineInput: {
    minHeight: 74,
    textAlignVertical: 'top',
  },
  childPicker: {
    gap: 8,
    marginTop: 4,
  },
  pickerLabel: {
    color: '#537276',
    fontSize: 13,
    fontWeight: '700',
  },
  childPickerButton: {
    borderColor: '#B7C9C5',
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  childPickerButtonActive: {
    backgroundColor: '#234E52',
    borderColor: '#234E52',
  },
  childPickerText: {
    color: '#234E52',
    fontWeight: '700',
  },
  childPickerTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  guidanceCard: {
    backgroundColor: '#E6F4FE',
    borderColor: '#B7D8E8',
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
    padding: 16,
  },
  guidanceContent: {
    gap: 6,
  },
  guidanceLabel: {
    color: '#537276',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    marginTop: 7,
  },
  guidanceButton: {
    alignItems: 'center',
    backgroundColor: '#234E52',
    borderRadius: 10,
    paddingVertical: 12,
  },
  guidanceButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  safetyNote: {
    color: '#537276',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },
  safetyCard: {
    backgroundColor: '#FFF0ED',
    borderColor: '#E3A39A',
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 14,
  },
  safetyUrgentText: {
    color: '#8A2925',
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 21,
  },
  safetyOpenButton: {
    alignItems: 'center',
    backgroundColor: '#A53737',
    borderRadius: 10,
    paddingVertical: 11,
  },
  safetyDismissButton: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#A53737',
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 10,
  },
  supportCard: {
    backgroundColor: '#EEF3F1',
    borderColor: '#B7C9C5',
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 14,
  },
  supportOpenButton: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#537276',
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 10,
  },
  privacyCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#D9E1DE',
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 14,
  },
  reminderCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#B7D8E8',
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  reminderOnButton: {
    alignItems: 'center',
    backgroundColor: '#234E52',
    borderRadius: 9,
    paddingVertical: 10,
  },
  reminderOffButton: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#537276',
    borderRadius: 9,
    borderWidth: 1,
    paddingVertical: 10,
  },
  reminderOptions: {
    gap: 7,
  },
  dayPicker: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  dayButton: {
    borderColor: '#537276',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  dayButtonActive: {
    backgroundColor: '#234E52',
    borderColor: '#234E52',
  },
  dayButtonText: {
    color: '#234E52',
    fontSize: 12,
    fontWeight: '700',
  },
  dayButtonTextActive: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  memoryCard: {
    backgroundColor: '#F3F0FF',
    borderColor: '#C9BEE8',
    borderRadius: 12,
    borderWidth: 1,
    gap: 9,
    padding: 14,
  },
  memoryCategories: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  memoryCategoryButton: {
    borderColor: '#537276',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  progressDashboard: {
    backgroundColor: '#F2F7E8',
    borderColor: '#B9CCA0',
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  progressMetrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metric: {
    backgroundColor: '#FFFFFF',
    borderRadius: 9,
    flexGrow: 1,
    minWidth: '45%',
    padding: 10,
  },
  metricNumber: {
    color: '#234E52',
    fontSize: 22,
    fontWeight: '700',
  },
  metricLabel: {
    color: '#4A5F61',
    fontSize: 12,
    lineHeight: 16,
  },
  errorText: {
    color: '#A53737',
    fontSize: 13,
    lineHeight: 18,
  },
  feedbackSection: {
    borderTopColor: '#B7D8E8',
    borderTopWidth: 1,
    gap: 8,
    paddingTop: 12,
  },
  reflectionInput: {
    backgroundColor: '#FFFFFF',
    minHeight: 78,
  },
  feedbackActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  profileEditor: {
    gap: 8,
    marginTop: 4,
  },
  confirmationBox: {
    backgroundColor: '#F7F4EE',
    borderColor: '#B7C9C5',
    borderRadius: 10,
    borderWidth: 1,
    gap: 5,
    padding: 12,
  },
  wizardProgress: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    marginBottom: 4,
  },
  wizardDot: {
    backgroundColor: '#D9E1DE',
    borderRadius: 4,
    height: 8,
    width: 28,
  },
  wizardDotActive: {
    backgroundColor: '#234E52',
  },
  wizardLabel: {
    color: '#537276',
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 4,
  },
  wizardActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  accountPrivacy: {
    borderTopColor: '#D9E1DE',
    borderTopWidth: 1,
    gap: 8,
    marginTop: 8,
    paddingTop: 12,
  },
  feedbackButton: {
    backgroundColor: '#FFFFFF',
    borderColor: '#537276',
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  feedbackButtonText: {
    color: '#234E52',
    fontSize: 13,
    fontWeight: '700',
  },
  historySection: {
    borderTopColor: '#B7D8E8',
    borderTopWidth: 1,
    gap: 8,
    paddingTop: 12,
  },
  historyItem: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    gap: 3,
    padding: 10,
  },
  historyStatus: {
    color: '#234E52',
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  chatCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#D9E1DE',
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
    padding: 16,
  },
  messageList: {
    gap: 10,
  },
  parentMessage: {
    alignSelf: 'flex-end',
    backgroundColor: '#234E52',
    borderRadius: 12,
    gap: 5,
    maxWidth: '92%',
    padding: 12,
  },
  coachMessage: {
    alignSelf: 'flex-start',
    backgroundColor: '#EEF3F1',
    borderRadius: 12,
    gap: 6,
    maxWidth: '96%',
    padding: 12,
  },
  parentMessageLabel: {
    color: '#D9E1DE',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  coachMessageLabel: {
    color: '#537276',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  parentMessageText: {
    color: '#FFFFFF',
    fontSize: 14,
    lineHeight: 20,
  },
  coachMessageText: {
    color: '#16383B',
    fontSize: 14,
    lineHeight: 20,
  },
  messageContext: {
    borderTopColor: '#B7C9C5',
    borderTopWidth: 1,
    gap: 3,
    marginTop: 4,
    paddingTop: 8,
  },
  messageContextLabel: {
    color: '#537276',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  messageContextText: {
    color: '#4A5F61',
    fontSize: 12,
    lineHeight: 17,
  },
  quickReplyRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickReply: {
    borderColor: '#537276',
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  quickReplyText: {
    color: '#234E52',
    fontSize: 12,
    fontWeight: '700',
  },
  chatInput: {
    minHeight: 82,
    textAlignVertical: 'top',
  },
  tabBar: {
    backgroundColor: '#FFFFFF',
    borderColor: '#D9E1DE',
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    justifyContent: 'space-between',
    marginTop: 18,
    padding: 6,
  },
  tabItem: {
    alignItems: 'center',
    borderRadius: 11,
    flexBasis: '31%',
    paddingHorizontal: 4,
    paddingVertical: 10,
  },
  tabItemActive: {
    backgroundColor: '#DDECE7',
  },
  tabLabel: {
    color: '#758684',
    fontSize: 11,
    fontWeight: '700',
  },
  tabLabelActive: {
    color: '#234E52',
  },
});
