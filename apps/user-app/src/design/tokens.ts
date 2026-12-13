/**
 * BrisketBox Premium Design Tokens - Light Theme
 * Modern Indian meat & seafood commerce app design system.
 */

// ============================================================================
// BRAND COLOR PALETTE
// ============================================================================

export const brand = {
  // Primary brand red
  primary: {
    50: '#FFF1F3',
    100: '#FFE3E6',
    200: '#FFC7CD',
    300: '#FF9CA8',
    400: '#FF6B7A',
    500: '#E31845',      // Primary brand color
    600: '#C4153C',
    700: '#A01132',
    800: '#7D0E27',
    900: '#630C1F',
    950: '#3A0712',
  },

  // Neutral grays
  neutral: {
    50: '#F7F8FA',       // Secondary background
    100: '#EEF0F3',
    200: '#DCE1E8',
    300: '#BBC4D1',
    400: '#949FB0',
    500: '#6E7A8E',
    600: '#5A667B',
    700: '#4A5466',
    800: '#3D4554',
    900: '#2D3340',
    950: '#1E222C',
    990: '#171923',      // Primary text
  },

  // Success green
  success: {
    50: '#F0FDF4',
    100: '#DCFCE7',
    200: '#BBF7D0',
    300: '#86EFAC',
    400: '#4ADE80',
    500: '#22C55E',
    600: '#16A34A',
    700: '#15803D',
    800: '#166534',
    900: '#14532D',
  },

  // Warning amber
  warning: {
    50: '#FFFBEB',
    100: '#FEF3C7',
    200: '#FDE68A',
    300: '#FCD34D',
    400: '#FBBF24',
    500: '#F59E0B',
    600: '#D97706',
    700: '#B45309',
    800: '#92400E',
    900: '#78350F',
  },

  // Info blue (cold chain)
  info: {
    50: '#EFF6FF',
    100: '#DBEAFE',
    200: '#BFDBFE',
    300: '#93C5FD',
    400: '#60A5FA',
    500: '#3B82F6',
    600: '#2563EB',
    700: '#1D4ED8',
    800: '#1E40AF',
    900: '#1E3A8A',
  },

  // White
  white: '#FFFFFF',
  black: '#000000',
} as const;

// ============================================================================
// SEMANTIC COLOR ALIASES (what components actually use)
// ============================================================================

export const colors = {
  // Brand
  primary: brand.primary[500],           // #E31845
  primaryHover: brand.primary[600],
  primaryActive: brand.primary[700],
  primaryLight: brand.primary[50],       // #FFF1F3
  primaryMuted: brand.primary[100],      // #FFE3E6
  primaryContainer: brand.primary[50],

  // Surfaces - Light theme
  bg: brand.white,                       // #FFFFFF
  bgElevated: brand.neutral[50],         // #F7F8FA
  bgHigher: brand.neutral[100],
  surface: brand.white,
  surfaceHover: brand.neutral[50],
  surfacePressed: brand.neutral[100],
  surfaceSubtle: brand.neutral[100],

  // Borders
  border: 'rgba(23, 25, 35, 0.08)',      // neutral-990 / 8%
  borderStrong: 'rgba(23, 25, 35, 0.14)',
  borderFocus: brand.primary[500],
  borderError: brand.primary[500],

  // Text
  text: brand.neutral[990],              // #171923
  textPrimary: brand.neutral[990],
  textSecondary: '#687386',              // #687386
  textTertiary: brand.neutral[500],      // #6E7A8E
  textInverse: brand.white,
  textLink: brand.primary[600],
  textOnPrimary: brand.white,

  // Legacy aliases (for backward compatibility)
  textMuted: '#687386',
  navy: brand.neutral[990],
  navyMuted: '#687386',
  danger: brand.primary[500],

  // Status
  success: brand.success[600],           // #16A34A
  successLight: brand.success[50],
  successContainer: brand.success[50],
  warning: brand.warning[600],
  warningLight: brand.warning[50],
  warningContainer: brand.warning[50],
  error: brand.primary[500],
  errorLight: brand.primary[50],
  errorContainer: brand.primary[50],

  // Functional
  emerald: brand.success[600],
  emeraldLight: brand.success[50],
  amber: brand.warning[600],
  amberLight: brand.warning[50],
  sky: brand.info[600],
  skyLight: brand.info[50],
  coldChain: brand.info[600],
  coldChainContainer: brand.info[50],
  fresh: brand.success[600],

  // Overlay
  overlay: 'rgba(23, 25, 35, 0.5)',
  overlayStrong: 'rgba(23, 25, 35, 0.7)',
  scrim: 'rgba(23, 25, 35, 0.3)',

  // Dark theme (not used, kept for reference)
  dark: {
    bg: brand.neutral[950],
    bgElevated: brand.neutral[900],
    bgHigher: brand.neutral[800],
    surface: brand.neutral[900],
    surfaceHover: brand.neutral[800],
    surfacePressed: brand.neutral[700],
    surfaceSubtle: brand.neutral[800],
    border: 'rgba(255, 255, 255, 0.12)',
    borderStrong: 'rgba(255, 255, 255, 0.20)',
    text: brand.white,
    textPrimary: brand.white,
    textSecondary: 'rgba(255, 255, 255, 0.72)',
    textTertiary: 'rgba(255, 255, 255, 0.48)',
    textInverse: brand.neutral[950],
  },
} as const;

