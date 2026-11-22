import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Image, KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';
import { c, F, shadow } from '../theme';
import { useT } from '../i18n';
import { Avatar, CheckIcon, ChevronDown, ChevronLeft, PlusIcon, TabIcon } from './art';

export type AppTab = 'today' | 'plan' | 'growth' | 'study' | 'profile';

/* ---------- Screen frame ---------- */
export function Screen({ children, background = c.cream, edges }: { children: ReactNode; background?: string; edges?: Edge[] }) {
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: background }}>
      {children}
    </SafeAreaView>
  );
}

/* ---------- Brand ---------- */
const logoWhite = require('../../assets/logo-white.png');
const logoColor = require('../../assets/logo-color.png');

/** The Raise Safe symbol. Use the white mark on blue and the colour mark on light backgrounds. */
export function Logo({ size = 48, tone = 'white' }: { size?: number; tone?: 'white' | 'color' }) {
  return <Image accessibilityLabel="Raise Safe" source={tone === 'white' ? logoWhite : logoColor} style={{ width: size, height: size }} resizeMode="contain" />;
}

/* ---------- Buttons ---------- */
type Kind = 'primary' | 'navy' | 'white' | 'cream' | 'danger' | 'dangerSoft' | 'ghostRed' | 'ghostBlue' | 'disabled' | 'glass' | 'chip' | 'busy';

const kindStyle: Record<Kind, { bg: string; fg: string; font: string; extra?: ViewStyle }> = {
  primary: { bg: c.blue, fg: c.white, font: F.fig7 },
  navy: { bg: c.navy, fg: c.white, font: F.fig7 },
  white: { bg: c.white, fg: c.navy, font: F.fig7, extra: shadow.pill },
  cream: { bg: c.chip, fg: c.navy, font: F.fig7 },
  danger: { bg: c.red, fg: c.white, font: F.fig7 },
  dangerSoft: { bg: c.dangerBg, fg: c.redDark, font: F.fig7 },
  ghostRed: { bg: 'transparent', fg: c.red, font: F.fig7 },
  ghostBlue: { bg: 'transparent', fg: c.blue, font: F.fig7 },
  disabled: { bg: c.track, fg: c.disabledText, font: F.fig7 },
  glass: { bg: 'rgba(255,255,255,0.18)', fg: c.white, font: F.fig7 },
  chip: { bg: c.yellow, fg: c.navy, font: F.fig7 },
  busy: { bg: c.sky, fg: c.blueDark, font: F.fig7 },
};

export function PillButton({ label, onPress, kind = 'primary', height = 56, fontSize = 17, disabled, flex, style, align, px }: {
  label: string; onPress?: () => void; kind?: Kind; height?: number; fontSize?: number; disabled?: boolean; flex?: number; style?: StyleProp<ViewStyle>; align?: 'stretch' | 'flex-start'; px?: number;
}) {
  const k = kindStyle[disabled && kind === 'primary' ? 'disabled' : kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        { height, borderRadius: 12, backgroundColor: k.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: px ?? 18, opacity: pressed ? 0.85 : 1 },
        k.extra,
        flex !== undefined && { flex },
        align && { alignSelf: align },
        style,
      ]}
    >
      <Text style={{ fontFamily: k.font, fontSize, color: k.fg }}>{label}</Text>
    </Pressable>
  );
}

/** Toggle pill used for day / time / category / feedback choices. */
export function OptionPill({ label, selected, onPress, height = 44, fontSize = 14, outlined, role = 'button', flex, disabled, px = 16 }: {
  label: string; selected: boolean; onPress: () => void; height?: number; fontSize?: number; outlined?: boolean; role?: 'button' | 'radio'; flex?: number; disabled?: boolean; px?: number;
}) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === 'radio' ? { checked: selected, disabled: !!disabled } : { selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        { height, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: px },
        selected ? { backgroundColor: c.navy } : outlined ? { backgroundColor: c.white, borderWidth: 1.5, borderColor: c.outline } : { backgroundColor: c.chip },
        flex !== undefined && { flex },
      ]}
    >
      <Text style={{ fontFamily: selected ? F.fig7 : outlined ? F.fig6 : F.fig5, fontSize, color: selected ? c.white : c.navy }}>{label}</Text>
    </Pressable>
  );
}

