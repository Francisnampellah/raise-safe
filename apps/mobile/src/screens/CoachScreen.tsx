import { useRef } from 'react';
import { Linking, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ArrowUp, ChatEmptyArt, CoachAvatar } from '../components/art';
import { ErrorBanner, KeyboardView, PillButton, Screen, TopBar } from '../components/ui';
import { Sheets } from './Sheets';
import { emergencyTelUrl } from '../lib/emergency';
import { c, F, shadow } from '../theme';
import { formatChatDate, type TranslationKey } from '../i18n';
import type { ChatAttachment } from '../lib/api';
import type { RaiseSafe } from '../state/useRaiseSafe';

/** Tappable first messages, so a stressed parent isn't left facing a blank box. */
const STARTERS: { label: TranslationKey; message: TranslationKey }[] = [
  { label: 'coach.starter.bedtime', message: 'coach.starter.bedtime.msg' },
  { label: 'coach.starter.tantrum', message: 'coach.starter.tantrum.msg' },
  { label: 'coach.starter.plan', message: 'coach.starter.plan.msg' },
  { label: 'coach.starter.feelings', message: 'coach.starter.feelings.msg' },
];

const bubbleIn ={ alignSelf: 'flex-end', maxWidth: '80%', paddingVertical: 14, paddingHorizontal: 18, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomLeftRadius: 24, borderBottomRightRadius: 6, backgroundColor: c.blue } as const;

function PlanCard({ plan, s }: { plan: Extract<ChatAttachment, { type: 'plan' }>['plan']; s: RaiseSafe }) {
  const tr = s.tr;
  const rows = [
    { label: tr('coach.focus'), value: plan.dailyFocus },
    { label: tr('coach.tryThis'), value: plan.activity },
    { label: tr('coach.youCouldSay'), value: plan.conversationStarter },
    { label: tr('coach.afterwards'), value: plan.reflection },
  ].filter((row) => row.value);
  return (
    <View style={{ gap: 10, padding: 16, borderRadius: 20, backgroundColor: c.butterSoft }}>
      <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 18, color: c.navy }}>{tr('plan.tab')}</Text>
      {plan.aimLine ? <Text style={{ fontFamily: F.fig7, fontSize: 13, color: c.brown }}>{plan.aimLine}</Text> : null}
      {rows.map((row) => (
        <View key={row.label} style={{ gap: 2 }}>
          <Text style={{ fontFamily: F.fig7, fontSize: 13, color: c.brown }}>{row.label}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.navy }}>{row.value}</Text>
        </View>
      ))}
      <Pressable accessibilityRole="button" onPress={() => { s.closeCoach(); s.goTab('plan'); }} style={{ alignSelf: 'flex-start', height: 40, paddingHorizontal: 16, borderRadius: 999, justifyContent: 'center', backgroundColor: c.yellow }}>
        <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.navy }}>{tr('coach.openInToday')}</Text>
      </Pressable>
    </View>
  );
}

type SavedKind = Extract<ChatAttachment, { type: 'saved' }>['kind'];

/** The coach quietly keeps these in the background. They are never shown as tags under a reply; only things the parent asked for are confirmed on screen. */
const QUIET_KINDS: SavedKind[] = ['memory', 'feedback', 'profile', 'behavior', 'milestone', 'checkin'];

function SavedChip({ kind, text, tr }: { kind: SavedKind; text: string; tr: RaiseSafe['tr'] }) {
  // Things the coach did on request (a child added, a reminder set, a message sent) arrive as full sentences.
  const full = kind === 'child' || kind === 'checkin' || kind === 'milestone' || kind === 'setting' || kind === 'support';
  return (
    <View style={{ alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: c.sky }}>
      <Text style={{ fontFamily: F.fig6, fontSize: 13, color: c.navy }}>{full ? text : tr(kind === 'memory' ? 'coach.saved.memory' : kind === 'profile' ? 'coach.saved.profile' : kind === 'behavior' ? 'coach.saved.behavior' : 'coach.saved.feedback', { text })}</Text>
    </View>
  );
}

/** The coach offered to look at another child. Tapping it switches; nothing changes until then. */
function SwitchChip({ name, childId, s }: { name: string; childId: string; s: RaiseSafe }) {
  const target = s.children.find((child) => child.id === childId);
  if (!target || target.id === s.activeChild?.id) return null;
  return (
    <Pressable accessibilityRole="button" onPress={() => s.selectChild(target)} style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 999, backgroundColor: c.blue }}>
      <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.white }}>{s.tr('coach.switchTo', { name })}</Text>
    </Pressable>
  );
}

