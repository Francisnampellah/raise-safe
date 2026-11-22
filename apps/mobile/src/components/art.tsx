import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import { Text, View } from 'react-native';
import { F, c } from '../theme';

/** A child's initial on a soft blue circle, at any size. */
export function Avatar({ size, name }: { size: number; name?: string }) {
  const initial = (name ?? '').trim().charAt(0).toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: c.sky }}>
      <Text style={{ fontFamily: F.fig7, fontSize: Math.round(size * 0.44), color: c.blueDark }}>{initial}</Text>
    </View>
  );
}

/** Small coach avatar shown beside coach chat bubbles. */
export function CoachAvatar({ size = 32 }: { size?: number; mood?: 'happy' | 'serious' | 'thinking' }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Circle cx="16" cy="16" r="16" fill={c.blue} />
      <Path d="M9 10.5h14v9h-7l-4.5 3.5v-3.5H9z" fill={c.white} />
    </Svg>
  );
}

/** Setup progress ring; `done` of 3 steps. */
export function ProgressRing({ done }: { done: number }) {
  const r = 18;
  const circ = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(3, done)) / 3;
  return (
    <Svg width={44} height={44} viewBox="0 0 44 44">
      <Circle cx="22" cy="22" r={r} fill="none" stroke={c.butter} strokeWidth="6" />
      <Circle cx="22" cy="22" r={r} fill="none" stroke={c.yellow} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${circ * frac} ${circ}`} rotation={-90} origin="22, 22" />
      <SvgText x="22" y="26" textAnchor="middle" fontFamily={F.fig7} fontSize="11" fill={c.navy}>{`${done}/3`}</SvgText>
    </Svg>
  );
}

export function HeartArt() {
  return (
    <Svg width={84} height={72} viewBox="0 0 84 72">
      <Path d="M42 66S6 46 6 22A16 16 0 0 1 42 12a16 16 0 0 1 36 10c0 24-36 44-36 44z" fill="#FDD9D9" />
      <Path d="M42 24v22M31 35h22" stroke={c.red} strokeWidth="7" strokeLinecap="round" />
    </Svg>
  );
}

export function DeleteArt() {
  return (
    <Svg width={96} height={80} viewBox="0 0 96 80">
      <Circle cx="40" cy="44" r="34" fill={c.yellow} />
      <Circle cx="30" cy="40" r="3.4" fill={c.navy} />
      <Circle cx="50" cy="40" r="3.4" fill={c.navy} />
      <Path d="M31 56c5-4 13-4 18 0" fill="none" stroke={c.navy} strokeWidth="3.2" strokeLinecap="round" />
      <Path d="M80 10c4 6 8 10 8 15a8 8 0 0 1-16 0c0-5 4-9 8-15z" fill={c.hill} />
    </Svg>
  );
}

/* Line icons */
const icon = (children: React.ReactNode, size: number, stroke: string, width: number, extra?: object) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" {...extra}>
    {children}
  </Svg>
);

export const ChevronDown = ({ color = c.navy, size = 14 }: { color?: string; size?: number }) => icon(<Path d="M6 9l6 6 6-6" />, size, color, 2.6);
export const ChevronLeft = ({ color = c.navy, size = 18 }: { color?: string; size?: number }) => icon(<Path d="M15 18l-6-6 6-6" />, size, color, 2.4);
export const PlusIcon = ({ color = c.blue, size = 18 }: { color?: string; size?: number }) => icon(<Path d="M12 5v14M5 12h14" />, size, color, 2.6);
export const CheckIcon = ({ color = c.yellow, size = 20 }: { color?: string; size?: number }) => icon(<Path d="M5 12l5 5L20 7" />, size, color, 3);
export const ArrowUp = ({ color = c.navy, size = 20 }: { color?: string; size?: number }) => icon(<Path d="M12 19V5M5 12l7-7 7 7" />, size, color, 2.6);

export function TabIcon({ name, color, active }: { name: 'today' | 'coach' | 'kids' | 'growth' | 'plan' | 'study' | 'profile'; color: string; active: boolean }) {
  const w = name === 'today' && active ? 2.2 : 2;
  switch (name) {
    case 'today':
      return icon(<><Circle cx="12" cy="13" r="4.5" /><Path d="M12 3.5v2M4 13H2.5M21.5 13H20M6.3 7.3l-1.1-1.1M17.7 7.3l1.1-1.1M4 20h16" /></>, 22, color, 2.2);
    case 'coach':
      return icon(<Path d="M4 5h16v11H9l-5 4z" />, 22, color, w);
    case 'kids':
      return icon(<><Circle cx="9" cy="8" r="3.5" /><Path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><Circle cx="17.5" cy="9" r="2.6" /><Path d="M15.5 14a5.5 5.5 0 0 1 6 6" /></>, 22, color, w);
    case 'growth':
      return icon(<><Path d="M4 20h16M7 20v-5M12 20v-9M17 20V6" /><Path d="M5 11l5-4 3 2 6-5" /></>, 22, color, w);
    case 'plan':
      return icon(<><Path d="M4 6h2M4 12h2M4 18h2M9.5 6H20M9.5 12H20M9.5 18H20" /></>, 22, color, w);
    case 'study':
      return icon(<><Path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H19v17H6.5A2.5 2.5 0 0 0 4 21.5z" /><Path d="M19 19H6.5A2.5 2.5 0 0 0 4 21.5M8.5 7h7M8.5 11.5h7" /></>, 22, color, w);
    case 'profile':
      return icon(<><Circle cx="12" cy="8" r="4" /><Path d="M4 21a8 8 0 0 1 16 0" /></>, 22, color, w);
  }
}
