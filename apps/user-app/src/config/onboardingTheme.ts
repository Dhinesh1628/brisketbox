import { theme } from '../theme';

// Look of the first-run screens (splash, welcome, sign-in, location): crisp white, slate ink and the
// BrisketBox red.
export const ob = {
  bg: '#FFFFFF',
  surface: '#F8FAFC',
  surfaceHigh: '#F1F5F9',
  border: '#E2E8F0',
  text: '#0F172A',
  muted: '#475569',
  faint: '#64748B',
  red: theme.colors.primary, // #d11243 BrisketBox red
  redText: '#B80F3B',
  ok: '#0D9488',
  error: '#DC2626',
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
  bold: 'Inter_700Bold',
  extrabold: 'Inter_800ExtraBold',
};