function ProgressCard({ progress, tr }: { progress: Extract<ChatAttachment, { type: 'progress' }>['progress']; tr: RaiseSafe['tr'] }) {
  const stats = [
    { label: tr('coach.stats.activities'), value: progress.activityUpdates },
    { label: tr('coach.stats.completed'), value: progress.completedActivities },
    { label: tr('coach.stats.helpful'), value: progress.helpfulActivities },
    { label: tr('coach.stats.checkins'), value: progress.weeklyCheckIns },
    { label: tr('coach.stats.memories'), value: progress.savedMemories },
  ];
  return (
    <View style={{ gap: 10, padding: 16, borderRadius: 20, backgroundColor: c.sky }}>
      <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 18, color: c.navy }}>{tr('coach.progress')}</Text>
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
  const tr = s.tr;
  const near = s.draft.length >= 800;
  const canSend = s.draft.trim().length > 0 && !s.conversationSending;
  return (
    <View style={{ gap: 6, paddingHorizontal: 16, paddingBottom: 12 }}>
      <View style={[{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingVertical: 6, paddingLeft: 20, paddingRight: 6, borderRadius: 28, backgroundColor: c.white }, shadow.input]}>
        <TextInput
          accessibilityLabel={tr('coach.messageLabel')}
          editable={!s.conversationSending}
          maxLength={1000}
          multiline
          onChangeText={s.setDraft}
          placeholder={tr('coach.placeholder')}
          placeholderTextColor="#8A8478"
          value={s.draft}
          style={{ flex: 1, minWidth: 0, minHeight: 48, maxHeight: 120, paddingVertical: 12, fontFamily: F.fig4, fontSize: 16, color: c.navy, textAlignVertical: 'center' }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr('coach.sendLabel')}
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
          <Text style={{ fontFamily: F.fig4, fontSize: 12, color: c.gray }}>{tr('coach.notDiagnosis')}</Text>
          <Text style={{ fontFamily: F.fig7, fontSize: 12, color: c.brown }}>{s.draft.length} / 1000</Text>
        </View>
      ) : (
        <Text style={{ textAlign: 'center', fontFamily: F.fig4, fontSize: 12, color: c.gray }}>{tr('coach.notDiagnosis')}</Text>
      )}
    </View>
  );
}

