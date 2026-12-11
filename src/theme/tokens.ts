// Medico design tokens: light burgundy identity

export type Palette = {
  primary: string;
  primaryDeep: string;
  primaryLight: string;
  rose: string;
  roseStrong: string;
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  onPrimary: string;
  success: string;
  warning: string;
  error: string;
  successBg: string;
  warningBg: string;
  errorBg: string;
  overlay: string;
  skeleton: string;
};

export const light: Palette = {
  primary: '#8F3D5A',
  primaryDeep: '#67283F',
  primaryLight: '#B76B83',
  rose: '#F4E6EB',
  roseStrong: '#EBD3DC',
  background: '#FFF9FB',
  surface: '#FFFFFF',
  surfaceAlt: '#FBF2F5',
  border: '#EFE1E7',
  text: '#29232A',
  textMuted: '#81737B',
  onPrimary: '#FFFFFF',
  success: '#31856A',
  warning: '#B97A1F',
  error: '#C94F60',
  successBg: '#E3F2EC',
  warningBg: '#FBF0DF',
  errorBg: '#FBE6E9',
  overlay: 'rgba(41,35,42,0.45)',
  skeleton: '#F1E4EA',
};

export const dark: Palette = {
  primary: '#D58FA7',
  primaryDeep: '#B76B83',
  primaryLight: '#E8B6C6',
  rose: '#3A2530',
  roseStrong: '#4A2F3C',
  background: '#1C1418',
  surface: '#261C21',
  surfaceAlt: '#2E2228',
  border: '#3D2E35',
  text: '#F5ECEF',
  textMuted: '#BCA9B1',
  onPrimary: '#2A1019',
  success: '#6CC7A5',
  warning: '#E5B567',
  error: '#EE8B98',
  successBg: '#1E3A30',
  warningBg: '#3D3020',
  errorBg: '#45242A',
  overlay: 'rgba(0,0,0,0.6)',
  skeleton: '#33262C',
};

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;
export const radius = { s: 10, m: 16, l: 22, pill: 999 } as const;

export const type = {
  display: { fontSize: 32, fontWeight: '700' as const, letterSpacing: -0.5 },
  h1: { fontSize: 26, fontWeight: '700' as const, letterSpacing: -0.3 },
  h2: { fontSize: 20, fontWeight: '700' as const },
  h3: { fontSize: 17, fontWeight: '600' as const },
  body: { fontSize: 16, lineHeight: 23 },
  small: { fontSize: 14, lineHeight: 20 },
  label: { fontSize: 13, fontWeight: '600' as const, letterSpacing: 0.2 },
  number: { fontSize: 40, fontWeight: '800' as const, letterSpacing: -1 },
};

export function shadow(p: Palette) {
  return {
    shadowColor: p === dark ? '#000' : '#67283F',
    shadowOpacity: p === dark ? 0.3 : 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  };
}
