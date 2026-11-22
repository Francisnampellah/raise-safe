import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { CheckIcon } from '../components/art';
import { WeeklyChart, type WeekBucket } from '../components/WeeklyChart';
import { ErrorBanner, FieldLabel, KeyboardView, LoadingDots, OptionPill, PillButton, ScreenHeader, SectionTitle, SegTabs, SkeletonCard, UrgentLink } from '../components/ui';
import { c, F, shadow, type as t } from '../theme';
import { formatShortDate, WEEKDAY_LONG, WEEKDAY_SHORT, type Language, type TranslationKey } from '../i18n';
import { todayKey, type SavedPlan } from '../features/plans/history';
import type { RaiseSafe } from '../state/useRaiseSafe';
import type { ActivityFeedbackStatus, DailyGuidance } from '../lib/api';

type Tr = (key: TranslationKey, params?: Record<string, string | number>) => string;

const dayLabel = (iso: string, tr: Tr, language: Language) => {
  const then = new Date(iso);
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((start(new Date()) - start(then)) / 86_400_000);
  if (diff <= 0) return tr('common.today');
  if (diff === 1) return tr('common.yesterday');
  if (diff < 7) return WEEKDAY_LONG[language][then.getDay()]!;
  return formatShortDate(then, language);
};

const statusKey: Record<ActivityFeedbackStatus, TranslationKey> = { completed: 'status.completed', skipped: 'status.skipped', helpful: 'status.helpful', not_a_fit: 'status.not_a_fit' };
const statusColor: Record<ActivityFeedbackStatus, { color: string; font: string }> = {
  completed: { color: c.blue, font: F.fig7 },
  helpful: { color: c.brown, font: F.fig7 },
  skipped: { color: c.gray, font: F.fig6 },
  not_a_fit: { color: c.gray, font: F.fig6 },
};

const HOURS: { key: TranslationKey; hour: number }[] = [
  { key: 'time.8am', hour: 8 },
  { key: 'time.1pm', hour: 13 },
  { key: 'time.6pm', hour: 18 },
];
const hourLabel = (hour: number, tr: Tr) => {
  const known = HOURS.find((h) => h.hour === hour);
  return known ? tr(known.key) : `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 ? 'AM' : 'PM'}`;
};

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
        style={{ minHeight: 28 + rows * 22, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 14, fontFamily: F.fig4, fontSize: 16, color: c.navy, backgroundColor: c.white }}
      />
    </View>
  );
}

/* ---------- Plans list & plan detail ---------- */

const planDayLabel = (dateKey: string, tr: Tr, language: Language) => {
  const [y, m, d] = dateKey.split('-').map(Number);
  const then = new Date(y ?? 0, (m ?? 1) - 1, d ?? 1);
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(new Date()) - start(then)) / 86_400_000);
  if (diff <= 0) return tr('common.today');
  if (diff === 1) return tr('common.yesterday');
  return formatShortDate(then, language);
};

/** One numbered step of the plan. The number and the plain title say what the parent is meant to do. */
function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <View style={[{ flexDirection: 'row', gap: 14, paddingVertical: 16, paddingHorizontal: 16, borderRadius: 16, backgroundColor: c.white }, shadow.card]}>
      <View accessibilityElementsHidden style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.blue }}>
        <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.white }}>{n}</Text>
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <Text accessibilityRole="header" style={{ fontFamily: F.fig7, fontSize: 13, letterSpacing: 0.6, textTransform: 'uppercase', color: c.blueDark }}>{title}</Text>
        {children}
      </View>
    </View>
  );
}

