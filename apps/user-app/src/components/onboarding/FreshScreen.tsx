import React from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import { font, obd } from '../../config/onboardingTheme';
import { EdgeFade, Rise, ScreenProps, eyebrowStyle, seg, useEntrance, useSlowZoom } from './shared';

const STEAKS = require('../../../assets/onboarding/ob-steaks.webp') as number;
const BONELESS = require('../../../assets/onboarding/ob-boneless.webp') as number;

/** Screen 1: make people want the food. One big photograph, a second one cutting across its edge. */
export default function FreshScreen({ active, width, height, top, bottom, still }: ScreenProps) {
  const p = useEntrance(active, still);
  const zoom = useSlowZoom(active, still, 1.12);
  const heroH = Math.round(height * 0.56);
  const insetW = Math.round(width * 0.34);
  const insetH = Math.round(insetW * 1.34);

  const reveal = seg(p, 0, 1);
  const heroStyle = {
    opacity: reveal,
    transform: [{ scale: Animated.multiply(reveal.interpolate({ inputRange: [0, 1], outputRange: [1.18, 1] }), zoom) }],
  };
  const insetReveal = seg(p, 0.15, 0.95);

  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={{ height: heroH, overflow: 'hidden' }} accessible accessibilityLabel="Fresh surmai steaks on ice">
        <Animated.Image source={STEAKS} style={[{ width, height: heroH }, heroStyle]} resizeMode="cover" />
        <EdgeFade width={width} height={top + 40} direction="toTop" />
        <EdgeFade width={width} height={heroH * 0.5} direction="toBottom" />
      </View>

      {/* the second photograph breaks out of the first, tucked to the right edge */}
      <Animated.View
        accessible
        accessibilityLabel="Boneless chicken fillets"
        style={[styles.inset, {
          width: insetW, height: insetH, top: heroH - insetH + 6, right: 0, // bottom edge just past the image, so it never reaches the title
          opacity: insetReveal,
          transform: [{ translateX: insetReveal.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }],
        }]}
      >
        <Image source={BONELESS} style={{ width: insetW, height: insetH }} resizeMode="cover" />
      </Animated.View>

      <View style={[styles.copy, { top: heroH - 8, paddingBottom: bottom }]}>
        <Rise p={p} a={0.15} b={0.65} rise={14}>
          <Text style={[eyebrowStyle, { fontFamily: font.bold }]}>01  THE ART OF FRESH CUTS</Text>
        </Rise>
        <Rise p={p} a={0.25} b={0.8} style={{ marginTop: 12 }}>
          <Text style={styles.title} accessibilityRole="header">
            Not Just Meat.{'\n'}<Text style={{ color: obd.muted }}>The Start of a Great Meal.</Text>
          </Text>
        </Rise>
        <Rise p={p} a={0.4} b={0.95} style={{ marginTop: 12 }}>
          <Text style={styles.body}>Carefully selected chicken, mutton and seafood for the meals worth coming home to.</Text>
        </Rise>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  inset: {
    position: 'absolute', overflow: 'hidden', borderLeftWidth: 1, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 18, shadowOffset: { width: -6, height: 10 }, elevation: 12,
  },
  copy: { position: 'absolute', left: 0, right: 0, paddingHorizontal: 24 },
  title: { color: obd.text, fontSize: 31, lineHeight: 37, fontFamily: font.extrabold, letterSpacing: -0.8 },
  body: { color: obd.muted, fontSize: 15.5, lineHeight: 23, fontFamily: font.regular },
});
