import React, { Suspense, useEffect, useRef, useState } from 'react';
import type { GestureResponderEvent } from 'react-native';
import { Animated, BackHandler, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft } from 'lucide-react-native';
import { font, ob, obd } from '../config/onboardingTheme';
import { easeOut, nativeDriver, useReducedMotion } from '../components/Motion';
import type { ScreenProps } from '../components/onboarding/shared';

// Three welcome screens that tell one story: want the food, appreciate the preparation, trust the delivery.
// Screens 2 and 3 (and the 3D box on screen 3) are loaded only when they are about to be seen.
const FreshScreen = React.lazy(() => import('../components/onboarding/FreshScreen'));
const CutsScreen = React.lazy(() => import('../components/onboarding/CutsScreen'));
const ColdChainScreen = React.lazy(() => import('../components/onboarding/ColdChainScreen'));
const SCREENS: React.ComponentType<ScreenProps>[] = [FreshScreen, CutsScreen, ColdChainScreen];
const LOGO = require('../../assets/logo-dark.png') as number;

const FADE_MS = 420;
const FOOT_H = 58;

interface OnboardingScreenProps {
  /** Called when the person finishes the last screen or skips. */
  onDone: () => void;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ onDone }) => {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const pageW = Math.min(width, ob.maxWidth);
  const [index, setIndex] = useState(0);
  const [mounted, setMounted] = useState([true, false, false]);
  const [fades] = useState(() => SCREENS.map((_, i) => new Animated.Value(i === 0 ? 1 : 0)));
  const [prog] = useState(() => new Animated.Value(0));
  const last = index === SCREENS.length - 1;

  const top = insets.top + 56;
  const footBottom = Math.max(insets.bottom, 14) + 14;
  const bottom = FOOT_H + footBottom + 18;

  const goTo = (to: number) => {
    if (to < 0 || to >= SCREENS.length || to === index) return;
    setMounted((m) => m.map((v, i) => v || i === to));
    setIndex(to);
    const ms = still ? 0 : FADE_MS;
    SCREENS.forEach((_, i) => Animated.timing(fades[i], { toValue: i === to ? 1 : 0, duration: ms, easing: easeOut, useNativeDriver: nativeDriver }).start());
    Animated.timing(prog, { toValue: to, duration: ms, easing: easeOut, useNativeDriver: false }).start();
  };
  const next = () => (last ? onDone() : goTo(index + 1));

  // Once a screen is on show, the next one is prepared quietly behind it so its photographs are ready.
  useEffect(() => {
    if (index + 1 >= SCREENS.length) return;
    const t = setTimeout(() => setMounted((m) => m.map((v, i) => v || i === index + 1)), 900);
    return () => clearTimeout(t);
  }, [index]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (index > 0) { goTo(index - 1); return true; }
      return false;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // Swipe left for next, right for back.
  const touch = useRef({ x: 0, y: 0 });
  const onTouchStart = (e: GestureResponderEvent) => { touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }; };
  const onTouchEnd = (e: GestureResponderEvent) => {
    const dx = e.nativeEvent.pageX - touch.current.x, dy = e.nativeEvent.pageY - touch.current.y;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 2) goTo(index + (dx < 0 ? 1 : -1));
  };

  const segW = (pageW - 48 - 2 * 6) / SCREENS.length;
  const screenProps = { width: pageW, height, top, bottom, still };

  return (
    <View style={styles.root} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <StatusBar style="light" />
      <View style={{ width: pageW, height, alignSelf: 'center', overflow: 'hidden' }}>
        {SCREENS.map((Screen, i) => mounted[i] && (
          <Animated.View key={i} style={[StyleSheet.absoluteFill, { opacity: fades[i] }]} pointerEvents={i === index ? 'auto' : 'none'}
            accessibilityElementsHidden={i !== index} importantForAccessibility={i === index ? 'auto' : 'no-hide-descendants'}>
            <Suspense fallback={null}>
              <Screen {...screenProps} active={i === index} />
            </Suspense>
          </Animated.View>
        ))}

        {/* top: wordmark, progress, skip */}
        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
          <Image source={LOGO} style={{ width: 118, height: 118 * (160 / 920) }} resizeMode="contain" accessibilityLabel="BrisketBox" />
          <Pressable onPress={onDone} accessibilityRole="button" accessibilityLabel="Skip introduction" hitSlop={10} style={styles.skip}>
            <Text style={styles.skipText}>Skip</Text>
          </Pressable>
        </View>
        <View style={[styles.progress, { top: insets.top + 46 }]} accessible accessibilityLabel={`Step ${index + 1} of ${SCREENS.length}`} pointerEvents="none">
          {SCREENS.map((_, i) => (
            <View key={i} style={{ width: segW, height: 2, backgroundColor: 'rgba(255,255,255,0.22)', overflow: 'hidden' }}>
              <Animated.View style={{ height: 2, backgroundColor: obd.red, width: prog.interpolate({ inputRange: [i - 1, i], outputRange: [0, segW], extrapolate: 'clamp' }) }} />
            </View>
          ))}
        </View>

        {/* bottom: back and next */}
        <View style={[styles.footer, { paddingBottom: footBottom }]}>
          {index > 0 && (
            <Pressable onPress={() => goTo(index - 1)} accessibilityRole="button" accessibilityLabel="Back" style={styles.back}>
              <ChevronLeft size={22} color={obd.text} />
            </Pressable>
          )}
          <Pressable
            onPress={next}
            accessibilityRole="button"
            accessibilityLabel={last ? 'Explore BrisketBox' : 'Next'}
            style={({ pressed }) => [styles.cta, pressed && { backgroundColor: obd.redDeep, transform: [{ scale: 0.985 }] }]}
          >
            <Text style={styles.ctaText}>{last ? 'Explore BrisketBox →' : 'Next'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: obd.bg },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 24, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  skip: { minHeight: 44, minWidth: 48, alignItems: 'flex-end', justifyContent: 'center' },
  skipText: { color: obd.text, fontFamily: font.semibold, fontSize: 14, letterSpacing: 0.4 },
  progress: { position: 'absolute', left: 24, right: 24, flexDirection: 'row', gap: 6 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 24, paddingTop: 10, flexDirection: 'row', gap: 10 },
  back: { width: FOOT_H, height: FOOT_H, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', borderRadius: 4 },
  cta: { flex: 1, height: FOOT_H, backgroundColor: obd.red, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: '#FFFFFF', fontFamily: font.bold, fontSize: 16, letterSpacing: 0.3 },
});
