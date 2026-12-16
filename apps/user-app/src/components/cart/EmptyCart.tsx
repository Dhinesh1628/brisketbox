import React from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CalendarClock, Scissors, Snowflake } from 'lucide-react-native';
import { font, ob } from '../../config/onboardingTheme';
import { Reveal } from '../Motion';
import { Recommended } from './Recommended';
import { PrimaryButton } from './ui';

const TRUST = [
  { Icon: Snowflake, label: '0–4°C chilled delivery' },
  { Icon: Scissors, label: 'Freshly prepared cuts' },
  { Icon: CalendarClock, label: 'Flexible delivery slots' },
];

export function EmptyCart({ onShop }: { onShop: () => void }) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Reveal delay={0} rise={14} duration={320}>
        <View style={styles.hero}>
          <View style={styles.photo}>
            <Image source={require('../../../assets/onboarding/delivery-box.webp')} style={styles.photoImage} resizeMode="cover" accessibilityLabel="A BrisketBox delivery box" />
          </View>
          <Text style={styles.title} accessibilityRole="header">Your next feast starts here.</Text>
          <Text style={styles.text}>Discover fresh cuts, seafood and ready-to-cook favourites, delivered chilled to your doorstep.</Text>
          <PrimaryButton label="Explore Fresh Cuts" onPress={onShop} style={styles.cta} />
        </View>
      </Reveal>
      <Reveal delay={120} rise={10}>
        <View style={styles.trust}>
          {TRUST.map(({ Icon, label }) => (
            <View key={label} style={styles.trustItem}>
              <Icon size={20} color={ob.redText} />
              <Text style={styles.trustText}>{label}</Text>
            </View>
          ))}
        </View>
      </Reveal>
      <Recommended />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ob.surface },
  content: { padding: 16, gap: 16, width: '100%', maxWidth: ob.maxWidth, alignSelf: 'center', paddingBottom: 28 },
  hero: { backgroundColor: ob.bg, borderRadius: 24, borderWidth: 1, borderColor: ob.border, padding: 16, alignItems: 'center', gap: 10 },
  photo: { width: '100%', aspectRatio: 1.32, borderRadius: 18, overflow: 'hidden' },
  photoImage: { position: 'absolute', width: '100%', height: '100%' },
  title: { marginTop: 6, fontFamily: font.extrabold, fontSize: 23, lineHeight: 29, color: ob.text, textAlign: 'center' },
  text: { fontFamily: font.regular, fontSize: 14, lineHeight: 21, color: ob.muted, textAlign: 'center' },
  cta: { alignSelf: 'stretch', marginTop: 6 },
  trust: { flexDirection: 'row', gap: 8 },
  trustItem: { flex: 1, alignItems: 'center', gap: 6, backgroundColor: ob.bg, borderRadius: 14, borderWidth: 1, borderColor: ob.border, paddingVertical: 12, paddingHorizontal: 6 },
  trustText: { fontFamily: font.semibold, fontSize: 12, lineHeight: 16, color: ob.text, textAlign: 'center' },
});