function PlanContent({ plan, tr, title, sub, onRefresh }: { plan: DailyGuidance; tr: Tr; title: string; sub?: string; onRefresh?: () => void }) {
  return (
    <>
      <View style={{ gap: 8, padding: 22, borderRadius: 20, backgroundColor: c.blue, overflow: 'hidden' }}>
        <Text accessibilityRole="header" style={{ maxWidth: 240, fontFamily: F.fre6, fontSize: 22, lineHeight: 26, color: c.white }}>{title}</Text>
        {sub ? <Text style={{ maxWidth: 260, fontFamily: F.fig4, fontSize: 14, lineHeight: 20, color: c.skyPale }}>{sub}</Text> : null}
        <Text style={[t.eyebrow, { color: c.yellowSoft, paddingTop: 6 }]}>{tr('plan.focus')}</Text>
        <Text style={{ fontFamily: F.fre6, fontSize: 20, lineHeight: 25, color: c.white }}>{plan.dailyFocus}</Text>
        {plan.aimLine ? <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.yellowSoft }}>{plan.aimLine}</Text> : null}
        {onRefresh ? <PillButton label={tr('plan.refresh')} kind="glass" height={44} fontSize={14} align="flex-start" style={{ marginTop: 6 }} onPress={onRefresh} /> : null}
      </View>
      <Step n={1} title={tr('plan.step1')}>
        <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.navy }}>{plan.activity}</Text>
      </Step>
      <Step n={2} title={tr('plan.step2')}>
        <Text style={{ fontFamily: F.fre5, fontSize: 19, lineHeight: 25, color: c.navy }}>“{plan.conversationStarter}”</Text>
      </Step>
      <Step n={3} title={tr('plan.step3')}>
        <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.navy }}>{plan.reflection}</Text>
      </Step>
      <Text style={{ paddingHorizontal: 8, fontFamily: F.fig4, fontSize: 13, lineHeight: 19, color: c.gray }}>{plan.safetyNote || tr('plan.disclaimer')}</Text>
    </>
  );
}

function FeedbackSection({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  return (
    <View style={[{ gap: 14, padding: 20, borderRadius: 16, backgroundColor: c.white }, shadow.card]}>
      <Text style={{ fontFamily: F.fre6, fontSize: 20, color: c.navy }}>{tr('plan.how')}</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(['completed', 'skipped', 'helpful', 'not_a_fit'] as const).map((status) => (
          <View key={status} style={{ width: '48.5%' }}>
            <OptionPill label={tr(statusKey[status])} selected={s.feedbackStatus === status} outlined role="radio" height={48} fontSize={15} disabled={s.feedbackSending} onPress={() => void s.sendFeedback(status)} />
          </View>
        ))}
      </View>
      <FieldLabel optional>{tr('plan.addNote')}</FieldLabel>
      <TextInput
        accessibilityLabel={tr('plan.addNote')}
        maxLength={500}
        multiline
        onChangeText={s.setFeedbackNote}
        placeholder={tr('plan.notePlaceholder')}
        placeholderTextColor="#8A8478"
        textAlignVertical="top"
        value={s.feedbackNote}
        style={{ minHeight: 70, borderRadius: 12, borderWidth: 1.5, borderColor: c.outline, paddingHorizontal: 16, paddingVertical: 12, fontFamily: F.fig4, fontSize: 15, color: c.navy }}
      />
      {s.feedbackSaved ? (
        <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, backgroundColor: c.navy }}>
          <CheckIcon />
          <Text style={{ fontFamily: F.fig6, fontSize: 15, color: c.white }}>{tr('plan.saved')}</Text>
        </View>
      ) : null}
      {s.feedbackError ? <Text accessibilityRole="alert" style={{ fontFamily: F.fig6, fontSize: 14, color: c.red }}>{s.feedbackError}</Text> : null}
    </View>
  );
}

function RecentUpdates({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  return (
    <View style={[{ paddingVertical: 6, paddingHorizontal: 20, borderRadius: 16, backgroundColor: c.white }, shadow.card]}>
      <Text style={[t.eyebrow, { color: c.gray, paddingTop: 12, paddingBottom: 4 }]}>{tr('plan.recent')}</Text>
      {s.feedbackLoading ? <View style={{ paddingVertical: 12 }}><LoadingDots label={tr('plan.loadingUpdates')} /></View> : null}
      {!s.feedbackLoading && s.feedback.length === 0 ? <Text style={{ paddingVertical: 12, fontFamily: F.fig4, fontSize: 14, color: c.gray }}>{tr('plan.noUpdates')}</Text> : null}
      {s.feedback.slice(0, 3).map((item, index, all) => (
        <View key={item.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: index < all.length - 1 ? 1 : 0, borderBottomColor: c.line }}>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, color: c.navy }}>{dayLabel(item.createdAt, tr, s.language)}</Text>
          <Text style={{ fontFamily: statusColor[item.status].font, fontSize: 15, color: statusColor[item.status].color }}>{tr(statusKey[item.status])}</Text>
        </View>
      ))}
    </View>
  );
}

