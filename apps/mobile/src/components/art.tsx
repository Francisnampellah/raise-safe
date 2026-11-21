import Svg, { Circle, Ellipse, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { StyleProp, ViewStyle } from 'react-native';
import { F, c } from '../theme';

type P = { style?: StyleProp<ViewStyle> };

/** Round character used for children (yellow / blue / sky tones) at any size. */
export function Avatar({ size, tone = 'yellow', mood = 'happy' }: { size: number; tone?: 'yellow' | 'blue' | 'sky'; mood?: 'happy' | 'flat' | 'oh' }) {
  const bg = tone === 'yellow' ? c.yellow : tone === 'blue' ? c.blue : c.sky;
  const ink = tone === 'blue' ? c.white : c.navy;
  const eyeY = tone === 'sky' ? 30 : 28;
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Circle cx="32" cy="32" r="32" fill={bg} />
      <Circle cx="24" cy={eyeY} r="3" fill={ink} />
      <Circle cx="40" cy={eyeY} r="3" fill={ink} />
      {mood === 'happy' && tone !== 'sky' && tone !== 'blue' ? <Path d="M24 39c4.5 4 11.5 4 16 0" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" /> : null}
      {tone === 'blue' ? <Path d="M25 40h14" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" /> : null}
      {tone === 'sky' ? <Ellipse cx="32" cy="41" rx="4" ry="3.4" fill={ink} /> : null}
    </Svg>
  );
}

/** Small coach avatar shown beside coach chat bubbles. */
export function CoachAvatar({ size = 32, mood = 'happy' }: { size?: number; mood?: 'happy' | 'serious' | 'thinking' }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Circle cx="16" cy="16" r="16" fill={c.yellow} />
      <Circle cx="12" cy="14" r="1.7" fill={c.navy} />
      <Circle cx="20" cy="14" r="1.7" fill={c.navy} />
      {mood === 'happy' ? <Path d="M11.5 19c2.5 2.2 6.5 2.2 9 0" fill="none" stroke={c.navy} strokeWidth="1.7" strokeLinecap="round" /> : null}
      {mood === 'serious' ? <Path d="M12 20h8" fill="none" stroke={c.navy} strokeWidth="1.7" strokeLinecap="round" /> : null}
      {mood === 'thinking' ? <Ellipse cx="16" cy="20.5" rx="2.6" ry="2.2" fill={c.navy} /> : null}
    </Svg>
  );
}

export function SplashArt({ style }: P) {
  return (
    <Svg width="100%" height={420} viewBox="0 0 390 420" preserveAspectRatio="xMidYMax slice" style={style}>
      <Circle cx="195" cy="236" r="110" fill={c.yellow} />
      <Circle cx="160" cy="214" r="8" fill={c.navy} />
      <Circle cx="230" cy="214" r="8" fill={c.navy} />
      <Path d="M162 252c18 16 48 16 66 0" fill="none" stroke={c.navy} strokeWidth="7" strokeLinecap="round" />
      <Ellipse cx="128" cy="244" rx="14" ry="8" fill={c.coral} opacity={0.7} />
      <Ellipse cx="262" cy="244" rx="14" ry="8" fill={c.coral} opacity={0.7} />
      <Path d="M0 300c80-50 160-50 240 0s110 40 150 10v110H0z" fill={c.hillDark} />
      <Path d="M0 340c90-36 190-36 270 0s90 24 120 6v74H0z" fill={c.hill} />
      <Path d="M44 120c0-14 13-24 27-21 6-11 22-14 30-3 14-1 22 12 15 24H50c-4 0-6 0-6 0z" fill={c.white} opacity={0.85} />
      <Path d="M300 70c0-10 9-17 19-15 4-8 16-10 22-2 10-1 16 9 11 17h-48c-3 0-4 0-4 0z" fill={c.white} opacity={0.6} />
    </Svg>
  );
}

export function SignInHeaderArt({ style }: P) {
  return (
    <Svg width="100%" height={250} viewBox="0 0 390 250" preserveAspectRatio="xMidYMax slice" style={style}>
      <Circle cx="300" cy="150" r="62" fill={c.yellow} />
      <Circle cx="284" cy="142" r="5" fill={c.navy} />
      <Circle cx="316" cy="142" r="5" fill={c.navy} />
      <Path d="M286 162c8 7 20 7 28 0" fill="none" stroke={c.navy} strokeWidth="4" strokeLinecap="round" />
      <Path d="M0 200c70-40 150-40 230 0s110 34 160 6v44H0z" fill={c.hillDark} />
      <Path d="M0 222c80-22 170-22 250 0s90 16 140 2v26H0z" fill={c.hill} />
    </Svg>
  );
}

export function MailArt() {
  return (
    <Svg width={120} height={96} viewBox="0 0 120 96">
      <Rect x="6" y="18" width="96" height="66" rx="18" fill={c.blue} />
      <Path d="M18 34l36 24 36-24" fill="none" stroke={c.white} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx="98" cy="22" r="18" fill={c.yellow} />
      <Circle cx="92" cy="20" r="2.4" fill={c.navy} />
      <Circle cx="104" cy="20" r="2.4" fill={c.navy} />
      <Path d="M93 27c3 2.4 8 2.4 11 0" fill="none" stroke={c.navy} strokeWidth="2.2" strokeLinecap="round" />
    </Svg>
  );
}

export function WizardArt() {
  return (
    <Svg width={132} height={84} viewBox="0 0 132 84">
      <Path d="M0 70c30-20 70-20 100 0s26 12 32 6v8H0z" fill={c.sky} />
      <Circle cx="44" cy="44" r="30" fill={c.yellow} />
      <Circle cx="35" cy="40" r="3" fill={c.navy} />
      <Circle cx="53" cy="40" r="3" fill={c.navy} />
      <Path d="M36 51c5 4 11 4 16 0" fill="none" stroke={c.navy} strokeWidth="3" strokeLinecap="round" />
      <Circle cx="96" cy="56" r="18" fill={c.blue} />
      <Circle cx="91" cy="53" r="2" fill={c.white} />
      <Circle cx="101" cy="53" r="2" fill={c.white} />
      <Path d="M91 60c3 2.4 7 2.4 10 0" fill="none" stroke={c.white} strokeWidth="2.2" strokeLinecap="round" />
    </Svg>
  );
}

/** Hero artwork on the Today card (sun above rolling hills). */
export function HomeHeroArt() {
  return (
    <Svg width="100%" height={190} viewBox="0 0 358 190" preserveAspectRatio="xMaxYMin slice" style={{ position: 'absolute', left: 0, top: 0 }}>
      <Circle cx="268" cy="96" r="58" fill={c.yellow} />
      <Circle cx="250" cy="88" r="4.5" fill={c.navy} />
      <Circle cx="282" cy="88" r="4.5" fill={c.navy} />
      <Path d="M252 106c9 8 23 8 32 0" fill="none" stroke={c.navy} strokeWidth="4" strokeLinecap="round" />
      <Ellipse cx="236" cy="104" rx="7" ry="4" fill={c.coral} opacity={0.7} />
      <Ellipse cx="300" cy="104" rx="7" ry="4" fill={c.coral} opacity={0.7} />
      <Path d="M0 150c60-34 120-34 180 0s120 34 178 0v40H0z" fill={c.hillDark} />
      <Path d="M0 170c70-24 140-24 210 0s100 20 148 4v16H0z" fill={c.hill} />
      <Path d="M54 52c0-10 9-17 19-15 4-8 16-10 22-2 10-1 16 9 11 17H58c-3 0-4 0-4 0z" fill={c.white} opacity={0.9} />
    </Svg>
  );
}

export function HomeNoChildArt() {
  return (
    <Svg width="100%" height={200} viewBox="0 0 358 200" preserveAspectRatio="xMidYMin slice" style={{ position: 'absolute', left: 0, top: 0 }}>
      <Path d="M0 160c60-34 120-34 180 0s120 34 178 0v40H0z" fill={c.hillDark} />
      <Circle cx="180" cy="150" r="64" fill={c.yellow} />
      <Circle cx="162" cy="134" r="5" fill={c.navy} />
      <Circle cx="198" cy="134" r="5" fill={c.navy} />
      <Path d="M166 154c8 6 20 6 28 0" fill="none" stroke={c.navy} strokeWidth="4" strokeLinecap="round" />
      <Path d="M0 178c70-24 140-24 210 0s100 20 148 4v18H0z" fill={c.hill} />
      <Path d="M50 60c0-10 9-17 19-15 4-8 16-10 22-2 10-1 16 9 11 17H54c-3 0-4 0-4 0z" fill={c.white} opacity={0.85} />
    </Svg>
  );
}

export function ChatTileArt() {
  return (
    <Svg width={64} height={44} viewBox="0 0 64 44">
      <Path d="M6 4h30a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H18l-8 7v-7H6a6 6 0 0 1-6-6V10a6 6 0 0 1 6-6z" fill={c.blue} />
      <Circle cx="13" cy="17" r="2.6" fill={c.white} />
      <Circle cx="21" cy="17" r="2.6" fill={c.white} />
      <Circle cx="29" cy="17" r="2.6" fill={c.white} />
      <Path d="M34 16h24a6 6 0 0 1 6 6v10a6 6 0 0 1-6 6h-2v6l-7-6H34a6 6 0 0 1-6-6V22a6 6 0 0 1 6-6z" fill={c.white} />
    </Svg>
  );
}

export function MoonTileArt() {
  return (
    <Svg width={64} height={44} viewBox="0 0 64 44">
      <Path d="M30 4a18 18 0 1 0 16 26A15 15 0 0 1 30 4z" fill={c.navy} />
      <Circle cx="50" cy="10" r="3" fill={c.yellow} />
      <Circle cx="58" cy="22" r="2" fill={c.yellow} />
      <Circle cx="44" cy="20" r="1.6" fill={c.blue} />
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

export function PlanEmptyArt() {
  return (
    <Svg width={200} height={140} viewBox="0 0 200 140">
      <Path d="M30 110c-16 0-24-18-12-28 2-18 24-24 34-12 10-16 36-12 40 6 16-2 24 16 14 28-2 4-6 6-10 6z" fill={c.sky} />
      <Circle cx="120" cy="64" r="44" fill={c.yellow} />
      <Path d="M102 60c4 4 10 4 14 0M126 60c4 4 10 4 14 0" fill="none" stroke={c.navy} strokeWidth="3.5" strokeLinecap="round" />
      <Path d="M112 78c5 3 11 3 16 0" fill="none" stroke={c.navy} strokeWidth="3.5" strokeLinecap="round" />
      <SvgText x="166" y="30" fontFamily={F.fre6} fontSize="18" fill={c.blue}>z</SvgText>
      <SvgText x="178" y="16" fontFamily={F.fre6} fontSize="13" fill={c.blue}>z</SvgText>
      <Path d="M120 118c-12 0-18-12-10-20 2-12 18-14 24-6 8-6 22 0 20 12 8 2 10 14 0 14z" fill={c.white} />
    </Svg>
  );
}

export function PlanLoadingArt() {
  return (
    <Svg width={180} height={120} viewBox="0 0 180 120">
      <Circle cx="90" cy="70" r="40" fill={c.yellow} />
      <Circle cx="78" cy="64" r="3.5" fill={c.navy} />
      <Circle cx="102" cy="64" r="3.5" fill={c.navy} />
      <Ellipse cx="90" cy="82" rx="6" ry="5" fill={c.navy} />
      <Path d="M90 14v10M44 32l7 7M136 32l-7 7M30 70h10M140 70h10" stroke={c.yellow} strokeWidth="6" strokeLinecap="round" />
    </Svg>
  );
}

export function SunCorner() {
  return (
    <Svg width={140} height={140} viewBox="0 0 140 140" style={{ position: 'absolute', right: -24, top: -24 }}>
      <Circle cx="70" cy="70" r="56" fill={c.yellow} />
      <Circle cx="56" cy="64" r="4.5" fill={c.navy} />
      <Circle cx="84" cy="64" r="4.5" fill={c.navy} />
      <Path d="M56 82c8 7 20 7 28 0" fill="none" stroke={c.navy} strokeWidth="4" strokeLinecap="round" />
    </Svg>
  );
}

export function ChatEmptyArt() {
  return (
    <Svg width={200} height={150} viewBox="0 0 200 150">
      <Circle cx="74" cy="92" r="50" fill={c.yellow} />
      <Circle cx="60" cy="86" r="4.5" fill={c.navy} />
      <Circle cx="88" cy="86" r="4.5" fill={c.navy} />
      <Path d="M62 104c7 6 17 6 24 0" fill="none" stroke={c.navy} strokeWidth="4" strokeLinecap="round" />
      <Path d="M120 10h60a14 14 0 0 1 14 14v28a14 14 0 0 1-14 14h-36l-16 14V66h-8a14 14 0 0 1-14-14V24a14 14 0 0 1 14-14z" fill={c.blue} />
      <Circle cx="134" cy="38" r="5" fill={c.white} />
      <Circle cx="150" cy="38" r="5" fill={c.white} />
      <Circle cx="166" cy="38" r="5" fill={c.white} />
    </Svg>
  );
}

export function MoonHeroArt() {
  return (
    <Svg width={150} height={130} viewBox="0 0 150 130" style={{ position: 'absolute', right: -10, top: -6 }}>
      <Path d="M84 18a44 44 0 1 0 40 62A36 36 0 0 1 84 18z" fill={c.yellow} />
      <Circle cx="40" cy="30" r="3" fill={c.yellowSoft} />
      <Circle cx="28" cy="70" r="2" fill={c.yellowSoft} />
      <Circle cx="136" cy="24" r="2.4" fill={c.yellowSoft} />
    </Svg>
  );
}

export function ProgressEmptyArt() {
  return (
    <Svg width={200} height={150} viewBox="0 0 200 150">
      <Ellipse cx="100" cy="132" rx="70" ry="14" fill={c.track} />
      <Path d="M100 132V78" stroke={c.blue} strokeWidth="7" strokeLinecap="round" />
      <Path d="M100 92c-6-26-30-36-48-30 4 22 24 34 48 30z" fill={c.hill} />
      <Path d="M100 82c4-24 26-34 44-28-4 20-22 30-44 28z" fill={c.blue} />
      <Circle cx="150" cy="34" r="20" fill={c.yellow} />
      <Circle cx="144" cy="31" r="2.4" fill={c.navy} />
      <Circle cx="156" cy="31" r="2.4" fill={c.navy} />
      <Path d="M145 39c3 2.4 7 2.4 10 0" fill="none" stroke={c.navy} strokeWidth="2.2" strokeLinecap="round" />
    </Svg>
  );
}

export function SproutArt() {
  return (
    <Svg width={120} height={120} viewBox="0 0 120 120" style={{ position: 'absolute', right: -8, bottom: -14 }}>
      <Path d="M60 118V64" stroke={c.yellow} strokeWidth="6" strokeLinecap="round" />
      <Path d="M60 78c-6-22-26-30-40-26 4 18 20 28 40 26z" fill={c.hill} />
      <Path d="M60 70c4-20 22-28 38-24-4 16-18 26-38 24z" fill={c.yellow} />
    </Svg>
  );
}

export function HumanArt() {
  return (
    <Svg width={130} height={110} viewBox="0 0 130 110" style={{ position: 'absolute', right: -6, bottom: -8 }}>
      <Circle cx="50" cy="66" r="34" fill={c.blue} />
      <Circle cx="40" cy="62" r="3.4" fill={c.white} />
      <Circle cx="60" cy="62" r="3.4" fill={c.white} />
      <Path d="M41 75c5 4 13 4 18 0" fill="none" stroke={c.white} strokeWidth="3.2" strokeLinecap="round" />
      <Path d="M84 8h32a10 10 0 0 1 10 10v16a10 10 0 0 1-10 10h-18l-10 9v-9h-4a10 10 0 0 1-10-10V18a10 10 0 0 1 10-10z" fill={c.white} />
      <Path d="M90 26h22" stroke={c.navy} strokeWidth="3.4" strokeLinecap="round" />
    </Svg>
  );
}

export function StarArt({ size = 44 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 44 44">
      <Path d="M22 4l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill={c.yellow} />
    </Svg>
  );
}

export function LockArt() {
  return (
    <Svg width={32} height={32} viewBox="0 0 32 32">
      <Rect x="6" y="14" width="20" height="15" rx="6" fill={c.blue} />
      <Path d="M10 14v-3a6 6 0 0 1 12 0v3" fill="none" stroke={c.blue} strokeWidth="3.4" />
      <Circle cx="16" cy="21" r="2.4" fill={c.yellow} />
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

export function EmptyZzzArt() {
  return (
    <Svg width={110} height={80} viewBox="0 0 110 80">
      <Circle cx="46" cy="44" r="32" fill={c.yellow} />
      <Path d="M34 42c3 3 7 3 10 0M50 42c3 3 7 3 10 0" fill="none" stroke={c.navy} strokeWidth="3" strokeLinecap="round" />
      <Path d="M40 54c4 3 8 3 12 0" fill="none" stroke={c.navy} strokeWidth="3" strokeLinecap="round" />
      <SvgText x="86" y="22" fontFamily={F.fre6} fontSize="16" fill={c.blue}>z</SvgText>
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