// ============================================================================
// TYPOGRAPHY
// ============================================================================

export const typography = {
  fontFamily: {
    regular: 'Inter_400Regular',
    medium: 'Inter_500Medium',
    semiBold: 'Inter_600SemiBold',
    bold: 'Inter_700Bold',
    extraBold: 'Inter_800ExtraBold',
    display: 'Inter_700Bold',
  },

  weight: {
    regular: '400',
    medium: '500',
    semiBold: '600',
    bold: '700',
    extraBold: '800',
  },

  size: {
    xs: 11,
    sm: 12,
    base: 13,
    md: 14,
    lg: 15,
    xl: 16,
    '2xl': 18,
    '3xl': 20,
    '4xl': 24,
    '5xl': 30,
    '6xl': 36,
    '7xl': 44,
    '8xl': 56,
  },

  lineHeight: {
    tight: 1.15,
    snug: 1.3,
    normal: 1.5,
    relaxed: 1.65,
    loose: 1.8,
  },

  letterSpacing: {
    tight: -0.5,
    normal: 0,
    wide: 0.3,
    wider: 0.8,
    caps: 1.2,
  },

  styles: {
    displayLarge: { fontSize: 56, lineHeight: 64, fontWeight: '800', letterSpacing: -0.5 },
    displayMedium: { fontSize: 44, lineHeight: 52, fontWeight: '800', letterSpacing: -0.3 },
    displaySmall: { fontSize: 36, lineHeight: 44, fontWeight: '700', letterSpacing: -0.2 },

    headlineLarge: { fontSize: 30, lineHeight: 38, fontWeight: '700', letterSpacing: -0.2 },
    headlineMedium: { fontSize: 24, lineHeight: 32, fontWeight: '700', letterSpacing: -0.1 },
    headlineSmall: { fontSize: 20, lineHeight: 28, fontWeight: '700', letterSpacing: 0 },

    titleLarge: { fontSize: 18, lineHeight: 24, fontWeight: '600', letterSpacing: 0 },
    titleMedium: { fontSize: 16, lineHeight: 22, fontWeight: '600', letterSpacing: 0.1 },
    titleSmall: { fontSize: 14, lineHeight: 20, fontWeight: '600', letterSpacing: 0.1 },

    bodyLarge: { fontSize: 16, lineHeight: 24, fontWeight: '400', letterSpacing: 0 },
    bodyMedium: { fontSize: 14, lineHeight: 22, fontWeight: '400', letterSpacing: 0.1 },
    bodySmall: { fontSize: 12, lineHeight: 18, fontWeight: '400', letterSpacing: 0.2 },

    labelLarge: { fontSize: 14, lineHeight: 20, fontWeight: '500', letterSpacing: 0.1 },
    labelMedium: { fontSize: 12, lineHeight: 18, fontWeight: '500', letterSpacing: 0.3 },
    labelSmall: { fontSize: 11, lineHeight: 16, fontWeight: '500', letterSpacing: 0.5 },

    priceLarge: { fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -0.3 },
    priceMedium: { fontSize: 20, lineHeight: 26, fontWeight: '700', letterSpacing: -0.1 },
    priceSmall: { fontSize: 16, lineHeight: 22, fontWeight: '700', letterSpacing: 0 },
    code: { fontSize: 24, lineHeight: 32, fontWeight: '700', letterSpacing: 4 },
    overline: { fontSize: 10, lineHeight: 16, fontWeight: '600', letterSpacing: 1.5, textTransform: 'uppercase' as const },
    caption: { fontSize: 11, lineHeight: 16, fontWeight: '400', letterSpacing: 0.3 },
  },
} as const;

