import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { font, ob } from '../../config/onboardingTheme';
import { nativeDriver, useReducedMotion } from '../Motion';

export const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function CardTitle({ icon, title, right }: { icon: React.ReactNode; title: string; right?: React.ReactNode }) {
  return (
    <View style={styles.titleRow}>
      {icon}
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      {right}
    </View>
  );
}

export function Chip({ label, active, onPress, style }: { label: string; active: boolean; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed, style]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

/** A button that shrinks a little while held. */
export function PrimaryButton({ label, onPress, loading, disabled, style }: {
  label: string; onPress: () => void; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={({ pressed }) => [styles.primary, disabled && styles.primaryDisabled, pressed && styles.pressed, style]}
    >
      {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>{label}</Text>}
    </Pressable>
  );
}

/** Text that gives a short pulse when its value changes. */
export function Pulse({ children, style }: { children: string; style?: StyleProp<TextStyle> }) {
  const still = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (still) return;
    scale.setValue(1.12);
    const anim = Animated.timing(scale, { toValue: 1, duration: 220, useNativeDriver: nativeDriver });
    anim.start();
    return () => anim.stop();
  }, [children, still, scale]);
  return <Animated.Text style={[style, { transform: [{ scale }] }]}>{children}</Animated.Text>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: ob.bg, borderRadius: 16, borderWidth: 1, borderColor: ob.border, padding: 14, gap: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontFamily: font.bold, fontSize: 15, color: ob.text },
  chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: ob.border, alignItems: 'center', justifyContent: 'center', backgroundColor: ob.bg },
  chipActive: { borderColor: ob.red, backgroundColor: '#FDECF0' },
  chipText: { fontFamily: font.medium, fontSize: 13, color: ob.text, textAlign: 'center' },
  chipTextActive: { fontFamily: font.bold, color: ob.redText },
  primary: { minHeight: 52, borderRadius: 14, backgroundColor: ob.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  primaryDisabled: { opacity: 0.45 },
  primaryText: { fontFamily: font.bold, fontSize: 15, color: '#FFFFFF' },
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
});
