import React, { useRef, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { View, Text, StyleSheet, Pressable, FlatList, Image, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../theme';
import { assetUrl } from '../config';

// Three welcome screens, shown the first time the app opens. They are built for the phone (dark,
// one big photo per screen) and only say things the service can back up.
const SLIDES = [
  {
    key: 'order',
    image: '/images/products/prod_6.webp',
    title: 'Meat, fish and eggs,\nordered in a few taps',
    body: 'Partner butcher shops prepare your order. Every pack shows its size and price before you add it.',
  },
  {
    key: 'area',
    image: '/images/products/prod_4.webp',
    title: 'Bengaluru, Kolkata\nand Mumbai',
    body: 'Enter your address, we reserve the next delivery slot, and you choose to pay online or in cash.',
  },
  {
    key: 'track',
    image: '/images/products/prod_1.webp',
    title: 'Follow it to\nyour door',
    body: 'Track your order, then share a 4-digit PIN with the rider at handover so it reaches the right person.',
  },
];

interface OnboardingScreenProps {
  onDone: () => void;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ onDone }) => {
  const { width } = useWindowDimensions();
  const listRef = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);
  const last = index === SLIDES.length - 1;

  // The page follows the scroll position, so swiping and the button always agree.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const page = Math.round(e.nativeEvent.contentOffset.x / width);
    if (page >= 0 && page < SLIDES.length && page !== index) setIndex(page);
  };

  const next = () => {
    if (last) return onDone();
    setIndex(index + 1);
    listRef.current?.scrollToOffset({ offset: (index + 1) * width, animated: true });
  };

  return (
    <View style={styles.container}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.topRow}>
          <Text style={styles.brand}>
            Brisket<Text style={{ color: theme.colors.primary }}>Box</Text>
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
          style={{ flex: 1 }}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(s) => s.key}
          onScroll={onScroll}
          scrollEventThrottle={16}
          renderItem={({ item }) => (
            <View style={[styles.slide, { width }]}>
              <View style={styles.photoFrame}>
                <Image source={{ uri: assetUrl(item.image) }} style={{ width: width - 50, height: 338 }} resizeMode="cover" />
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
            <Text style={styles.ctaText}>{last ? 'Start' : 'Next'}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0b1220' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingTop: 12 },
  brand: { fontSize: 22, fontWeight: '800', color: '#ffffff' },
  skip: { fontSize: 15, fontWeight: '600', color: '#94a3b8' },
  slide: { paddingHorizontal: 24, paddingTop: 18 },
  photoFrame: {
    height: 340,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#1f2a44',
  },
  title: { color: '#ffffff', fontSize: 30, fontWeight: '800', lineHeight: 36, marginTop: 28 },
  body: { color: '#94a3b8', fontSize: 16, lineHeight: 24, marginTop: 12 },
  bottom: { paddingHorizontal: 24, paddingBottom: 20, paddingTop: 12, gap: 20 },
  dots: { flexDirection: 'row', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#334155' },
  dotActive: { width: 26, backgroundColor: theme.colors.primary },
  cta: { backgroundColor: theme.colors.primary, borderRadius: 14, paddingVertical: 17, alignItems: 'center' },
  ctaText: { color: '#ffffff', fontSize: 17, fontWeight: '700' },
});