export function CoachScreen({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  const child = s.activeChild;
  const list = useRef<ScrollViewInstance>(null);
  if (!child) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 36 }}>
        <ChatEmptyArt />
        <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 28, lineHeight: 32, color: c.navy, textAlign: 'center' }}>{tr('coach.noChild')}</Text>
        <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.gray, textAlign: 'center' }}>{tr('coach.noChildSub')}</Text>
        <PillButton label={tr('common.addChild')} align="stretch" style={{ alignSelf: 'stretch' }} onPress={() => s.openWizard('create')} />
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
            <Pressable accessibilityRole="button" accessibilityLabel={s.historyOpen ? tr('common.back') : tr('common.close')} onPress={s.historyOpen ? s.closeHistory : s.closeCoach} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: c.white }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.navy }}>{s.historyOpen ? tr('common.back') : tr('common.close')}</Text>
            </Pressable>
            {!s.historyOpen && s.messages.length > 0 ? (
              <Pressable accessibilityRole="button" accessibilityLabel={tr('coach.newChat')} disabled={s.conversationSending} onPress={() => void s.newChat()} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: c.white, opacity: s.conversationSending ? 0.5 : 1 }}>
                <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.blue }}>{tr('coach.newChat')}</Text>
              </Pressable>
            ) : null}
          </View>
        }
        right={
          <Pressable accessibilityRole="button" accessibilityLabel={tr('coach.urgent')} onPress={() => s.setSheet('urgent')} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: c.white }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.red }} />
            <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.red }}>{tr('coach.urgent')}</Text>
          </Pressable>
        }
      />
      {s.safetyMode ? (
        <View accessibilityRole="alert" style={{ gap: 12, marginTop: 12, marginHorizontal: 16, padding: 20, borderRadius: 28, backgroundColor: c.dangerBg }}>
          <Text style={{ fontFamily: F.fre6, fontSize: 20, lineHeight: 26, color: c.redDark }}>{tr('coach.safetyTitle')}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.redText }}>{tr('coach.safetySub')}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {emergencyTelUrl ? <PillButton label={tr('coach.callEmergency')} kind="danger" height={48} fontSize={15} flex={1} onPress={() => void Linking.openURL(emergencyTelUrl)} /> : null}
            <PillButton label={tr('coach.talkHuman')} kind="white" height={48} fontSize={15} flex={1} style={{ shadowOpacity: 0, elevation: 0 }} onPress={s.openSupport} />
          </View>
        </View>
      ) : null}

      {pastList ? (
        <ScrollView contentContainerStyle={{ gap: 10, padding: 16 }} style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 24, lineHeight: 28, color: c.navy }}>{tr('coach.pastChats')}</Text>
          {s.pastChats === null ? <Text style={{ fontFamily: F.fig4, fontSize: 14, color: c.gray }}>{tr('common.loading')}…</Text> : null}
          {s.pastChats?.length === 0 ? <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.gray }}>{tr('coach.noPast')}</Text> : null}
          {s.pastChats?.map((chat) => (
            <Pressable key={chat.id} accessibilityRole="button" accessibilityLabel={tr('coach.openChatFrom', { date: formatChatDate(chat.startedAt, s.language) })} onPress={() => void s.viewPastChat(chat)} style={[{ gap: 4, padding: 16, borderRadius: 20, backgroundColor: c.white }, shadow.card]}>
              <Text style={{ fontFamily: F.fig7, fontSize: 13, color: c.gray }}>{formatChatDate(chat.startedAt, s.language)} · {tr('coach.messages', { count: chat.messages })}</Text>
              <Text numberOfLines={2} style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.navy }}>{chat.preview || tr('coach.conversation')}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : empty ? (
        <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingVertical: 16, paddingHorizontal: 36 }}>
          <ChatEmptyArt />
          <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 28, lineHeight: 32, color: c.navy, textAlign: 'center' }}>{tr('coach.emptyTitle')}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22.5, color: c.gray, textAlign: 'center' }}>{tr('coach.emptySub', { name: child.name })}</Text>
          <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: 10, paddingTop: 4 }}>
            <Text style={{ fontFamily: F.fig6, fontSize: 14, color: c.gray }}>{tr('coach.starter.label')}</Text>
            <View accessibilityRole="menu" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
              {STARTERS.map((starter, index) => (
                <Pressable
                  key={starter.label}
                  accessibilityRole="button"
                  disabled={s.conversationSending}
                  onPress={() => void s.sendMessage(tr(starter.message, { name: child.name }))}
                  style={{ height: 44, paddingHorizontal: 18, borderRadius: 999, justifyContent: 'center', backgroundColor: index % 2 === 0 ? c.sky : c.butter, opacity: s.conversationSending ? 0.5 : 1 }}
                >
                  <Text style={{ fontFamily: F.fig6, fontSize: 14, color: c.navy }}>{tr(starter.label)}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <Pressable accessibilityRole="button" onPress={() => void s.openHistory()} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.blue }}>{tr('coach.pastChats')}</Text>
          </Pressable>
        </ScrollView>
      ) : (
        <ScrollView
          ref={list}
          accessibilityLiveRegion="polite"
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          contentContainerStyle={{ gap: 16, paddingVertical: 18, paddingHorizontal: 16 }}
          style={{ flex: 1 }}
        >
          {s.conversationLoading ? <Text style={{ alignSelf: 'center', fontFamily: F.fig6, fontSize: 13, color: c.gray }}>{tr('coach.loadingConversation')}</Text> : <Text style={{ alignSelf: 'center', fontFamily: F.fig6, fontSize: 13, color: c.gray }}>{viewing ? tr('coach.pastChat', { date: formatChatDate(viewing.chat.startedAt, s.language) }) : tr('common.today')}</Text>}
          {shown.map((m) =>
            m.role === 'parent' ? (
              <View key={m.id} style={{ alignSelf: 'flex-end', maxWidth: '86%', gap: 6 }}>
                <View style={[bubbleIn, { maxWidth: '100%' }]}>
                  <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 23, color: c.white }}>{m.content}</Text>
                </View>
                {m.pending ? <Text accessibilityLiveRegion="polite" style={{ alignSelf: 'flex-end', fontFamily: F.fig5, fontSize: 13, lineHeight: 18, color: c.gray }}>{tr('coach.pending')}</Text> : null}
              </View>
            ) : (
              <View key={m.id} style={{ alignSelf: 'flex-start', flexDirection: 'row', gap: 10, maxWidth: '90%' }}>
                <View style={{ marginTop: 4 }}><CoachAvatar mood={m.source === 'Safety escalation protocol' ? 'serious' : 'happy'} /></View>
                <View style={[{ flexShrink: 1, gap: 12, paddingVertical: 16, paddingHorizontal: 18, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomRightRadius: 24, borderBottomLeftRadius: 6, backgroundColor: c.white }, shadow.card]}>
                  <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.navy }}>{m.content}</Text>
                  {(m.attachments ?? []).map((a, index) => (a.type === 'plan' ? <PlanCard key={index} plan={a.plan} s={s} /> : a.type === 'progress' ? <ProgressCard key={index} progress={a.progress} tr={tr} /> : a.type === 'switch_child' ? <SwitchChip key={index} name={a.name} childId={a.childId} s={s} /> : QUIET_KINDS.includes(a.kind) ? null : <SavedChip key={index} kind={a.kind} text={a.text} tr={tr} />))}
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
                <Text style={{ marginLeft: 6, fontFamily: F.fig4, fontSize: 14, color: c.gray }}>{tr('coach.thinking')}</Text>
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
