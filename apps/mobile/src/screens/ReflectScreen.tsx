import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { MoonHeroArt, ProgressEmptyArt, SproutArt } from '../components/art';
import { WeeklyChart, type WeekBucket } from '../components/WeeklyChart';
import { ErrorBanner, KeyboardView, LoadingDots, OptionPill, PillButton, SegTabs } from '../components/ui';
import { c, F, shadow, type as t } from '../theme';
import type { RaiseSafe } from '../state/useRaiseSafe';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
const HOURS = [{ label: '8 AM', hour: 8 }, { label: '1 PM', hour: 13 }, { label: '6 PM', hour: 18 }];
const hourLabel = (hour: number) => `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 ? 'AM' : 'PM'}`;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function Switch({ on, onChange, labelledBy, disabled }: { on: boolean; onChange: () => void; labelledBy: string; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabelledBy={labelledBy}
      accessibilityState={{ checked: on, disabled: !!disabled }}
      disabled={disabled}
      onPress={onChange}
      style={{ width: 60, height: 36, padding: 4, borderRadius: 999, backgroundColor: on ? c.blue : c.handle, justifyContent: 'center', alignItems: on ? 'flex-end' : 'flex-start' }}
    >
      <View style={[{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.white }, !on && { shadowColor: c.navy, shadowOpacity: 0.2, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 2 }]} />
    </Pressable>
  );
}

function StepDots({ step }: { step: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {[1, 2, 3].map((n) => (
        <View key={n} style={{ width: n === step ? 24 : 8, height: 8, borderRadius: 999, backgroundColor: n <= step ? c.blue : c.skyDot }} />
      ))}
    </View>
  );
}

