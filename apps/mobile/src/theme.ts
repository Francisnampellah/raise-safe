import type { TextStyle, ViewStyle } from 'react-native';

export const c = {
  blue: '#0071DC',
  blueDark: '#004F9A',
  yellow: '#FFC220',
  yellowSoft: '#FFE08A',
  navy: '#041E42',
  cream: '#FFFAEF',
  white: '#FFFFFF',
  sky: '#D6E8FB',
  skyPale: '#E3EFFC',
  skyDot: '#9CC6F1',
  skyDotLight: '#B9D7F6',
  butter: '#FFE9A8',
  butterSoft: '#FFF4D2',
  brown: '#6B4E00',
  hill: '#66AAEA',
  hillDark: '#3D93E6',
  red: '#C4161C',
  redDark: '#9E1015',
  redText: '#5C0A0D',
  dangerBg: '#FDE3E3',
  gray: '#4A5568',
  body: '#3B4250',
  outline: '#8C8473',
  track: '#EDE4CF',
  disabledText: '#6B6455',
  line: '#F1EBDD',
  chip: '#F6F0E2',
  handle: '#D9CFB8',
  coral: '#FF9E7A',
  overlay: 'rgba(4,30,66,0.5)',
} as const;

export const F = {
  fig4: 'Figtree_400Regular',
  fig5: 'Figtree_500Medium',
  fig6: 'Figtree_600SemiBold',
  fig7: 'Figtree_700Bold',
  fre5: 'Fredoka_500Medium',
  fre6: 'Fredoka_600SemiBold',
} as const;

export const shadow = {
  card: { shadowColor: c.navy, shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 } as ViewStyle,
  pill: { shadowColor: c.navy, shadowOpacity: 0.08, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2 } as ViewStyle,
  input: { shadowColor: c.navy, shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 } as ViewStyle,
  nav: { shadowColor: c.navy, shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 } as ViewStyle,
};

export const type = {
  eyebrow: { fontFamily: F.fig7, fontSize: 13, letterSpacing: 1.04, textTransform: 'uppercase' } as TextStyle,
  label: { fontFamily: F.fig7, fontSize: 14, color: c.navy } as TextStyle,
  body: { fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.gray } as TextStyle,
};
