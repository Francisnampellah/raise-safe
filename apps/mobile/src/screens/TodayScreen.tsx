import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ChatTileArt, CheckIcon, HomeHeroArt, HomeNoChildArt, MoonTileArt, PlanEmptyArt, PlanLoadingArt, ProgressRing, SunCorner } from '../components/art';
import { ErrorBanner, FieldLabel, KeyboardView, LoadingDots, OptionPill, PillButton, SegTabs, SkeletonCard } from '../components/ui';
import { c, F, shadow, type as t } from '../theme';
import type { RaiseSafe } from '../state/useRaiseSafe';
import type { ActivityFeedbackStatus } from '../lib/api';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
};

const dayLabel = (iso: string) => {
  const then = new Date(iso);
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((start(new Date()) - start(then)) / 86_400_000);
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return WEEKDAYS[then.getDay()];
  return then.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

const statusLabel: Record<ActivityFeedbackStatus, string> = { completed: 'Completed', skipped: 'Skipped', helpful: 'Helpful', not_a_fit: 'Not a fit' };
const statusColor: Record<ActivityFeedbackStatus, { color: string; font: string }> = {
  completed: { color: c.blue, font: F.fig7 },
  helpful: { color: c.brown, font: F.fig7 },
  skipped: { color: c.gray, font: F.fig6 },
  not_a_fit: { color: c.gray, font: F.fig6 },
};

function SetupCard({ done, title, subtitle, onPress }: { done: number; title: string; subtitle: string; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: 16, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 22, backgroundColor: c.white }, shadow.card]}>
      <ProgressRing done={done} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: F.fig7, fontSize: 15, color: c.navy }}>{title}</Text>
        <Text style={{ fontFamily: F.fig4, fontSize: 13, color: c.gray }}>{subtitle}</Text>
      </View>
      {onPress ? <Text style={{ fontSize: 20, color: c.blue }}>›</Text> : null}
    </Pressable>
  );
}

function Hero({ name, onPlan, hasPlan }: { name: string; onPlan: () => void; hasPlan: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPlan} style={{ height: 268, marginHorizontal: 16, padding: 22, justifyContent: 'flex-end', gap: 14, borderRadius: 32, backgroundColor: c.blue, overflow: 'hidden' }}>
      <HomeHeroArt />
      <View style={{ gap: 6 }}>
        <Text style={[t.eyebrow, { color: c.yellowSoft }]}>Today’s plan</Text>
        <Text style={{ fontFamily: F.fre6, fontSize: 24, lineHeight: 27.6, color: c.white }}>A small plan, made for {name}</Text>
      </View>
      <View style={{ alignSelf: 'flex-start', height: 48, paddingHorizontal: 22, borderRadius: 999, justifyContent: 'center', backgroundColor: c.yellow }}>
        <Text style={{ fontFamily: F.fig7, fontSize: 16, color: c.navy }}>{hasPlan ? 'See today’s plan' : 'Make today’s plan'}</Text>
      </View>
    </Pressable>
  );
}

function Tile({ bg, title, subtitle, art, onPress }: { bg: string; title: string; subtitle: string; art: React.ReactNode; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flex: 1, gap: 10, padding: 16, borderRadius: 26, backgroundColor: bg }}>
      {art}
      <Text style={{ fontFamily: F.fre6, fontSize: 18, color: c.navy }}>{title}</Text>
      <Text style={{ fontFamily: F.fig4, fontSize: 13, lineHeight: 17.5, color: c.body }}>{subtitle}</Text>
    </Pressable>
  );
}