function Area({ label, size, rows, value, onChange, placeholder }: { label: string; size: number; rows: number; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <View style={{ gap: 14 }}>
      <Text style={{ fontFamily: F.fre6, fontSize: size, color: c.navy }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        maxLength={500}
        multiline
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#8A8478"
        textAlignVertical="top"
        value={value}
        style={{ minHeight: 28 + rows * 22, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 14, fontFamily: F.fig4, fontSize: 16, color: c.navy, backgroundColor: c.white }}
      />
    </View>
  );
}

function CheckIn({ s }: { s: RaiseSafe }) {
  const step = s.reflectStep;
  const rem = s.reminder;
  const on = !!rem?.enabled;
  return (
    <KeyboardView>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingTop: 16, paddingHorizontal: 16, paddingBottom: 16 }}>
        {step === 1 ? (
          <View style={{ minHeight: 150, gap: 6, padding: 22, borderRadius: 32, backgroundColor: c.navy, overflow: 'hidden' }}>
            <MoonHeroArt />
            <Text style={[t.eyebrow, { color: c.yellowSoft }]}>This week</Text>
            <Text accessibilityRole="header" style={{ maxWidth: 220, fontFamily: F.fre6, fontSize: 28, lineHeight: 31.4, color: c.white }}>Take a quiet minute to look back.</Text>
          </View>
        ) : null}

        <View style={[{ gap: 14, padding: on ? 18 : 16, paddingHorizontal: 18, borderRadius: on ? 26 : 24, backgroundColor: c.white }, shadow.card]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text nativeID="reminder-label" style={{ fontFamily: F.fig7, fontSize: 15, color: c.navy }}>Weekly email reminder</Text>
              <Text style={{ fontFamily: F.fig4, fontSize: 13, color: c.gray }}>
                {on && rem ? `${WEEKDAYS[rem.weekday]} at ${hourLabel(rem.hour)} · saves automatically` : 'Off — a gentle nudge, if you’d like one'}
              </Text>
            </View>
            {rem ? <Switch on={on} labelledBy="reminder-label" disabled={s.reminderSaving} onChange={() => void s.saveReminder({ ...rem, enabled: !rem.enabled })} /> : <LoadingDots label="Loading reminder" />}
          </View>
          {on && rem ? (
            <>
              <View accessibilityLabel="Day" style={{ flexDirection: 'row', gap: 4 }}>
                {DAYS.map((day, index) => (
                  <View key={day} style={{ flex: 1 }}>
                    <OptionPill label={day} selected={rem.weekday === index} fontSize={13} px={0} disabled={s.reminderSaving} onPress={() => void s.saveReminder({ ...rem, weekday: index })} />
                  </View>
                ))}
              </View>
              <View accessibilityLabel="Time" style={{ flexDirection: 'row', gap: 8 }}>
                {HOURS.map(({ label, hour }) => (
                  <View key={hour} style={{ flex: 1 }}>
                    <OptionPill label={label} selected={rem.hour === hour} disabled={s.reminderSaving} onPress={() => void s.saveReminder({ ...rem, hour })} />
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </View>

        <View style={{ gap: 14, padding: 20, borderRadius: 28, backgroundColor: c.sky }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontFamily: F.fig7, fontSize: 13, color: c.blueDark }}>Step {step} of 3</Text>
            <StepDots step={step} />
          </View>
          {step === 1 ? <Area label="What went well?" size={24} rows={4} value={s.wins} onChange={s.setWins} placeholder="A moment, big or small, from this week" /> : null}
          {step === 2 ? (
            <>
              <Area label="What felt hard?" size={24} rows={3} value={s.challenge} onChange={s.setChallenge} />
              <Area label="One small next step" size={20} rows={2} value={s.nextStep} onChange={s.setNextStep} />
            </>
          ) : null}
          {step === 3 ? (
            <>
              <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 24, color: c.navy }}>Ready to save?</Text>
              <View style={{ gap: 10, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 20, backgroundColor: c.white }}>
                {[['Went well', s.wins], ['Felt hard', s.challenge], ['Next small step', s.nextStep]].map(([label, value]) => (
                  <Text key={label} style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 21.75, color: c.navy }}>
                    <Text style={{ fontFamily: F.fig7 }}>{label} · </Text>
                    {value.trim() || 'Nothing added'}
                  </Text>
                ))}
              </View>
            </>
          ) : null}
          {s.reflectError ? <Text accessibilityRole="alert" style={{ fontFamily: F.fig6, fontSize: 14, color: c.red }}>{s.reflectError}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {step > 1 ? <PillButton label="Back" kind="white" flex={1} fontSize={16} style={{ shadowOpacity: 0, elevation: 0 }} onPress={() => s.setReflectStep(step - 1)} /> : null}
            {step < 3 ? (
              <PillButton label="Continue" flex={step > 1 ? 2 : 1} onPress={() => s.setReflectStep(step + 1)} />
            ) : (
              <PillButton label={s.reflectSaving ? 'Saving…' : 'Save reflection'} flex={2} kind={s.reflectSaving ? 'busy' : 'primary'} disabled={s.reflectSaving} onPress={s.saveReflection} />
            )}
          </View>
        </View>

        <Text style={{ paddingHorizontal: 8, fontFamily: F.fig4, fontSize: 14, lineHeight: 21, color: c.gray }}>Reflections stay private to you. Nothing here is a score or diagnosis.</Text>

        {s.checkIns.length ? (
          <>
            <Text style={{ paddingTop: 6, paddingHorizontal: 8, fontFamily: F.fre6, fontSize: 20, color: c.navy }}>Earlier weeks</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {s.checkIns.map((item, index) => (
                <View key={item.id} style={[{ width: '48.4%', gap: 8, padding: 16, borderRadius: 24, backgroundColor: index % 2 === 0 ? c.butter : c.white }, index % 2 === 1 && shadow.card]}>
                  <Text style={{ fontFamily: F.fig7, fontSize: 14, color: index % 2 === 0 ? c.brown : c.gray }}>Week of {shortDate(item.createdAt)}</Text>
                  {item.wins || item.challenge ? <Text style={{ fontFamily: F.fig4, fontSize: 14, lineHeight: 19.6, color: c.navy }}>{item.wins || item.challenge}</Text> : null}
                  {item.nextStep ? <Text style={{ fontFamily: F.fig4, fontSize: 14, lineHeight: 19.6, color: c.body }}>Next · {item.nextStep}</Text> : null}
                </View>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </KeyboardView>
  );
}

const statusStyle = {
  emerging: { label: 'Emerging', bg: c.butter },
  ongoing: { label: 'Ongoing', bg: c.sky },
  improving: { label: 'Improving', bg: c.hill },
  resolved: { label: 'Resolved', bg: c.track },
} as const;
const trendText = { better: 'Getting better', worse: 'Needs attention', steady: 'Steady', new: 'Just noticed' } as const;

function StageCard({ s }: { s: RaiseSafe }) {
  const stage = s.development.stage;
  if (!stage || !s.activeChild) return null;
  return (
    <View style={[{ gap: 8, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 26, backgroundColor: c.white }, shadow.card]}>
      <Text style={t.eyebrow}>{s.activeChild.name}’s stage · ages {stage.ages}</Text>
      <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 22, color: c.navy }}>{stage.label}</Text>
      <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.navy }}>{stage.summary}</Text>
      <Text style={{ fontFamily: F.fig7, fontSize: 13, color: c.gray, paddingTop: 4 }}>Common at this stage</Text>
      {stage.typical.slice(0, 4).map((item) => (
        <Text key={item} style={{ fontFamily: F.fig4, fontSize: 14, lineHeight: 20, color: c.navy }}>• {item}</Text>
      ))}
      <Text style={{ fontFamily: F.fig4, fontSize: 12, color: c.gray, paddingTop: 4 }}>General guide only. Every child grows at their own pace; this is not an assessment.</Text>
    </View>
  );
}

function BehaviorsCard({ s }: { s: RaiseSafe }) {
  const behaviors = s.development.behaviors;
  if (!behaviors.length) return null;
  return (
    <View style={[{ gap: 8, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 26, backgroundColor: c.white }, shadow.card]}>
      <Text style={{ fontFamily: F.fre6, fontSize: 20, color: c.navy }}>Behaviours we’re tracking</Text>
      <Text style={{ fontFamily: F.fig4, fontSize: 13, color: c.gray }}>Picked up from your chats. Remove anything that isn’t right.</Text>
      {behaviors.map((behavior) => {
        const look = statusStyle[behavior.status];
        return (
          <View key={behavior.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 15, color: c.navy, textTransform: 'capitalize' }}>{behavior.label}</Text>
              <Text style={{ fontFamily: F.fig4, fontSize: 13, color: c.gray }}>{trendText[behavior.trend]} · since {shortDate(behavior.firstSeenAt)}</Text>
            </View>
            <View style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: look.bg }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 12, color: c.navy }}>{look.label}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${behavior.label}`} onPress={() => void s.removeBehavior(behavior.id)} hitSlop={8} style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.cream }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 16, color: c.gray }}>×</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

function Progress({ s }: { s: RaiseSafe }) {
  const child = s.activeChild;
  const p = s.progress;
  const hasData = !!p && p.activityUpdates + p.weeklyCheckIns + p.savedMemories + s.development.behaviors.length > 0;
  const [now] = useState(() => Date.now());

  if (!child) {
    return (
      <View style={{ alignItems: 'center', gap: 14, paddingTop: 44, paddingHorizontal: 32 }}>
        <ProgressEmptyArt />
        <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 28, lineHeight: 32, color: c.navy, textAlign: 'center' }}>Add a child first</Text>
        <PillButton label="Add a child" align="stretch" style={{ alignSelf: 'stretch' }} onPress={() => s.openWizard('create')} />
      </View>
    );
  }

  if (s.progressError) {
    return <View style={{ padding: 16 }}><ErrorBanner title="We couldn’t load progress." message={s.progressError} onRetry={() => s.token && void s.loadProgress(child.id, s.token)} /></View>;
  }

  if (s.progressLoading && !p) {
    return <View style={{ padding: 24 }}><LoadingDots label="Loading progress" /></View>;
  }

  if (!hasData) {
    return (
      <ScrollView contentContainerStyle={{ alignItems: 'center', gap: 14, paddingTop: 44, paddingHorizontal: 32 }}>
        <ProgressEmptyArt />
        <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 28, lineHeight: 32, color: c.navy, textAlign: 'center' }}>Little things grow over time</Text>
        <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.gray, textAlign: 'center' }}>Save a weekly check-in to begin noticing patterns. This is a private summary — never a score or diagnosis.</Text>
        <PillButton label="Start a check-in" align="stretch" style={{ alignSelf: 'stretch', marginTop: 6 }} onPress={() => s.setReflectView('checkin')} />
      </ScrollView>
    );
  }

  const WEEK = 7 * 86_400_000;
  const weekOf = (iso: string) => Math.floor((now - new Date(iso).getTime()) / WEEK);
  const weeks = [0, 1, 2].map((index) => {
    const checks = s.checkIns.filter((x) => weekOf(x.createdAt) === index).length;
    const acts = s.feedback.filter((x) => weekOf(x.createdAt) === index).length;
    const mems = s.memories.filter((x) => weekOf(x.createdAt) === index).length;
    const parts = [checks ? 'Check-in saved' : '', acts ? `${acts} ${acts === 1 ? 'activity' : 'activities'} tried` : '', mems ? `${mems} ${mems === 1 ? 'memory' : 'memories'} saved` : ''].filter(Boolean);
    return { title: ['This week', 'Last week', '2 weeks ago'][index], detail: parts.join(' · ') || 'A quiet week — that’s okay', active: parts.length > 0, index };
  });
  // Eight rolling weeks, oldest first; the last bucket is the past seven days.
  const WEEKS_SHOWN = 8;
  const buckets: WeekBucket[] = Array.from({ length: WEEKS_SHOWN }, (_, slot) => {
    const age = WEEKS_SHOWN - 1 - slot;
    const inWeek = (iso: string) => weekOf(iso) === age;
    return {
      start: new Date(now - (age + 1) * WEEK),
      activities: s.feedback.filter((x) => inWeek(x.createdAt)).length,
      checkIns: s.checkIns.filter((x) => inWeek(x.createdAt)).length,
      memories: s.memories.filter((x) => inWeek(x.createdAt)).length,
    };
  });
  const anyRecent = buckets.some((bucket) => bucket.activities + bucket.checkIns + bucket.memories > 0);
  const tiles = [
    { n: p.activityUpdates, label: 'activities tried', bg: c.butter },
    { n: p.helpfulActivities, label: 'marked helpful', bg: c.sky },
    { n: p.weeklyCheckIns, label: 'weekly check-ins', bg: c.white },
    { n: p.savedMemories, label: 'things remembered', bg: c.white },
  ];

  return (
    <ScrollView contentContainerStyle={{ gap: 12, paddingTop: 16, paddingHorizontal: 16, paddingBottom: 16 }}>
      <View style={{ gap: 6, padding: 22, borderRadius: 32, backgroundColor: c.blue, overflow: 'hidden' }}>
        <SproutArt />
        <Text style={[t.eyebrow, { color: c.yellowSoft }]}>{child.name}’s month</Text>
        <Text accessibilityRole="header" style={{ maxWidth: 230, fontFamily: F.fre6, fontSize: 26, lineHeight: 29.9, color: c.white }}>A private look at what you’ve noticed.</Text>
        <Text style={{ fontFamily: F.fig4, fontSize: 14, color: c.skyPale }}>Not a score or diagnosis.</Text>
      </View>
      {anyRecent ? (
        <View style={[{ gap: 6, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 26, backgroundColor: c.white }, shadow.card]}>
          <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 20, color: c.navy }}>Your last 8 weeks</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 13, color: c.gray, paddingBottom: 6 }}>Activities tried, check-ins and memories saved each week.</Text>
          <WeeklyChart weeks={buckets} />
        </View>
      ) : null}
      <StageCard s={s} />
      <BehaviorsCard s={s} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {tiles.map((tile) => (
          <View key={tile.label} style={[{ width: '48.4%', gap: 4, padding: 16, borderRadius: 24, backgroundColor: tile.bg }, tile.bg === c.white && shadow.card]}>
            <Text style={{ fontFamily: F.fre6, fontSize: 32, color: c.navy }}>{tile.n}</Text>
            <Text style={{ fontFamily: F.fig4, fontSize: 14, color: c.navy }}>{tile.label}</Text>
          </View>
        ))}
      </View>
      <View style={[{ gap: 4, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 26, backgroundColor: c.white }, shadow.card]}>
        <Text style={{ paddingBottom: 6, fontFamily: F.fre6, fontSize: 20, color: c.navy }}>Week by week</Text>
        {weeks.map((w) => (
          <View key={w.title} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 }}>
            <View accessibilityElementsHidden style={[{ width: 14, height: 14, borderRadius: 7 }, w.active ? { backgroundColor: w.index === 0 ? c.yellow : c.hill } : { borderWidth: 2, borderColor: c.handle }]} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 15, color: c.navy }}>{w.title}</Text>
              <Text style={{ fontFamily: F.fig4, fontSize: 13, color: c.gray }}>{w.detail}</Text>
            </View>
          </View>
        ))}
      </View>
      {p.latestCheckIn ? (
        <View style={{ gap: 8, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 26, backgroundColor: c.sky }}>
          <Text style={{ fontFamily: F.fre6, fontSize: 20, color: c.navy }}>Latest reflection</Text>
          {([['Win', p.latestCheckIn.wins], ['Challenge', p.latestCheckIn.challenge], ['Next step', p.latestCheckIn.nextStep]] as const).filter(([, v]) => v).map(([label, value]) => (
            <Text key={label} style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 21.75, color: c.navy }}>
              <Text style={{ fontFamily: F.fig7 }}>{label} · </Text>
              {value}
            </Text>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

export function ReflectScreen({ s }: { s: RaiseSafe }) {
  return (
    <View style={{ flex: 1 }}>
      <SegTabs options={[{ id: 'checkin', label: 'Check-in' }, { id: 'progress', label: 'Progress' }]} value={s.reflectView} onChange={s.setReflectView} />
      {s.reflectView === 'checkin' ? (s.activeChild ? <CheckIn s={s} /> : <Progress s={s} />) : <Progress s={s} />}
    </View>
  );
}
