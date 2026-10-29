import { useRef } from 'react';
import { Linking, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ArrowUp, ChatEmptyArt, CoachAvatar } from '../components/art';
import { ErrorBanner, KeyboardView, PillButton, Screen, TopBar } from '../components/ui';
import { Sheets } from './Sheets';
import { emergencyTelUrl } from '../lib/emergency';
import { c, F, shadow } from '../theme';
import type { ChatAttachment } from '../lib/api';
import type { RaiseSafe } from '../state/useRaiseSafe';

const bubbleIn = { alignSelf: 'flex-end', maxWidth: '80%', paddingVertical: 14, paddingHorizontal: 18, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomLeftRadius: 24, borderBottomRightRadius: 6, backgroundColor: c.blue } as const;

function PlanCard({ plan, s }: { plan: Extract<ChatAttachment, { type: 'plan' }>['plan']; s: RaiseSafe }) {
  const rows = [
    { label: 'Focus', value: plan.dailyFocus },
    { label: 'Try this', value: plan.activity },
    { label: 'You could say', value: plan.conversationStarter },
    { label: 'Afterwards', value: plan.reflection },
  ].filter((row) => row.value);
  return (
    <View style={{ gap: 10, padding: 16, borderRadius: 20, backgroundColor: c.butterSoft }}>
      <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 18, color: c.navy }}>Today’s plan</Text>
      {rows.map((row) => (
        <View key={row.label} style={{ gap: 2 }}>
          <Text style={{ fontFamily: F.fig7, fontSize: 13, color: c.brown }}>{row.label}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.navy }}>{row.value}</Text>
        </View>
      ))}
      <Pressable accessibilityRole="button" onPress={() => { s.closeCoach(); s.goTab('today'); s.setTodayView('plan'); }} style={{ alignSelf: 'flex-start', height: 40, paddingHorizontal: 16, borderRadius: 999, justifyContent: 'center', backgroundColor: c.yellow }}>
        <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.navy }}>Open in Today</Text>
      </Pressable>
    </View>
  );
}

function SavedChip({ kind, text }: { kind: 'memory' | 'feedback' | 'profile' | 'behavior'; text: string }) {
  return (
    <View style={{ alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: c.sky }}>
      <Text style={{ fontFamily: F.fig6, fontSize: 13, color: c.navy }}>{kind === 'memory' ? `Remembered: ${text}` : kind === 'profile' ? `Updated ${text}` : kind === 'behavior' ? `Tracking ${text}` : `Noted: ${text}`}</Text>
    </View>
  );
}

function ProgressCard({ progress }: { progress: Extract<ChatAttachment, { type: 'progress' }>['progress'] }) {
  const stats = [
    { label: 'Activities', value: progress.activityUpdates },
    { label: 'Completed', value: progress.completedActivities },
    { label: 'Helpful', value: progress.helpfulActivities },
    { label: 'Check-ins', value: progress.weeklyCheckIns },
    { label: 'Memories', value: progress.savedMemories },
  ];
  return (
    <View style={{ gap: 10, padding: 16, borderRadius: 20, backgroundColor: c.sky }}>
      <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 18, color: c.navy }}>Your progress</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {stats.map((stat) => (
          <View key={stat.label} style={{ minWidth: 88, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, backgroundColor: c.white }}>
            <Text style={{ fontFamily: F.fre6, fontSize: 22, color: c.navy }}>{stat.value}</Text>
            <Text style={{ fontFamily: F.fig6, fontSize: 12, color: c.gray }}>{stat.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Composer({ s }: { s: RaiseSafe }) {
  const near = s.draft.length >= 800;
  const canSend = s.draft.trim().length > 0 && !s.conversationSending;
  return (
    <View style={{ gap: 6, paddingHorizontal: 16, paddingBottom: 12 }}>
      <View style={[{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingVertical: 6, paddingLeft: 20, paddingRight: 6, borderRadius: 28, backgroundColor: c.white }, shadow.input]}>
        <TextInput
          accessibilityLabel="Message"
          editable={!s.conversationSending}
          maxLength={1000}
          multiline
          onChangeText={s.setDraft}
          placeholder="What would you like support with?"
          placeholderTextColor="#8A8478"
          value={s.draft}
          style={{ flex: 1, minWidth: 0, minHeight: 48, maxHeight: 120, paddingVertical: 12, fontFamily: F.fig4, fontSize: 16, color: c.navy, textAlignVertical: 'center' }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send message"
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          onPress={() => void s.sendMessage()}
          style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: canSend ? c.yellow : c.track }}
        >
          <ArrowUp color={canSend ? c.navy : c.disabledText} />
        </Pressable>
      </View>
      {near ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8 }}>
          <Text style={{ fontFamily: F.fig4, fontSize: 12, color: c.gray }}>Not diagnosis or emergency support.</Text>
          <Text style={{ fontFamily: F.fig7, fontSize: 12, color: c.brown }}>{s.draft.length} / 1000</Text>
        </View>
      ) : (
        <Text style={{ textAlign: 'center', fontFamily: F.fig4, fontSize: 12, color: c.gray }}>Practical coaching, not diagnosis or emergency support.</Text>
      )}
    </View>
  );
}