/** The Plan tab. Today's plan is the first thing on it; earlier plans sit underneath. */
function PlanHome({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  const child = s.activeChild;
  if (!child) return null;
  const earlier = s.planHistory.filter((entry) => entry.dateKey !== todayKey());
  return (
    <KeyboardView>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingTop: 12, paddingHorizontal: 16, paddingBottom: 16 }}>
        {s.guidanceLoading ? (
          <>
            <View accessibilityLiveRegion="polite" style={{ alignItems: 'center', gap: 14, paddingTop: 24, paddingHorizontal: 32, paddingBottom: 12 }}>
              <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 26, lineHeight: 30, color: c.navy, textAlign: 'center' }}>{tr('plan.making', { name: child.name })}</Text>
              <Text style={{ ...t.body, textAlign: 'center' }}>{tr('plan.reading')}</Text>
            </View>
            <View style={{ gap: 12 }}>
              <SkeletonCard accent={c.butter} short={70} />
              <SkeletonCard accent={c.sky} short={55} />
            </View>
          </>
        ) : (
          <>
            {s.guidanceError ? <ErrorBanner title={tr('plan.fail')} message={s.guidanceError} onRetry={s.makePlan} /> : null}
            {s.guidance ? (
              <>
                <PlanContent plan={s.guidance} tr={tr} title={tr('plan.header', { name: child.name })} sub={tr('plan.headerSub')} onRefresh={s.makePlan} />
                <FeedbackSection s={s} />
                <RecentUpdates s={s} />
              </>
            ) : (
              <View style={{ alignItems: 'center', gap: 16, paddingTop: 20, paddingHorizontal: 32 }}>
                <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 26, lineHeight: 30, color: c.navy, textAlign: 'center' }}>{tr('plan.none')}</Text>
                <Text style={{ ...t.body, textAlign: 'center' }}>{tr('plan.noneSub', { name: child.name })}</Text>
                <PillButton label={tr('plan.create')} align="stretch" style={{ alignSelf: 'stretch' }} onPress={s.makePlan} />
              </View>
            )}
            {s.planHistoryLoading && s.planHistory.length === 0 ? <View style={{ paddingVertical: 16 }}><LoadingDots label={tr('common.loading')} /></View> : null}
            {earlier.length > 0 ? (
              <>
                <SectionTitle title={tr('plan.earlier')} sub={tr('plan.earlierSub')} />
                {earlier.map((entry) => (
                  <Pressable key={entry.dateKey} accessibilityRole="button" accessibilityLabel={tr('plan.open')} onPress={() => s.openPlanDetail(entry.dateKey)} style={[{ gap: 6, padding: 18, borderRadius: 16, backgroundColor: c.white }, shadow.card]}>
                    <Text style={[t.eyebrow, { color: c.blueDark }]}>{planDayLabel(entry.dateKey, tr, s.language)}</Text>
                    <Text numberOfLines={2} style={{ fontFamily: F.fre6, fontSize: 17, lineHeight: 22, color: c.navy }}>{entry.plan.dailyFocus}</Text>
                    <Text style={{ fontFamily: F.fig7, fontSize: 13, color: c.blue }}>{tr('plan.open')} ›</Text>
                  </Pressable>
                ))}
              </>
            ) : null}
            <Text style={{ paddingHorizontal: 8, fontFamily: F.fig4, fontSize: 13, lineHeight: 19, color: c.gray, textAlign: 'center' }}>{tr('plan.feedbackShapes')}</Text>
            <UrgentLink onPress={() => s.setSheet('urgent')} />
          </>
        )}
      </ScrollView>
    </KeyboardView>
  );
}