function Overview({ s }: { s: RaiseSafe }) {
  const child = s.activeChild;
  if (!child) {
    return (
      <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
        <View style={{ gap: 2, paddingTop: 14, paddingHorizontal: 24, paddingBottom: 16 }}>
          <Text style={{ fontFamily: F.fig5, fontSize: 15, color: c.gray }}>Welcome</Text>
          <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 32, lineHeight: 35.2, color: c.navy }}>Today, one small step.</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => s.openWizard('create')} style={{ height: 330, marginHorizontal: 16, padding: 22, justifyContent: 'flex-end', gap: 12, borderRadius: 32, backgroundColor: c.blue, overflow: 'hidden' }}>
          <HomeNoChildArt />
          <Text style={{ fontFamily: F.fre6, fontSize: 24, lineHeight: 27.6, color: c.white }}>Start your first raising plan</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 21, color: c.skyPale }}>Add your child — it takes about two minutes.</Text>
          <View style={{ alignSelf: 'flex-start', height: 48, paddingHorizontal: 22, borderRadius: 999, justifyContent: 'center', backgroundColor: c.yellow }}>
            <Text style={{ fontFamily: F.fig7, fontSize: 16, color: c.navy }}>Add a child</Text>
          </View>
        </Pressable>
        <View style={{ height: 14 }} />
        <SetupCard done={1} title="Account created" subtitle="Next: add a child, then a goal" />
      </ScrollView>
    );
  }

  const hasGoal = !!(child.goals || child.challenges);
  const done = hasGoal ? 3 : 2;
  const weekday = s.reminder?.enabled ? WEEKDAYS[s.reminder.weekday] : null;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
      <View style={{ gap: 2, paddingTop: 14, paddingHorizontal: 24, paddingBottom: 16 }}>
        <Text style={{ fontFamily: F.fig5, fontSize: 15, color: c.gray }}>{greeting()}</Text>
        <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 32, lineHeight: 35.2, color: c.navy }}>Let’s take one small step together.</Text>
      </View>
      <Hero name={child.name} hasPlan={!!s.guidance} onPlan={() => s.setTodayView('plan')} />
      <View style={{ flexDirection: 'row', gap: 12, paddingTop: 14, paddingHorizontal: 16 }}>
        <Tile bg={c.butter} title="Talk it through" subtitle={`Your coach remembers ${child.name}`} art={<ChatTileArt />} onPress={() => s.goTab('coach')} />
        <Tile bg={c.sky} title="Weekly check-in" subtitle={weekday ? `${weekday} · about 2 minutes` : 'About 2 minutes'} art={<MoonTileArt />} onPress={() => { s.setReflectView('checkin'); s.goTab('reflect'); }} />
      </View>
      {!hasGoal ? (
        <View style={{ marginTop: 12 }}>
          <SetupCard done={done} title={`Add a goal for ${child.name}`} subtitle="So coaching fits better" onPress={() => s.openWizard('edit', 2)} />
        </View>
      ) : null}
    </ScrollView>
  );
}

