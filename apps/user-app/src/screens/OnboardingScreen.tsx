import React, { useRef, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { View, Text, StyleSheet, Pressable, FlatList, useWindowDimensions } from 'react-native';
import { Store, MapPin, ShieldCheck, ArrowRight } from 'lucide-react-native';
import { theme } from '../theme';

// Three short screens, shown the first time the app opens. Only claims the product can back up.
const SLIDES = [
  {
    key: 'order',
    Icon: Store,
    title: 'Meat, seafood and eggs, delivered',
    body: 'Order from partner butcher shops. Every pack shows its size and price before you add it.',
  },
  {
    key: 'area',
    Icon: MapPin,
    title: 'Bengaluru, Kolkata and Mumbai',
    body: 'Pick your address, we reserve the next delivery slot, and you pay cash when it arrives.',
  },
  {
    key: 'track',
    Icon: ShieldCheck,
    title: 'Track it to your door',
    body: 'Follow your order, then share a 4-digit PIN with the rider at handover so it reaches the right person.',
  },
];

interface OnboardingScreenProps {
  onDone: () => void;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ onDone }) => {
  const { width } = useWindowDimensions();
  const listRef = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);
  const [listHeight, setListHeight] = useState(0);
  const last = index === SLIDES.length - 1;

  // The page follows the scroll position, so swiping and the Next button always agree.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const page = Math.round(e.nativeEvent.contentOffset.x / width);
    if (page >= 0 && page < SLIDES.length && page !== index) setIndex(page);
  };

  const next = () => {
    if (last) {
      onDone();
      return;
    }
    setIndex(index + 1);
    listRef.current?.scrollToOffset({ offset: (index + 1) * width, animated: true });
  };

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <Text style={styles.brand}>
          Brisket<Text style={styles.brandAccent}>Box</Text>
        </Text>
        {!last && (
          <Pressable onPress={onDone} accessibilityRole="button" accessibilityLabel="Skip introduction" hitSlop={12}>
            <Text style={styles.skip}>Skip</Text>
          </Pressable>
        )}
      </View>

      <FlatList
        ref={listRef}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.key}
        style={{ flex: 1 }}
        onLayout={(e) => setListHeight(e.nativeEvent.layout.height)}
        onScroll={onScroll}
        scrollEventThrottle={16}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width, height: listHeight }]}>
            <View style={styles.iconCircle}>
              <item.Icon size={56} color={theme.colors.primary} strokeWidth={1.8} />
            </View>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.body}>{item.body}</Text>
          </View>
        )}
      />

      <View style={styles.bottom}>
        <View style={styles.dots}>
          {SLIDES.map((s, i) => (
            <View key={s.key} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
        <Pressable style={styles.cta} onPress={next} accessibilityRole="button">
          <Text style={styles.ctaText}>{last ? 'Start shopping' : 'Next'}</Text>
          <ArrowRight size={18} color="#ffffff" strokeWidth={2.5} />
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.surface },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 12,
  },
  brand: { fontSize: 22, fontWeight: '800', color: theme.colors.navy },
  brandAccent: { color: theme.colors.primary },
  skip: { fontSize: 15, fontWeight: '600', color: theme.colors.textSecondary },
  slide: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 36 },
  iconCircle: {
    width: 132,
    height: 132,
    borderRadius: 66,
    backgroundColor: theme.colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 36,
  },
  title: { fontSize: 28, fontWeight: '800', color: theme.colors.navy, textAlign: 'center', lineHeight: 34 },
  body: { fontSize: 16, color: theme.colors.textSecondary, textAlign: 'center', lineHeight: 24, marginTop: 14 },
  bottom: { paddingHorizontal: 24, paddingBottom: 28, gap: 22 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.border },
  dotActive: { width: 24, backgroundColor: theme.colors.primary },
  cta: {
    backgroundColor: theme.colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: { color: '#ffffff', fontSize: 17, fontWeight: '700' },
});