/** A quiet "need urgent help?" row for the foot of every tab, so the safety sheet is never more than a scroll away. */
export function UrgentLink({ onPress }: { onPress: () => void }) {
  const tr = useT();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginHorizontal: 16 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.red }} />
      <Text style={{ fontFamily: F.fig6, fontSize: 14, color: c.gray }}>{tr('urgent.link')} <Text style={{ fontFamily: F.fig7, color: c.red }}>{tr('urgent.linkAction')}</Text></Text>
    </Pressable>
  );
}

/* ---------- Top bar ---------- */
export function HelpPill({ onPress }: { onPress: () => void }) {
  const tr = useT();
  const label = tr('common.helpNow');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[s.topPill, { gap: 6, paddingHorizontal: 12 }]}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.red }} />
      <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.red }}>{label}</Text>
    </Pressable>
  );
}

/** Says whose screen this is ("For Jojo") and opens the list to change it. Shown whenever there is more than one child. */
export function ChildChip({ name, onPress }: { name: string; onPress: () => void }) {
  const tr = useT();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={tr('child.switch', { name })} onPress={onPress} style={[s.topPill, { gap: 6, paddingLeft: 6, paddingRight: 10 }]}>
      <Avatar size={26} name={name} />
      <Text numberOfLines={1} style={{ maxWidth: 110, fontFamily: F.fig7, fontSize: 14, color: c.navy }}>{tr('child.forName', { name })}</Text>
      <ChevronDown />
    </Pressable>
  );
}

export function BackChip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[s.topPill, { gap: 6, paddingLeft: 10, paddingRight: 16 }]}>
      <ChevronLeft />
      <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.navy }}>{label}</Text>
    </Pressable>
  );
}

export function AddChildChip({ onPress }: { onPress: () => void }) {
  const tr = useT();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[s.topPill, { gap: 6, paddingLeft: 12, paddingRight: 16 }]}>
      <PlusIcon />
      <Text style={{ fontFamily: F.fig7, fontSize: 15, color: c.blue }}>{tr('common.addChild')}</Text>
    </Pressable>
  );
}

/** Opens the Coach chat from any screen. Highlighted while Coach is open. */
export function CoachButton({ onPress }: { onPress: () => void }) {
  const tr = useT();
  const label = tr('common.coach');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[s.topPill, { gap: 8, paddingHorizontal: 16 }]}
    >
      <TabIcon name="coach" color={c.navy} active={false} />
      <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.navy }}>{label}</Text>
    </Pressable>
  );
}

export function TopBar({ left, title, right }: { left?: ReactNode; title?: string; right?: ReactNode }) {
  const { top } = useSafeAreaInsets();
  // A plain white bar that runs up under the status bar. The title says which screen this is.
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: 10, backgroundColor: c.white, borderBottomWidth: 1, borderBottomColor: c.line }}>
      {left}
      {title ? <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, fontFamily: F.fig7, fontSize: 19, color: c.navy }}>{title}</Text> : <View style={{ flex: 1 }} />}
      {right}
    </View>
  );
}

/* ---------- Headers that say what a screen is for ---------- */
/** Every screen starts with a plain title and one sentence on what it is for. */
export function ScreenHeader({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={{ gap: 4, paddingTop: 20, paddingHorizontal: 20, paddingBottom: 12 }}>
      <Text accessibilityRole="header" style={{ fontFamily: F.fig7, fontSize: 24, lineHeight: 30, color: c.navy }}>{title}</Text>
      {sub ? <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.gray }}>{sub}</Text> : null}
    </View>
  );
}

/** A heading that groups several cards, with a line saying what they are. */
export function SectionTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={{ gap: 2, paddingTop: 18, paddingHorizontal: 4 }}>
      <Text accessibilityRole="header" style={{ fontFamily: F.fig7, fontSize: 13, letterSpacing: 0.8, textTransform: 'uppercase', color: c.blueDark }}>{title}</Text>
      {sub ? <Text style={{ fontFamily: F.fig4, fontSize: 14, lineHeight: 20, color: c.gray }}>{sub}</Text> : null}
    </View>
  );
}

