import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { theme } from '../theme';

interface LogoProps {
  width?: number;
  onDark?: boolean;
  stacked?: boolean;
  subtitle?: string;
}

/** Minimalist geometric bull head emblem + two-tone BrisketBox wordmark. */
export default function Logo({ width = 160, stacked = false, subtitle }: LogoProps) {
  const iconSize = stacked ? Math.round(width * 0.28) : Math.round(width * 0.19);
  const fontSize = stacked ? Math.round(width * 0.145) : Math.round(width * 0.125);

  return (
    <View
      style={[styles.wrap, stacked ? styles.stacked : styles.inline]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="BrisketBox"
    >
      <Svg width={iconSize} height={iconSize} viewBox="0 0 64 64" fill="none">
        {/* Stylized bull horns & head */}
        <Path
          d="M11 12c-2 9 2 17 10 21l3 16c1 3 4 5 8 5s7-2 8-5l3-16c8-4 12-12 10-21-2 6-7 10-14 11l-7-2-7 2c-7-1-12-5-14-11z"
          fill={theme.colors.primary}
        />
        <Path
          d="M25 36l2 4h10l2-4"
          stroke="#0D0E11"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      <View style={stacked ? styles.textCenter : undefined}>
        <Text style={[styles.wordmark, { fontSize }]}>
          <Text style={styles.wordWhite}>Brisket</Text>
          <Text style={styles.wordOrange}>Box</Text>
        </Text>
        {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
  },
  inline: {
    flexDirection: 'row',
    gap: 8,
  },
  stacked: {
    flexDirection: 'column',
    gap: 8,
  },
  textCenter: {
    alignItems: 'center',
  },
  wordmark: {
    fontFamily: theme.typography.fontExtra,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  wordWhite: {
    color: '#FFFFFF',
  },
  wordOrange: {
    color: theme.colors.primary,
  },
  subtitle: {
    color: '#A8ACB3',
    fontSize: 13,
    fontFamily: theme.typography.fontMedium,
    marginTop: 4,
  },
});