function PlanDetail({ s, entry }: { s: RaiseSafe; entry: SavedPlan }) {
  const tr = s.tr;
  const isToday = entry.dateKey === todayKey();
  return (
    <KeyboardView>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingTop: 8, paddingHorizontal: 16, paddingBottom: 16 }}>
        <PlanContent plan={entry.plan} tr={tr} title={planDayLabel(entry.dateKey, tr, s.language)} onRefresh={isToday && s.guidance ? s.makePlan : undefined} />
        {isToday && s.guidance ? (
          <>
            <FeedbackSection s={s} />
            <RecentUpdates s={s} />
          </>
        ) : null}
      </ScrollView>
    </KeyboardView>
  );
}

/* ---------- Weekly check-in ---------- */

function CheckIn({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  const step = s.reflectStep;
  const rem = s.reminder;
  const on = !!rem?.enabled;
  return (
    <KeyboardView>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingTop: 16, paddingHorizontal: 16, paddingBottom: 16 }}>
        {step === 1 ? (
          <View style={{ minHeight: 170, gap: 6, padding: 22, borderRadius: 20, backgroundColor: c.navy, overflow: 'hidden' }}>
            <Text style={[t.eyebrow, { color: c.yellowSoft }]}>{tr('reflect.week')}</Text>
            <Text accessibilityRole="header" style={{ maxWidth: 220, fontFamily: F.fre6, fontSize: 28, lineHeight: 31.4, color: c.white }}>{tr('reflect.hero')}</Text>
            <Text style={{ maxWidth: 250, fontFamily: F.fig4, fontSize: 14, lineHeight: 20, color: c.skyPale }}>{tr('checkin.sub', { name: s.activeChild?.name ?? '' })}</Text>
          </View>
        ) : null}

        <View style={[{ gap: 14, padding: on ? 18 : 16, paddingHorizontal: 18, borderRadius: on ? 26 : 24, backgroundColor: c.white }, shadow.card]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text nativeID="reminder-label" style={{ fontFamily: F.fig7, fontSize: 15, color: c.navy }}>{tr('reflect.reminder')}</Text>
              <Text style={{ fontFamily: F.fig4, fontSize: 13, color: c.gray }}>
                {on && rem ? tr('reflect.reminderOn', { day: WEEKDAY_LONG[s.language][rem.weekday]!, time: hourLabel(rem.hour, tr) }) : tr('reflect.reminderOff')}
              </Text>
            </View>
            {rem ? <Switch on={on} labelledBy="reminder-label" disabled={s.reminderSaving} onChange={() => void s.saveReminder({ ...rem, enabled: !rem.enabled })} /> : <LoadingDots label={tr('reflect.loadingReminder')} />}
          </View>
          {on && rem ? (
            <>
              <View accessibilityLabel={tr('reflect.day')} style={{ flexDirection: 'row', gap: 4 }}>
                {WEEKDAY_SHORT[s.language].map((day, index) => (
                  <View key={day} style={{ flex: 1 }}>
                    <OptionPill label={day} selected={rem.weekday === index} fontSize={13} px={0} disabled={s.reminderSaving} onPress={() => void s.saveReminder({ ...rem, weekday: index })} />
                  </View>
                ))}
              </View>
              <View accessibilityLabel={tr('reflect.time')} style={{ flexDirection: 'row', gap: 8 }}>
                {HOURS.map(({ key, hour }) => (
                  <View key={hour} style={{ flex: 1 }}>
                    <OptionPill label={tr(key)} selected={rem.hour === hour} disabled={s.reminderSaving} onPress={() => void s.saveReminder({ ...rem, hour })} />
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </View>

        <View style={{ gap: 14, padding: 20, borderRadius: 16, backgroundColor: c.sky }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontFamily: F.fig7, fontSize: 13, color: c.blueDark }}>{tr('reflect.step', { step })}</Text>
            <StepDots step={step} />
          </View>
          {step === 1 ? <Area label={tr('reflect.wentWell')} size={24} rows={4} value={s.wins} onChange={s.setWins} placeholder={tr('reflect.wentWellPlaceholder')} /> : null}
          {step === 2 ? (
            <>
              <Area label={tr('reflect.hard')} size={24} rows={3} value={s.challenge} onChange={s.setChallenge} />
              <Area label={tr('reflect.next')} size={20} rows={2} value={s.nextStep} onChange={s.setNextStep} />
            </>
          ) : null}
          {step === 3 ? (
            <>
              <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 24, color: c.navy }}>{tr('reflect.ready')}</Text>
              <View style={{ gap: 10, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 14, backgroundColor: c.white }}>
                {([[tr('reflect.wentWellShort'), s.wins], [tr('reflect.hardShort'), s.challenge], [tr('reflect.nextShort'), s.nextStep]] as const).map(([label, value]) => (
                  <Text key={label} style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 21.75, color: c.navy }}>
                    <Text style={{ fontFamily: F.fig7 }}>{label} · </Text>
                    {value.trim() || tr('reflect.nothing')}
                  </Text>
                ))}
              </View>
            </>
          ) : null}
          {s.reflectError ? <Text accessibilityRole="alert" style={{ fontFamily: F.fig6, fontSize: 14, color: c.red }}>{s.reflectError}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {step > 1 ? <PillButton label={tr('common.back')} kind="white" flex={1} fontSize={16} style={{ shadowOpacity: 0, elevation: 0 }} onPress={() => s.setReflectStep(step - 1)} /> : null}
            {step < 3 ? (
              <PillButton label={tr('reflect.continue')} flex={step > 1 ? 2 : 1} onPress={() => s.setReflectStep(step + 1)} />
            ) : (
              <PillButton label={s.reflectSaving ? tr('common.saving') : tr('reflect.save')} flex={2} kind={s.reflectSaving ? 'busy' : 'primary'} disabled={s.reflectSaving} onPress={s.saveReflection} />
            )}
          </View>
        </View>

        <Text style={{ paddingHorizontal: 8, fontFamily: F.fig4, fontSize: 14, lineHeight: 21, color: c.gray }}>{tr('reflect.private')}</Text>

        {s.checkIns.length ? (
          <>
            <Text style={{ paddingTop: 6, paddingHorizontal: 8, fontFamily: F.fre6, fontSize: 20, color: c.navy }}>{tr('reflect.earlier')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {s.checkIns.map((item, index) => (
                <View key={item.id} style={[{ width: '48.4%', gap: 8, padding: 16, borderRadius: 16, backgroundColor: index % 2 === 0 ? c.butter : c.white }, index % 2 === 1 && shadow.card]}>
                  <Text style={{ fontFamily: F.fig7, fontSize: 14, color: index % 2 === 0 ? c.brown : c.gray }}>{tr('reflect.weekOf', { date: formatShortDate(item.createdAt, s.language) })}</Text>
                  {item.wins || item.challenge ? <Text style={{ fontFamily: F.fig4, fontSize: 14, lineHeight: 19.6, color: c.navy }}>{item.wins || item.challenge}</Text> : null}
                  {item.nextStep ? <Text style={{ fontFamily: F.fig4, fontSize: 14, lineHeight: 19.6, color: c.body }}>{tr('reflect.nextDot', { text: item.nextStep })}</Text> : null}
                </View>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </KeyboardView>
  );
}

/* ---------- Progress ---------- */

const statusStyle = {
  emerging: { key: 'reflect.status.emerging' as TranslationKey, bg: c.butter },
  ongoing: { key: 'reflect.status.ongoing' as TranslationKey, bg: c.sky },
  improving: { key: 'reflect.status.improving' as TranslationKey, bg: c.hill },
  resolved: { key: 'reflect.status.resolved' as TranslationKey, bg: c.track },
} as const;

const MILESTONE_CHOICES: { status: 'achieved' | 'not_yet' | 'lost'; key: TranslationKey }[] = [
  { status: 'achieved', key: 'milestone.yes' }, { status: 'not_yet', key: 'milestone.notYet' }, { status: 'lost', key: 'milestone.stopped' },
];

/** What children around this age usually do, and what the parent has told us. Not a score and not a diagnosis. */
export function MilestonesCard({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  const { items, watch } = s.development.milestones;
  if (!s.activeChild || !items.length) return null;
  return (
    <View style={[{ gap: 12, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 16, backgroundColor: c.white }, shadow.card]}>
      <Text style={t.eyebrow}>{tr('milestone.title', { name: s.activeChild.name })}</Text>
      <Text style={{ fontFamily: F.fig4, fontSize: 14, lineHeight: 20, color: c.gray }}>{tr('milestone.note')}</Text>
      {watch.length > 0 && (
        <View style={{ padding: 14, borderRadius: 12, backgroundColor: c.butter, gap: 4 }}>
          <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.navy }}>{tr('milestone.clinicTitle')}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 14, lineHeight: 20, color: c.navy }}>{tr('milestone.clinicBody', { items: watch.map((item) => item.text).join('; ') })}</Text>
        </View>
      )}
      {items.map((item) => (
        <View key={item.key} style={{ gap: 8 }}>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 21, color: c.navy }}>{item.text}</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {MILESTONE_CHOICES.map((choice) => (
              <OptionPill key={choice.status} label={tr(choice.key)} selected={item.status === choice.status} onPress={() => s.answerMilestone(item.key, choice.status)} height={40} fontSize={13} px={14} />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

export function StageCard({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  const stage = s.development.stage;
  if (!stage || !s.activeChild) return null;
  return (
    <View style={[{ gap: 8, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 16, backgroundColor: c.white }, shadow.card]}>
      <Text style={t.eyebrow}>{tr('reflect.stage', { name: s.activeChild.name, ages: stage.ages })}</Text>
      <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 22, color: c.navy }}>{stage.label}</Text>
      <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.navy }}>{stage.summary}</Text>
      <Text style={{ fontFamily: F.fig7, fontSize: 13, color: c.gray, paddingTop: 4 }}>{tr('reflect.common')}</Text>
      {stage.typical.slice(0, 4).map((item) => (
        <Text key={item} style={{ fontFamily: F.fig4, fontSize: 14, lineHeight: 20, color: c.navy }}>• {item}</Text>
      ))}
      <Text style={{ fontFamily: F.fig4, fontSize: 12, color: c.gray, paddingTop: 4 }}>{tr('reflect.stageNote')}</Text>
    </View>
  );
}

export function BehaviorsCard({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  const all = s.development.behaviors;
  if (!all.length) return null;
  // What is still going on comes first. Anything that has ended stays on record, below, and quieter.
  const behaviors = [...all.filter((item) => item.status !== 'resolved'), ...all.filter((item) => item.status === 'resolved')];
  const firstEarlier = behaviors.findIndex((item) => item.status === 'resolved');
  return (
    <View style={[{ gap: 8, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 16, backgroundColor: c.white }, shadow.card]}>
      <Text style={{ fontFamily: F.fre6, fontSize: 20, color: c.navy }}>{tr('reflect.behaviors')}</Text>
      <Text style={{ fontFamily: F.fig4, fontSize: 13, color: c.gray }}>{tr('reflect.behaviorsSub')}</Text>
      {behaviors.map((behavior, index) => {
        const look = statusStyle[behavior.status];
        return (
          <View key={behavior.id} style={{ gap: 4 }}>
          {index === firstEarlier && firstEarlier > 0 ? <Text style={{ fontFamily: F.fig7, fontSize: 12, letterSpacing: 0.6, color: c.gray, textTransform: 'uppercase', paddingTop: 6 }}>{tr('reflect.endedConcerns')}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, opacity: behavior.status === 'resolved' ? 0.6 : 1 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 15, color: c.navy, textTransform: 'capitalize' }}>{behavior.label}</Text>
              {behavior.note ? <Text style={{ fontFamily: F.fig4, fontSize: 14, lineHeight: 20, color: c.navy }}>{behavior.note}</Text> : null}
              <Text style={{ fontFamily: F.fig4, fontSize: 13, color: c.gray }}>{tr(`reflect.trend.${behavior.trend}` as TranslationKey)} · {tr('reflect.since', { date: formatShortDate(behavior.firstSeenAt, s.language) })}</Text>
            </View>
            <View style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: look.bg }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 12, color: c.navy }}>{tr(look.key)}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={tr('reflect.remove', { label: behavior.label })} onPress={() => s.removeBehavior(behavior.id, behavior.label)} hitSlop={8} style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.cream }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 16, color: c.gray }}>×</Text>
            </Pressable>
          </View>
          </View>
        );
      })}
    </View>
  );
}

function Progress({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  const child = s.activeChild;
  const p = s.progress;
  const hasData = !!p && p.activityUpdates + p.weeklyCheckIns + p.savedMemories + s.development.behaviors.length > 0;
  const [now] = useState(() => Date.now());

  if (!child) {
    return (
      <View style={{ alignItems: 'center', gap: 14, paddingTop: 44, paddingHorizontal: 32 }}>
        <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 28, lineHeight: 32, color: c.navy, textAlign: 'center' }}>{tr('reflect.addChildFirst')}</Text>
        <PillButton label={tr('common.addChild')} align="stretch" style={{ alignSelf: 'stretch' }} onPress={() => s.openWizard('create')} />
      </View>
    );
  }

  if (s.progressError) {
    return <View style={{ padding: 16 }}><ErrorBanner title={tr('reflect.progressFail')} message={s.progressError} onRetry={() => s.token && void s.loadProgress(child.id, s.token)} /></View>;
  }

  if (s.progressLoading && !p) {
    return <View style={{ padding: 24 }}><LoadingDots label={tr('reflect.loadingProgress')} /></View>;
  }

  if (!hasData) {
    return (
      <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
        <ScreenHeader title={tr('progress.title', { name: child.name })} sub={tr('progress.sub')} />
        <View style={{ alignItems: 'center', gap: 14, paddingTop: 20, paddingHorizontal: 32 }}>
        <Text style={{ fontFamily: F.fre6, fontSize: 24, lineHeight: 28, color: c.navy, textAlign: 'center' }}>{tr('reflect.grow')}</Text>
        <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.gray, textAlign: 'center' }}>{tr('reflect.growSub')}</Text>
        <PillButton label={tr('reflect.startCheckin')} align="stretch" style={{ alignSelf: 'stretch', marginTop: 6 }} onPress={s.openCheckin} />
        </View>
      </ScrollView>
    );
  }

  const WEEK = 7 * 86_400_000;
  const weekOf = (iso: string) => Math.floor((now - new Date(iso).getTime()) / WEEK);
  const weeks = [0, 1, 2].map((index) => {
    const checks = s.checkIns.filter((x) => weekOf(x.createdAt) === index).length;
    const acts = s.feedback.filter((x) => weekOf(x.createdAt) === index).length;
    const mems = s.memories.filter((x) => weekOf(x.createdAt) === index).length;
    const parts = [
      checks ? tr('reflect.checkinSaved') : '',
      acts ? tr(acts === 1 ? 'reflect.activityOne' : 'reflect.activityMany', { n: acts }) : '',
      mems ? tr(mems === 1 ? 'reflect.memoryOne' : 'reflect.memoryMany', { n: mems }) : '',
    ].filter(Boolean);
    const weekTitles: TranslationKey[] = ['reflect.thisWeek', 'reflect.lastWeek', 'reflect.twoWeeks'];
    return { title: tr(weekTitles[index]!), detail: parts.join(' · ') || tr('reflect.quietWeek'), active: parts.length > 0, index };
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
    { n: p.activityUpdates, label: tr('reflect.tileActivities'), bg: c.butter },
    { n: p.helpfulActivities, label: tr('reflect.tileHelpful'), bg: c.sky },
    { n: p.weeklyCheckIns, label: tr('reflect.tileCheckins'), bg: c.white },
    { n: p.savedMemories, label: tr('reflect.tileMemories'), bg: c.white },
  ];

  return (
    <ScrollView contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingBottom: 16 }}>
      <View style={{ marginHorizontal: -16 }}><ScreenHeader title={tr('progress.title', { name: child.name })} sub={tr('progress.sub')} /></View>
      <BehaviorsCard s={s} />
      <SectionTitle title={tr('progress.age')} />
      <StageCard s={s} />
      <MilestonesCard s={s} />
      <SectionTitle title={tr('progress.activity')} />
      {anyRecent ? (
        <View style={[{ gap: 6, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 16, backgroundColor: c.white }, shadow.card]}>
          <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 20, color: c.navy }}>{tr('reflect.last8')}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 13, color: c.gray, paddingBottom: 6 }}>{tr('reflect.last8Sub')}</Text>
          <WeeklyChart weeks={buckets} />
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {tiles.map((tile) => (
          <View key={tile.label} style={[{ width: '48.4%', gap: 4, padding: 16, borderRadius: 16, backgroundColor: tile.bg }, tile.bg === c.white && shadow.card]}>
            <Text style={{ fontFamily: F.fre6, fontSize: 32, color: c.navy }}>{tile.n}</Text>
            <Text style={{ fontFamily: F.fig4, fontSize: 14, color: c.navy }}>{tile.label}</Text>
          </View>
        ))}
      </View>
      <View style={[{ gap: 4, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 16, backgroundColor: c.white }, shadow.card]}>
        <Text style={{ paddingBottom: 6, fontFamily: F.fre6, fontSize: 20, color: c.navy }}>{tr('reflect.weekByWeek')}</Text>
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
        <View style={{ gap: 8, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 16, backgroundColor: c.sky }}>
          <Text style={{ fontFamily: F.fre6, fontSize: 20, color: c.navy }}>{tr('reflect.latest')}</Text>
          {([[tr('reflect.win'), p.latestCheckIn.wins], [tr('reflect.challenge'), p.latestCheckIn.challenge], [tr('reflect.nextStep'), p.latestCheckIn.nextStep]] as const).filter(([, v]) => v).map(([label, value]) => (
            <Text key={label} style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 21.75, color: c.navy }}>
              <Text style={{ fontFamily: F.fig7 }}>{label} · </Text>
              {value}
            </Text>
          ))}
        </View>
      ) : null}
      <UrgentLink onPress={() => s.setSheet('urgent')} />
    </ScrollView>
  );
}