/* ---------- Segmented control (Overview / Plan, Check-in / Progress) ---------- */
export function SegTabs<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (id: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2, marginTop: 12, marginHorizontal: 16, padding: 3, borderRadius: 12, backgroundColor: c.chip }}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable key={o.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o.id)} style={[{ flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, on ? { backgroundColor: c.white, ...shadow.pill } : null]}>
            <Text style={{ fontFamily: on ? F.fig7 : F.fig6, fontSize: 15, color: on ? c.navy : c.gray }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------- Bottom tab bar ---------- */
// Coach is reached from the top bar, so it has no tab; none is highlighted while it is open.
const tabs: { id: AppTab | 'coach'; key: 'tab.today' | 'tab.growth' | 'tab.plan' | 'tab.coach' | 'tab.profile' }[] = [
  { id: 'today', key: 'tab.today' },
  { id: 'plan', key: 'tab.plan' },
  { id: 'coach', key: 'tab.coach' },
  { id: 'growth', key: 'tab.growth' },
  { id: 'profile', key: 'tab.profile' },
];

export function TabBar({ tab, onChange, onCoach }: { tab: AppTab; onChange: (t: AppTab) => void; onCoach: () => void }) {
  const tr = useT();
  const { bottom } = useSafeAreaInsets();
  // Docked flush to the screen edges; the bar's own background fills the bottom safe area.
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 12, paddingBottom: 8 + bottom }}>
      {/* The bar itself starts below the top of the row so the Coach button can rise above it and stay tappable. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: 22, backgroundColor: c.white, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.handle }} />
      {tabs.map((t) => {
        const id = t.id;
        if (id === 'coach') {
          // The coach is the heart of the app: a raised, round button that sits above the bar, unlike the flat tabs beside it.
          return (
            <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={tr(t.key)} onPress={onCoach} style={{ flex: 1, height: 82, alignItems: 'center', justifyContent: 'flex-end', gap: 3, paddingBottom: 4 }}>
              <View style={{ width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: c.blue, borderWidth: 4, borderColor: c.white, elevation: 8, shadowColor: c.navy, shadowOpacity: 0.28, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } }}>
                <TabIcon name="coach" color={c.white} active />
              </View>
              <Text style={{ fontFamily: F.fig7, fontSize: 12, color: c.blue }}>{tr(t.key)}</Text>
            </Pressable>
          );
        }
        // Study and the other sub-screens belong to a tab above them, so the tab they came from stays highlighted.
        const on = id === tab || (id === 'today' && tab === 'study');
        const color = on ? c.blue : c.gray;
        return (
          <Pressable key={t.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(id)} style={{ flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
            <View style={{ width: 24, height: 3, borderRadius: 2, backgroundColor: on ? c.yellow : 'transparent' }} />
            <TabIcon name={id} color={color} active={on} />
            <Text style={{ fontFamily: on ? F.fig7 : F.fig6, fontSize: 12, color }}>{tr(t.key)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------- Bottom sheet ---------- */
export function Sheet({ visible, onClose, children, label, alert }: { visible: boolean; onClose: () => void; children: ReactNode; label: string; alert?: boolean }) {
  const tr = useT();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: c.overlay }}>
        <Pressable accessibilityLabel={tr('common.close')} accessibilityRole="button" onPress={onClose} style={StyleSheet.absoluteFill} />
        <View accessibilityLabel={label} accessibilityViewIsModal accessibilityRole={alert ? 'alert' : undefined} style={{ backgroundColor: c.cream, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingTop: 12, paddingBottom: 32, gap: 16 }}>
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 999, backgroundColor: c.handle }} />
          {children}
        </View>
      </View>
    </Modal>
  );
}

