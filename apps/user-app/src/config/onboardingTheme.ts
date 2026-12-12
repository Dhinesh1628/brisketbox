import { theme } from '../theme';

// Look of the first-run screens (splash, welcome, sign-in, location): deep charcoal, warm white and the
// BrisketBox red. Red is the only accent colour.
export const ob = {
  bg: '#0D0E11',
  surface: '#1A1B20',
  surfaceHigh: '#22242A',
  border: '#2E3036',
  text: '#FFFFFF',
  muted: '#A8ACB3',
  faint: '#7E838C',
  red: theme.colors.primary, // #F26B1D burnt orange accent
  redText: '#F26B1D',
  ok: '#6ee7a8',
  error: '#ff9a9a',
  /** Widest the content gets on tablets and big screens. */
  maxWidth: 520,
};

// Inter, loaded in App.tsx. Use these family names: custom fonts ignore fontWeight on Android.
export const font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  extrabold: 'Inter_800ExtraBold',
};