// ============================================================================
// SPACING - 4px base unit
// ============================================================================

export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  7: 28,
  8: 32,
  9: 36,
  10: 40,
  11: 44,
  12: 48,
  14: 56,
  16: 64,
  20: 80,
  24: 96,
  32: 128,
} as const;

export const space = {
  none: spacing[0],
  xxxs: spacing[1],
  xxs: spacing[2],
  xs: spacing[3],
  sm: spacing[4],
  md: spacing[6],
  lg: spacing[8],
  xl: spacing[10],
  xxl: spacing[12],
  xxxl: spacing[16],
} as const;

// ============================================================================
// BORDER RADIUS
// ============================================================================

export const radius = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  full: 9999,
  pill: 9999,
} as const;

// ============================================================================
// ELEVATION / SHADOWS
// ============================================================================

const SHADOW_COLOR = '#171923';

export const elevation = {
  none: {
    shadowColor: SHADOW_COLOR,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },

  level1: {
    shadowColor: SHADOW_COLOR,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },

  level2: {
    shadowColor: SHADOW_COLOR,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },

  level3: {
    shadowColor: SHADOW_COLOR,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },

  level4: {
    shadowColor: SHADOW_COLOR,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.10,
    shadowRadius: 16,
    elevation: 8,
  },

  level5: {
    shadowColor: SHADOW_COLOR,
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.12,
    shadowRadius: 32,
    elevation: 16,
  },

  primary: {
    shadowColor: brand.primary[500],
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 4,
  },
} as const;

// ============================================================================
// MOTION / ANIMATION
// ============================================================================

export const motion = {
  duration: {
    instant: 0,
    fast: 120,
    normal: 200,
    slow: 300,
    slower: 400,
    slowest: 500,
  },

  easing: {
    standard: 'cubic-bezier(0.2, 0, 0, 1)',
    accelerate: 'cubic-bezier(0.4, 0, 1, 1)',
    decelerate: 'cubic-bezier(0, 0, 0.2, 1)',
    spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  },

  spring: {
    gentle: { damping: 20, stiffness: 150 },
    snappy: { damping: 15, stiffness: 200 },
    stiff: { damping: 25, stiffness: 300 },
    bouncy: { damping: 10, stiffness: 180 },
  },
} as const;

// ============================================================================
// BREAKPOINTS
// ============================================================================

export const breakpoints = {
  sm: 375,
  md: 428,
  lg: 520,
  xl: 768,
  '2xl': 1024,
} as const;

// ============================================================================
// Z-INDEX
// ============================================================================

export const zIndex = {
  base: 0,
  dropdown: 100,
  sticky: 200,
  fixed: 300,
  modalBackdrop: 400,
  modal: 500,
  popover: 600,
  tooltip: 700,
  toast: 800,
  loading: 900,
} as const;

// ============================================================================
// ICON SIZES
// ============================================================================

export const iconSize = {
  xs: 12,
  sm: 16,
  md: 20,
  lg: 24,
  xl: 28,
  '2xl': 32,
  '3xl': 40,
} as const;

// ============================================================================
// TOUCH TARGETS
// ============================================================================

export const touchTarget = {
  min: 44,
  comfortable: 48,
  spacious: 56,
} as const;

// ============================================================================
// EXPORT ALL
// ============================================================================

export const design = {
  colors,
  brand,
  typography,
  spacing,
  space,
  radius,
  elevation,
  motion,
  breakpoints,
  zIndex,
  iconSize,
  touchTarget,
} as const;

export type DesignTokens = typeof design;