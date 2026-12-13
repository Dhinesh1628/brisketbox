/**
 * BrisketBox Theme - Legacy compatibility layer
 * Re-exports design tokens for backward compatibility
 */

import { design } from './design/tokens';

// Legacy theme object (for existing components)
export const theme = {
  colors: design.colors,
  typography: {
    brand: design.typography.fontFamily.display,
    fontRegular: design.typography.fontFamily.regular,
    fontMedium: design.typography.fontFamily.medium,
    fontSemi: design.typography.fontFamily.semiBold,
    fontBold: design.typography.fontFamily.bold,
    fontExtra: design.typography.fontFamily.extraBold,
    fontFamily: design.typography.fontFamily,
    weight: design.typography.weight,
    // Backward compatibility
    weightBold: design.typography.weight.bold,
    weightSemi: design.typography.weight.semiBold,
    weightMedium: design.typography.weight.medium,
    weightRegular: design.typography.weight.regular,
  },
  spacing: {
    xs: design.space.xs,
    sm: design.space.sm,
    md: design.space.md,
    lg: design.space.lg,
    xl: design.space.xl,
    xxl: design.space.xxl,
  },
  radius: {
    xs: design.radius.xs,
    sm: design.radius.sm,
    md: design.radius.md,
    lg: design.radius.lg,
    xl: design.radius.xl,
    full: design.radius.full,
  },
  shadow: {
    card: design.elevation.level2,
    floating: design.elevation.level4,
    level1: design.elevation.level1,
    level2: design.elevation.level2,
    level3: design.elevation.level3,
    level4: design.elevation.level4,
    level5: design.elevation.level5,
    primary: design.elevation.primary,
  },
  // New design system additions
  design,
} as const;

export type Theme = typeof theme;