/* ---------- Toast ---------- */
export function Toast({ message, onDone, bottom = 100 }: { message: string; onDone: () => void; bottom?: number }) {
  const [opacity] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!message) return;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    const t = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: true }).start(() => onDone());
    }, 4000);
    return () => clearTimeout(t);
  }, [message, opacity, onDone]);
  if (!message) return null;
  return (
    <Animated.View accessibilityLiveRegion="polite" accessibilityRole="alert" pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, bottom, opacity }}>
      <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 999, backgroundColor: c.navy }, shadow.nav]}>
        <CheckIcon />
        <Text style={{ flex: 1, fontFamily: F.fig6, fontSize: 15, color: c.white }}>{message}</Text>
      </View>
    </Animated.View>
  );
}

/* ---------- Banners and states ---------- */
export function ErrorBanner({ title, message, onRetry }: { title: string; message?: string; onRetry?: () => void }) {
  const tr = useT();
  return (
    <View accessibilityRole="alert" style={{ gap: 10, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 16, backgroundColor: c.dangerBg }}>
      <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.redText }}>
        <Text style={{ fontFamily: F.fig7 }}>{title}</Text>
        {message ? ` ${message}` : ''}
      </Text>
      {onRetry ? <PillButton label={tr('common.tryAgain')} kind="white" height={44} fontSize={16} align="flex-start" px={18} onPress={onRetry} style={{ shadowOpacity: 0, elevation: 0 }} /> : null}
    </View>
  );
}

export function LoadingDots({ label }: { label?: string }) {
  const tr = useT();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label ?? tr('common.loading')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <View style={dot(c.blue)} />
        <View style={dot(c.hill)} />
        <View style={dot(c.skyDotLight)} />
      </View>
      {label ? <Text style={{ fontFamily: F.fig4, fontSize: 15, color: c.navy }}>{label}</Text> : null}
    </View>
  );
}

export function SkeletonCard({ accent, short }: { accent: string; short: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: 10, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 16, backgroundColor: c.white }}>
      <View style={{ width: 90, height: 12, borderRadius: 999, backgroundColor: accent }} />
      <View style={{ height: 14, borderRadius: 999, backgroundColor: c.line }} />
      <View style={{ width: `${short}%`, height: 14, borderRadius: 999, backgroundColor: c.line }} />
    </View>
  );
}

/* ---------- Form fields ---------- */
export function FieldLabel({ children, optional, nativeID }: { children: ReactNode; optional?: boolean; nativeID?: string }) {
  const tr = useT();
  return (
    <Text nativeID={nativeID} style={{ fontFamily: F.fig7, fontSize: 14, color: c.navy }}>
      {children}
      {optional ? <Text style={{ fontFamily: F.fig5, color: c.gray }}> ({tr('common.optional')})</Text> : null}
    </Text>
  );
}

export function Input({ style, invalid, multiline, rows, ...rest }: TextInputProps & { invalid?: boolean; rows?: number; style?: StyleProp<TextStyle> }) {
  return (
    <TextInput
      placeholderTextColor="#8A8478"
      multiline={multiline}
      textAlignVertical={multiline ? 'top' : 'center'}
      aria-invalid={invalid}
      style={[
        {
          minHeight: multiline ? 44 + (rows ?? 2) * 22 : 56,
          borderRadius: 12,
          borderWidth: invalid ? 2 : 1.5,
          borderColor: invalid ? c.red : c.outline,
          paddingHorizontal: 18,
          paddingVertical: multiline ? 14 : 0,
          fontFamily: F.fig4,
          fontSize: 16,
          color: c.navy,
          backgroundColor: c.white,
        },
        style,
      ]}
      {...rest}
    />
  );
}

const dot = (color: string): ViewStyle => ({ width: 10, height: 10, borderRadius: 5, backgroundColor: color });

const s = StyleSheet.create({
  topPill: { flexDirection: 'row', alignItems: 'center', height: 40, borderRadius: 12, backgroundColor: c.chip },
});

/**
 * Lifts content above the on-screen keyboard. Android in Expo SDK 57 draws edge to edge, so
 * the system no longer resizes the window and `padding` is needed on both platforms.
 */
export function KeyboardView({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      {children}
    </KeyboardAvoidingView>
  );
}