export function PlanScreen({ s }: { s: RaiseSafe }) {
  const view = s.planView;
  const detail = view === 'plan' && s.planDetailKey ? s.planHistory.find((entry) => entry.dateKey === s.planDetailKey) ?? null : null;
  return (
    <View style={{ flex: 1 }}>
      <SegTabs
        options={[
          { id: 'plan', label: s.tr('plan.tab') },
          { id: 'checkin', label: s.tr('reflect.tabCheckin') },
        ]}
        value={view}
        onChange={s.setPlanView}
      />
      {!s.activeChild
        ? <NoChild s={s} />
        : view === 'plan'
          ? detail
            ? <PlanDetail s={s} entry={detail} />
            : <PlanHome s={s} />
          : <CheckIn s={s} />}
    </View>
  );
}

/** Shown on Plan and Growth until the first child is added. */
function NoChild({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  return (
    <View style={{ alignItems: 'center', gap: 14, paddingTop: 44, paddingHorizontal: 32 }}>
      <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 28, lineHeight: 32, color: c.navy, textAlign: 'center' }}>{tr('reflect.addChildFirst')}</Text>
      <PillButton label={tr('common.addChild')} align="stretch" style={{ alignSelf: 'stretch' }} onPress={() => s.openWizard('create')} />
    </View>
  );
}

/** Growth: how the child is doing over time. Same content the old Progress segment had, now a tab of its own. */
export function GrowthScreen({ s }: { s: RaiseSafe }) {
  return <Progress s={s} />;
}
