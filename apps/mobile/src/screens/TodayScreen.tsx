import { Pressable, ScrollView, Text, View } from 'react-native';
import { CheckIcon, ChatTileArt, HomeHeroArt, HomeNoChildArt, MoonTileArt, ProgressRing } from '../components/art';
import { OptionPill, UrgentLink } from '../components/ui';
import { c, F, shadow, type as t } from '../theme';
import { WEEKDAY_LONG, type TranslationKey } from '../i18n';
import type { RaiseSafe } from '../state/useRaiseSafe';

type Tr = (key: TranslationKey, params?: Record<string, string | number>) => string;

const greeting = (tr: Tr) => {
  const hour = new Date().getHours();
  return tr(hour < 12 ? 'greeting.morning' : hour < 18 ? 'greeting.afternoon' : 'greeting.evening');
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

function Hero({ name, focus, onPlan, hasPlan, tr }: { name: string; focus?: string; onPlan: () => void; hasPlan: boolean; tr: Tr }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPlan} style={{ height: 268, marginHorizontal: 16, padding: 22, justifyContent: 'flex-end', gap: 14, borderRadius: 32, backgroundColor: c.blue, overflow: 'hidden' }}>
      <HomeHeroArt />
      <View style={{ gap: 6 }}>
        <Text style={[t.eyebrow, { color: c.yellowSoft }]}>{tr('home.plan')}</Text>
        <Text numberOfLines={3} style={{ fontFamily: F.fre6, fontSize: 24, lineHeight: 27.6, color: c.white }}>{focus || tr('home.hero', { name })}</Text>
      </View>
      <View style={{ alignSelf: 'flex-start', height: 48, paddingHorizontal: 22, borderRadius: 999, justifyContent: 'center', backgroundColor: c.yellow }}>
        <Text style={{ fontFamily: F.fig7, fontSize: 16, color: c.navy }}>{tr(hasPlan ? 'home.seePlan' : 'home.makePlan')}</Text>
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

const RATINGS = [
  { id: 'completed', key: 'status.completed' },
  { id: 'helpful', key: 'status.helpful' },
  { id: 'skipped', key: 'status.skipped' },
  { id: 'not_a_fit', key: 'status.not_a_fit' },
] as const;

const sameDay = (iso: string) => {
  const a = new Date(iso), b = new Date();
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
};

/** The one thing to do next. Today that means answering "how did it go?" without leaving the screen. */
function NextStep({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  if (!s.guidance) return null; // No plan yet: the hero is the next step.
  const rated = s.feedback.some((item) => sameDay(item.createdAt));
  if (rated && !s.feedbackSaved) return null;
  if (rated) {
    return (
      <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginTop: 14, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 22, backgroundColor: c.navy }}>
        <CheckIcon />
        <Text style={{ flex: 1, fontFamily: F.fig6, fontSize: 15, color: c.white }}>{tr('plan.saved')}</Text>
      </View>
    );
  }
  return (
    <View style={[{ gap: 12, marginHorizontal: 16, marginTop: 14, padding: 18, borderRadius: 26, backgroundColor: c.white }, shadow.card]}>
      <Text style={[t.eyebrow, { color: c.blueDark }]}>{tr('next.eyebrow')}</Text>
      <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 19, lineHeight: 24, color: c.navy }}>{tr('next.rate')}</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {RATINGS.map((rating) => (
          <View key={rating.id} style={{ width: '48.5%' }}>
            <OptionPill label={tr(rating.key)} selected={s.feedbackStatus === rating.id} outlined role="radio" height={48} fontSize={15} disabled={s.feedbackSending} onPress={() => void s.sendFeedback(rating.id)} />
          </View>
        ))}
      </View>
      {s.feedbackError ? <Text accessibilityRole="alert" style={{ fontFamily: F.fig6, fontSize: 14, color: c.red }}>{s.feedbackError}</Text> : null}
    </View>
  );
}

export function TodayScreen({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  const child = s.activeChild;
  if (!child) {
    return (
      <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
        <View style={{ gap: 2, paddingTop: 14, paddingHorizontal: 24, paddingBottom: 16 }}>
          <Text style={{ fontFamily: F.fig5, fontSize: 15, color: c.gray }}>{tr('home.welcome')}</Text>
          <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 32, lineHeight: 35.2, color: c.navy }}>{tr('home.headerEmpty')}</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => s.openWizard('create')} style={{ height: 330, marginHorizontal: 16, padding: 22, justifyContent: 'flex-end', gap: 12, borderRadius: 32, backgroundColor: c.blue, overflow: 'hidden' }}>
          <HomeNoChildArt />
          <Text style={{ fontFamily: F.fre6, fontSize: 24, lineHeight: 27.6, color: c.white }}>{tr('home.startPlan')}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 21, color: c.skyPale }}>{tr('home.startSub')}</Text>
          <View style={{ alignSelf: 'flex-start', height: 48, paddingHorizontal: 22, borderRadius: 999, justifyContent: 'center', backgroundColor: c.yellow }}>
            <Text style={{ fontFamily: F.fig7, fontSize: 16, color: c.navy }}>{tr('common.addChild')}</Text>
          </View>
        </Pressable>
        <View style={{ height: 14 }} />
        <SetupCard done={1} title={tr('home.accountCreated')} subtitle={tr('home.accountNext')} />
      </ScrollView>
    );
  }

  const hasGoal = !!(child.goals || child.challenges);
  const done = hasGoal ? 3 : 2;
  const weekday = s.reminder?.enabled ? WEEKDAY_LONG[s.language][s.reminder.weekday] : null;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
      <View style={{ gap: 2, paddingTop: 14, paddingHorizontal: 24, paddingBottom: 16 }}>
        <Text style={{ fontFamily: F.fig5, fontSize: 15, color: c.gray }}>{greeting(tr)}</Text>
        <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 32, lineHeight: 35.2, color: c.navy }}>{tr('home.header')}</Text>
      </View>
      <Hero name={child.name} focus={s.guidance?.dailyFocus} hasPlan={!!s.guidance} onPlan={() => (s.guidance ? s.openTodayPlan() : void s.makePlan())} tr={tr} />
      <NextStep s={s} />
      <View style={{ flexDirection: 'row', gap: 12, paddingTop: 14, paddingHorizontal: 16 }}>
        <Tile bg={c.butter} title={tr('home.talk')} subtitle={tr('home.talkSub', { name: child.name })} art={<ChatTileArt />} onPress={s.openCoach} />
        <Tile bg={c.sky} title={tr('home.checkin')} subtitle={weekday ? tr('home.weekdayMinutes', { day: weekday }) : tr('home.minutes')} art={<MoonTileArt />} onPress={s.openCheckin} />
      </View>
      {!hasGoal ? (
        <View style={{ marginTop: 12 }}>
          <SetupCard done={done} title={tr('home.addGoal', { name: child.name })} subtitle={tr('home.addGoalSub')} onPress={() => s.openWizard('edit', 2)} />
        </View>
      ) : null}
      <View style={{ paddingTop: 8 }}><UrgentLink onPress={() => s.setSheet('urgent')} /></View>
    </ScrollView>
  );
}