export function CoachScreen({ s }: { s: RaiseSafe }) {
  const child = s.activeChild;
  const list = useRef<ScrollView>(null);
  if (!child) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 36 }}>
        <ChatEmptyArt />
        <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 28, lineHeight: 32, color: c.navy, textAlign: 'center' }}>Add a child to start talking</Text>
        <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.gray, textAlign: 'center' }}>Your coach uses only the profile you save.</Text>
        <PillButton label="Add a child" align="stretch" style={{ alignSelf: 'stretch' }} onPress={() => s.openWizard('create')} />
      </View>
    );
  }

  const viewing = s.viewedChat;
  const shown = viewing ? viewing.messages : s.messages;
  const empty = !viewing && !s.conversationLoading && s.messages.length === 0;
  const pastList = s.historyOpen && !viewing;

  return (
    <KeyboardView>
      <TopBar
        left={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={s.historyOpen ? 'Back' : 'Close coach'} onPress={s.historyOpen ? s.closeHistory : s.closeCoach} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: c.white }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.navy }}>{s.historyOpen ? 'Back' : 'Close'}</Text>
            </Pressable>
            {!s.historyOpen && s.messages.length > 0 ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Start a new chat" disabled={s.conversationSending} onPress={() => void s.newChat()} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: c.white, opacity: s.conversationSending ? 0.5 : 1 }}>
                <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.blue }}>New chat</Text>
              </Pressable>
            ) : null}
          </View>
        }
        right={
          <Pressable accessibilityRole="button" accessibilityLabel="Urgent help" onPress={() => s.setSheet('urgent')} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: c.white }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.red }} />
            <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.red }}>Urgent help</Text>
          </Pressable>
        }
      />
      {s.safetyMode ? (
        <View accessibilityRole="alert" style={{ gap: 12, marginTop: 12, marginHorizontal: 16, padding: 20, borderRadius: 28, backgroundColor: c.dangerBg }}>
          <Text style={{ fontFamily: F.fre6, fontSize: 20, lineHeight: 26, color: c.redDark }}>If anyone may be in immediate danger, call your local emergency number now.</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.redText }}>Raise Safe isn’t an emergency service, but a person can help you right away.</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {emergencyTelUrl ? <PillButton label="Call emergency" kind="danger" height={48} fontSize={15} flex={1} onPress={() => void Linking.openURL(emergencyTelUrl)} /> : null}
            <PillButton label="Talk to a human" kind="white" height={48} fontSize={15} flex={1} style={{ shadowOpacity: 0, elevation: 0 }} onPress={s.openSupport} />
          </View>
        </View>
      ) : null}

      {pastList ? (
        <ScrollView contentContainerStyle={{ gap: 10, padding: 16 }} style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 24, lineHeight: 28, color: c.navy }}>Past chats</Text>
          {s.pastChats === null ? <Text style={{ fontFamily: F.fig4, fontSize: 14, color: c.gray }}>Loading…</Text> : null}
          {s.pastChats?.length === 0 ? <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.gray }}>Nothing here yet. Chats you finish or start over from are kept here, and your coach still remembers them.</Text> : null}
          {s.pastChats?.map((chat) => (
            <Pressable key={chat.id} accessibilityRole="button" accessibilityLabel={`Open chat from ${new Date(chat.startedAt).toLocaleDateString()}`} onPress={() => void s.viewPastChat(chat)} style={[{ gap: 4, padding: 16, borderRadius: 20, backgroundColor: c.white }, shadow.card]}>
              <Text style={{ fontFamily: F.fig7, fontSize: 13, color: c.gray }}>{new Date(chat.startedAt).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · {chat.messages} messages</Text>
              <Text numberOfLines={2} style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.navy }}>{chat.preview || 'Conversation'}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : empty ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 36 }}>
          <ChatEmptyArt />
          <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 28, lineHeight: 32, color: c.navy, textAlign: 'center' }}>What feels most present today?</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22.5, color: c.gray, textAlign: 'center' }}>Tell me what’s going on. I’ll reply to what you share, using {child.name}’s saved profile and what you’ve told me before. Messages are processed by Google Gemini.</Text>
          <Pressable accessibilityRole="button" onPress={() => void s.openHistory()} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.blue }}>Past chats</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          ref={list}
          accessibilityLiveRegion="polite"
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          contentContainerStyle={{ gap: 16, paddingVertical: 18, paddingHorizontal: 16 }}
          style={{ flex: 1 }}
        >
          {s.conversationLoading ? <Text style={{ alignSelf: 'center', fontFamily: F.fig6, fontSize: 13, color: c.gray }}>Loading your private conversation…</Text> : <Text style={{ alignSelf: 'center', fontFamily: F.fig6, fontSize: 13, color: c.gray }}>{viewing ? `Past chat · ${new Date(viewing.chat.startedAt).toLocaleDateString()}` : 'Today'}</Text>}
          {shown.map((m) =>
            m.role === 'parent' ? (
              <View key={m.id} style={bubbleIn}>
                <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 23, color: c.white }}>{m.content}</Text>
              </View>
            ) : (
              <View key={m.id} style={{ alignSelf: 'flex-start', flexDirection: 'row', gap: 10, maxWidth: '90%' }}>
                <View style={{ marginTop: 4 }}><CoachAvatar mood={m.source === 'Safety escalation protocol' ? 'serious' : 'happy'} /></View>
                <View style={[{ flexShrink: 1, gap: 12, paddingVertical: 16, paddingHorizontal: 18, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomRightRadius: 24, borderBottomLeftRadius: 6, backgroundColor: c.white }, shadow.card]}>
                  <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.navy }}>{m.content}</Text>
                  {(m.attachments ?? []).map((a, index) => (a.type === 'plan' ? <PlanCard key={index} plan={a.plan} s={s} /> : a.type === 'progress' ? <ProgressCard key={index} progress={a.progress} /> : <SavedChip key={index} kind={a.kind} text={a.text} />))}
                </View>
              </View>
            ),
          )}
          {s.conversationSending ? (
            <View accessibilityLiveRegion="polite" style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <CoachAvatar mood="thinking" />
              <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 40, paddingHorizontal: 16, borderRadius: 999, backgroundColor: c.white }, shadow.card]}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.blue }} />
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.hill }} />
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.skyDotLight }} />
                <Text style={{ marginLeft: 6, fontFamily: F.fig4, fontSize: 14, color: c.gray }}>Thinking…</Text>
              </View>
            </View>
          ) : null}
        </ScrollView>
      )}

      {s.conversationError ? <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}><ErrorBanner title={s.conversationError} /></View> : null}

      {pastList || viewing ? null : <Composer s={s} />}
    </KeyboardView>
  );
}

/** The coach opens as a full-screen modal over the app rather than as a tab. */
export function CoachModal({ s }: { s: RaiseSafe }) {
  return (
    <Modal visible={s.coachOpen} animationType="slide" onRequestClose={s.closeCoach} statusBarTranslucent>
      <SafeAreaProvider>
        <Screen edges={['left', 'right', 'bottom']}>
          <CoachScreen s={s} />
        </Screen>
        {/* Sheets must live inside the modal to stack above it. */}
        <Sheets s={s} />
      </SafeAreaProvider>
    </Modal>
  );
}
