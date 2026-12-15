import React, { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { font, obd } from '../../config/onboardingTheme';
import { easeOut, nativeDriver } from '../Motion';
import { EdgeFade, Rise, ScreenProps, eyebrowStyle, useEntrance } from './shared';

const CUTS = [
  { key: 'curry', name: 'Curry Cut', note: 'Mutton, for slow cooking', alt: 'Mutton curry cut on a banana leaf', img: require('../../../assets/onboarding/ob-curry.webp') as number },
  { key: 'boneless', name: 'Boneless', note: 'Chicken, the everyday favourite', alt: 'Boneless chicken breast fillets', img: require('../../../assets/onboarding/ob-boneless.webp') as number },
  { key: 'steaks', name: 'Steaks', note: 'Surmai, for the grill', alt: 'Surmai steaks on ice', img: require('../../../assets/onboarding/ob-steaks.webp') as number },
];

/** Screen 2: appreciate the preparation. Tap a cut and its photograph slides and settles into the frame. */
export default function CutsScreen({ active, width, height, top, bottom, still }: ScreenProps) {
  const p = useEntrance(active, still);
  const [sel, setSel] = useState(0);
  const [shown] = useState(() => CUTS.map((_, i) => new Animated.Value(i === 0 ? 1 : 0)));
  const [tab] = useState(() => new Animated.Value(0));

  // Back to the first cut whenever the screen is entered again.
  useEffect(() => {
    if (!active) return;
    return () => { setSel(0); shown.forEach((v, i) => v.setValue(i === 0 ? 1 : 0)); tab.setValue(0); };
  }, [active, shown, tab]);

  const choose = (i: number) => {
    if (i === sel) return;
    setSel(i);
    const ms = still ? 0 : 1;
    shown.forEach((v, k) => Animated.timing(v, {
      toValue: k === i ? 1 : 0, duration: (k === i ? 700 : 450) * ms, easing: k === i ? easeOut : Easing.in(Easing.quad), useNativeDriver: nativeDriver,
    }).start());
    Animated.timing(tab, { toValue: i, duration: 420 * ms, easing: easeOut, useNativeDriver: nativeDriver }).start();
  };

  const frameW = width - 36;
  const frameH = Math.max(150, Math.min(340, height - top - bottom - 330));
  const tabW = (width - 48) / CUTS.length;
  const frameIn = p.interpolate({ inputRange: [0, 0.8], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <View style={[StyleSheet.absoluteFill, { paddingTop: top, paddingBottom: bottom }]}>
      <View style={{ paddingHorizontal: 24 }}>
        <Rise p={p} a={0.1} b={0.6} rise={14}>
          <Text style={[eyebrowStyle, { fontFamily: font.bold }]}>02  THE CRAFT OF CUTTING</Text>
        </Rise>
        <Rise p={p} a={0.2} b={0.7} style={{ marginTop: 10 }}>
          <Text style={styles.title} accessibilityRole="header">Every Cut{'\n'}Has Its Purpose.</Text>
        </Rise>
      </View>

      {/* the photograph, bled off the right edge */}
      <Animated.View
        style={[styles.frame, { width: frameW, height: frameH, opacity: frameIn, transform: [{ translateX: frameIn.interpolate({ inputRange: [0, 1], outputRange: [36, 0] }) }] }]}
        accessible accessibilityLabel={CUTS[sel].alt}
      >
        {CUTS.map((c, i) => (
          <Animated.Image
            key={c.key}
            source={c.img}
            resizeMode="cover"
            style={[StyleSheet.absoluteFill, {
              width: frameW, height: frameH, zIndex: i === sel ? 2 : 1,
              opacity: shown[i],
              transform: [
                { scale: shown[i].interpolate({ inputRange: [0, 1], outputRange: [1.14, 1] }) },
                { translateX: shown[i].interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) },
              ],
            }]}
          />
        ))}
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 90, zIndex: 4 }} pointerEvents="none"><EdgeFade width={frameW} height={90} direction="toBottom" /></View>
        <View style={styles.caption} pointerEvents="none">
          {CUTS.map((c, i) => (
            <Animated.Text key={c.key} style={[styles.captionText, { opacity: shown[i], position: 'absolute', left: 0, bottom: 0 }]}>{c.note}</Animated.Text>
          ))}
        </View>
      </Animated.View>

      {/* the three cuts, set as an index rather than buttons */}
      <Rise p={p} a={0.4} b={0.9} style={{ marginTop: 18, paddingHorizontal: 24 }}>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row' }}>
          {CUTS.map((c, i) => (
            <Pressable
              key={c.key}
              onPress={() => choose(i)}
              accessibilityRole="tab"
              accessibilityState={{ selected: sel === i }}
              accessibilityLabel={c.name}
              style={{ width: tabW, paddingVertical: 8, minHeight: 48 }}
            >
              <Text style={[styles.tabNo, sel === i && { color: obd.red }]}>0{i + 1}</Text>
              <Text style={[styles.tabName, sel === i && { color: obd.text }]} numberOfLines={1}>{c.name}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ height: 1, backgroundColor: obd.line }}>
          <Animated.View style={{ width: tabW, height: 2, marginTop: -0.5, backgroundColor: obd.red, transform: [{ translateX: tab.interpolate({ inputRange: [0, 1, 2], outputRange: [0, tabW, tabW * 2] }) }] }} />
        </View>
      </Rise>

      <View style={{ paddingHorizontal: 24, marginTop: 16 }}>
        <Rise p={p} a={0.5} b={1} rise={12}>
          <Text style={styles.body}>Curry cut for slow cooking. Steaks for the grill. Boneless for the everyday favourite.</Text>
          <Text style={styles.support}>Your kitchen. Your choice. Your cut.</Text>
        </Rise>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { color: obd.text, fontSize: 31, lineHeight: 37, fontFamily: font.extrabold, letterSpacing: -0.8 },
  frame: { alignSelf: 'flex-end', marginTop: 18, overflow: 'hidden', backgroundColor: '#1A1D24' },
  caption: { position: 'absolute', left: 18, right: 18, bottom: 14, height: 20, zIndex: 5 },
  captionText: { color: obd.text, fontFamily: font.semibold, fontSize: 13, letterSpacing: 0.4 },
  tabNo: { color: '#6F7686', fontFamily: font.bold, fontSize: 11, letterSpacing: 1.6 },
  tabName: { color: '#8C93A3', fontFamily: font.bold, fontSize: 15, marginTop: 2 },
  body: { color: obd.muted, fontSize: 15, lineHeight: 22, fontFamily: font.regular },
  support: { color: obd.text, fontSize: 15, lineHeight: 22, fontFamily: font.semibold, marginTop: 8 },
});