function PlanBody({ s }: { s: RaiseSafe }) {
  const child = s.activeChild;
  if (!child) return null;
  const g = s.guidance;

  return (
    <KeyboardView>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 16 }}>
      {s.guidanceLoading ? (
        <>
          <View accessibilityLiveRegion="polite" style={{ alignItems: 'center', gap: 14, paddingTop: 40, paddingHorizontal: 32, paddingBottom: 24 }}>
            <PlanLoadingArt />
            <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 26, lineHeight: 30, color: c.navy, textAlign: 'center' }}>Making {child.name}’s plan…</Text>
            <Text style={{ ...t.body, textAlign: 'center' }}>Reading their profile and your latest feedback.</Text>
          </View>
          <View style={{ gap: 12, paddingHorizontal: 16 }}>
            <SkeletonCard accent={c.butter} short={70} />
            <SkeletonCard accent={c.sky} short={55} />
          </View>
        </>
      ) : !g ? (
        <>
          <View style={{ alignItems: 'center', gap: 16, paddingTop: 36, paddingHorizontal: 32 }}>
            <PlanEmptyArt />
            <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 28, lineHeight: 32, color: c.navy, textAlign: 'center' }}>No plan yet today</Text>
            <Text style={{ ...t.body, textAlign: 'center' }}>Build a short, thoughtful plan for {child.name} when you’re ready — no rush.</Text>
            <PillButton label="Create today’s plan" align="stretch" style={{ alignSelf: 'stretch' }} onPress={s.makePlan} />
          </View>
          {s.guidanceError ? <View style={{ paddingTop: 16, paddingHorizontal: 16 }}><ErrorBanner title="We couldn’t make a plan." message={s.guidanceError} onRetry={s.makePlan} /></View> : null}
          <Text style={{ paddingTop: 22, paddingHorizontal: 32, fontFamily: F.fig4, fontSize: 14, lineHeight: 21, color: c.gray, textAlign: 'center' }}>Your feedback shapes tomorrow’s plan. It is never used for scoring.</Text>
        </>
      ) : (
        <View style={{ gap: 12, paddingTop: 16, paddingHorizontal: 16 }}>
          <View style={{ minHeight: 190, gap: 8, padding: 22, borderRadius: 32, backgroundColor: c.blue, overflow: 'hidden' }}>
            <SunCorner />
            <Text style={[t.eyebrow, { color: c.yellowSoft }]}>Today’s focus</Text>
            <Text style={{ maxWidth: 230, fontFamily: F.fre6, fontSize: 24, lineHeight: 28.8, color: c.white }}>{g.dailyFocus}</Text>
            <View style={{ flex: 1, minHeight: 12 }} />
            <PillButton label="Refresh today’s plan" kind="glass" height={44} fontSize={14} align="flex-start" onPress={s.makePlan} />
          </View>
          <View style={{ gap: 6, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 26, backgroundColor: c.butter }}>
            <Text style={[t.eyebrow, { color: c.brown }]}>Try together</Text>
            <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.navy }}>{g.activity}</Text>
          </View>
          <View style={{ gap: 6, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 26, backgroundColor: c.sky }}>
            <Text style={[t.eyebrow, { color: c.blueDark }]}>Try asking</Text>
            <Text style={{ fontFamily: F.fre5, fontSize: 20, lineHeight: 26, color: c.navy }}>“{g.conversationStarter}”</Text>
          </View>
          <View style={[{ gap: 6, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 26, backgroundColor: c.white }, shadow.card]}>
            <Text style={[t.eyebrow, { color: c.gray }]}>Afterwards, notice</Text>
            <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.navy }}>{g.reflection}</Text>
          </View>
          <Text style={{ paddingHorizontal: 8, fontFamily: F.fig4, fontSize: 13, lineHeight: 19, color: c.gray }}>{g.safetyNote || 'Practical coaching, not diagnosis or emergency support.'}</Text>

          <View style={[{ gap: 14, padding: 20, borderRadius: 28, backgroundColor: c.white }, shadow.card]}>
            <Text style={{ fontFamily: F.fre6, fontSize: 20, color: c.navy }}>How did it go?</Text>
            <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(['completed', 'skipped', 'helpful', 'not_a_fit'] as const).map((status) => (
                <View key={status} style={{ width: '48.5%' }}>
                  <OptionPill label={statusLabel[status]} selected={s.feedbackStatus === status} outlined role="radio" height={48} fontSize={15} disabled={s.feedbackSending} onPress={() => void s.sendFeedback(status)} />
                </View>
              ))}
            </View>
            <FieldLabel optional>Add a note</FieldLabel>
            <TextInput
              accessibilityLabel="Add a note, optional"
              maxLength={500}
              multiline
              onChangeText={s.setFeedbackNote}
              placeholder="Anything worth remembering?"
              placeholderTextColor="#8A8478"
              textAlignVertical="top"
              value={s.feedbackNote}
              style={{ minHeight: 70, borderRadius: 18, borderWidth: 1.5, borderColor: c.outline, paddingHorizontal: 16, paddingVertical: 12, fontFamily: F.fig4, fontSize: 15, color: c.navy }}
            />
            {s.feedbackSaved ? (
              <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 18, backgroundColor: c.navy }}>
                <CheckIcon />
                <Text style={{ fontFamily: F.fig6, fontSize: 15, color: c.white }}>Saved — thank you.</Text>
              </View>
            ) : null}
            {s.feedbackError ? <Text accessibilityRole="alert" style={{ fontFamily: F.fig6, fontSize: 14, color: c.red }}>{s.feedbackError}</Text> : null}
          </View>

          <View style={[{ paddingVertical: 6, paddingHorizontal: 20, borderRadius: 26, backgroundColor: c.white }, shadow.card]}>
            <Text style={[t.eyebrow, { color: c.gray, paddingTop: 12, paddingBottom: 4 }]}>Recent updates</Text>
            {s.feedbackLoading ? <View style={{ paddingVertical: 12 }}><LoadingDots label="Loading updates" /></View> : null}
            {!s.feedbackLoading && s.feedback.length === 0 ? <Text style={{ paddingVertical: 12, fontFamily: F.fig4, fontSize: 14, color: c.gray }}>No updates yet. They stay private and are never scored.</Text> : null}
            {s.feedback.slice(0, 3).map((item, index, all) => (
              <View key={item.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: index < all.length - 1 ? 1 : 0, borderBottomColor: c.line }}>
                <Text style={{ fontFamily: F.fig4, fontSize: 15, color: c.navy }}>{dayLabel(item.createdAt)}</Text>
                <Text style={{ fontFamily: statusColor[item.status].font, fontSize: 15, color: statusColor[item.status].color }}>{statusLabel[item.status]}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </ScrollView>
    </KeyboardView>
  );
}

export function TodayScreen({ s }: { s: RaiseSafe }) {
  if (s.todayView === 'plan' && s.activeChild) {
    return (
      <View style={{ flex: 1 }}>
        <SegTabs options={[{ id: 'overview', label: 'Overview' }, { id: 'plan', label: 'Today’s plan' }]} value="plan" onChange={s.setTodayView} />
        <PlanBody s={s} />
      </View>
    );
  }
  return <Overview s={s} />;
}
