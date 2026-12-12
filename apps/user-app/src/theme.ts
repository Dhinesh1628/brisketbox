export const theme = {
  colors: {
    primary: '#F26B1D',       // BrisketBox Burnt Orange
    primaryHover: '#D95A12',
    primaryLight: '#2B1910',
    primaryMuted: '#3B2214',
    
    navy: '#FFFFFF',          // Primary Headings on Dark Obsidian
    navyMuted: '#CBD5E1',
    
    emerald: '#10b981',       // Fresh Quality Green / Safe Temp
    emeraldLight: '#06281E',
    
    amber: '#f59e0b',         // Warning / Transit
    amberLight: '#2A1E08',
    
    sky: '#38bdf8',           // ThermalVault Cold Chain Blue
    skyLight: '#0C2336',
    
    bg: '#0D0E11',            // Deep Obsidian Background
    surface: '#1A1B20',       // Card & Input Surface
    surfaceSubtle: '#22242A',
    
    text: '#FFFFFF',
    textSecondary: '#A8ACB3',
    textMuted: '#7E838C',
    
    border: '#2A2C32',
    borderStrong: '#3A3D45',
    
    danger: '#f87171',
  },
  typography: {
    brand: 'Inter_400Regular',
    fontRegular: 'Inter_400Regular',
    fontMedium: 'Inter_500Medium',
    fontSemi: 'Inter_600SemiBold',
    fontBold: 'Inter_700Bold',
    fontExtra: 'Inter_800ExtraBold',
    weightBold: '700' as const,
    weightSemi: '600' as const,
    weightMedium: '500' as const,
    weightRegular: '400' as const,
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
  },
  radius: {
    sm: 6,
    md: 10,
    lg: 14,
    xl: 20,
    full: 9999,
  },
  shadow: {
    card: {
      shadowColor: '#0f172a',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 6,
      elevation: 2,
    },
    floating: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.12,
      shadowRadius: 12,
      elevation: 6,
    },
  },
};
