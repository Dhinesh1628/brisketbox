import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Star } from 'lucide-react-native';
import { ob, font } from '../config/onboardingTheme';

/** Five tappable stars. Each is a 44-point target, so a thumb can pick one. */
export function StarRow({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label} numberOfLines={2}>{label}</Text>
      <View style={styles.stars} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            style={styles.star}
            onPress={() => onChange(n)}
            accessibilityRole="radio"
            accessibilityState={{ checked: value === n }}
            accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}
          >
            <Star size={26} color={n <= value ? '#F5A524' : ob.border} fill={n <= value ? '#F5A524' : 'transparent'} strokeWidth={1.8} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  label: { flex: 1, fontSize: 13, lineHeight: 18, fontFamily: font.semibold, color: ob.text },
  stars: { flexDirection: 'row' },
  star: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
});
