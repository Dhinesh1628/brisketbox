import { theme } from '../theme';

// Look of the first-run screens (splash, welcome, sign-in, location): crisp white, slate ink and the
// BrisketBox red.
export const ob = {
  bg: '#FFFFFF',
  surface: '#F7F8FA',
  surfaceHigh: '#F1F5F9',
  border: '#E6E8ED',
  text: '#171923',
  muted: '#687386',
  faint: '#687386',
  red: '#E31845',
  redText: '#BD1038',
  ok: '#168653',
  error: '#D92D3E',
  sky: theme.colors.sky,
  emerald: theme.colors.emerald,
  /** Widest the content gets on tablets and big screens. */
  maxWidth: 520,
};

// Inter, loaded in App.tsx. Use these family names: custom fonts ignore fontWeight on Android.
export const font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  semiboldItalic: 'Inter_600SemiBold_Italic',
  bold: 'Inter_700Bold',
  extrabold: 'Inter_800ExtraBold',
};

// The dark, photo-led palette of the three welcome screens.
export const obd = {
  bg: '#111318',
  red: '#E31845',
  redDeep: '#BD1038',
  text: '#FFFFFF',
  muted: '#B8BEC9',
  chill: '#87E8FF',
  line: 'rgba(255,255,255,0.14)',
};
