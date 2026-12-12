import { theme } from '../theme';

// Look of the first-run screens (splash, welcome, sign-in, location): deep charcoal, warm white and the
// BrisketBox red. Red is the only accent colour.
export const ob = {
  bg: '#16181b',
  surface: '#202326',
  surfaceHigh: '#2a2d31',
  border: '#373b40',
  text: '#faf7f2',          // warm white
  muted: '#b8b3ab',
  faint: '#9a958d',
  red: theme.colors.primary, // #d11243: buttons and the active step (white text on it is 5.5:1)
  redText: '#ff6b85',        // red for small text on charcoal: readable (about 6:1)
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
