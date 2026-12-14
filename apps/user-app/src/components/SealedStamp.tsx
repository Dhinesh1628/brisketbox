import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { easeOut, nativeDriver } from './Motion';
import { ob, font } from '../config/onboardingTheme';

/** Shown for a moment after signing in: a red seal is stamped down and a ring ripples out from it. */
export function SealedStamp() {
  const [veil] = useState(() => new Animated.Value(0));
  const [stamp] = useState(() => new Animated.Value(0));
  const [ring] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(veil, { toValue: 1, duration: 160, easing: easeOut, useNativeDriver: nativeDriver }),
      Animated.sequence([
        Animated.delay(80),
        Animated.timing(stamp, { toValue: 1, duration: 220, easing: Easing.out(Easing.back(1.4)), useNativeDriver: nativeDriver }),
        Animated.timing(ring, { toValue: 1, duration: 380, easing: easeOut, useNativeDriver: nativeDriver }),
      ]),
    ]);
    anim.start();
    return () => anim.stop();
  }, [veil, stamp, ring]);

  return (
    <Animated.View style={[styles.veil, { opacity: veil }]} accessibilityLiveRegion="assertive">
      <View style={styles.center}>
        <Animated.View
          style={[styles.ring, {
            opacity: ring.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 0.6, 0] }),
            transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }],
          }]}
        />
        <Animated.View
          style={[styles.seal, {
            opacity: stamp.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
            transform: [
              { scale: stamp.interpolate({ inputRange: [0, 1], outputRange: [1.35, 1] }) },
              { rotate: stamp.interpolate({ inputRange: [0, 1], outputRange: ['-10deg', '0deg'] }) },
            ],
          }]}
        >
          <View style={styles.sealInner}>
            <Check size={40} color="#ffffff" strokeWidth={3} />
          </View>
        </Animated.View>
      </View>
      <Animated.View style={{ opacity: stamp, alignItems: 'center' }}>
        <Text style={styles.title}>Sealed!</Text>
        <Text style={styles.sub}>You&apos;re signed in.</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  veil: {
    position: 'absolute', top: 0, bottom: 0, left: 0, right: 0,
    backgroundColor: ob.bg, alignItems: 'center', justifyContent: 'center', gap: 18,
  },
  center: { width: 104, height: 104, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 104, height: 104, borderRadius: 52, borderWidth: 3, borderColor: ob.red },
  seal: { width: 104, height: 104, borderRadius: 52, backgroundColor: ob.red, alignItems: 'center', justifyContent: 'center' },
  sealInner: {
    width: 86, height: 86, borderRadius: 43, borderWidth: 2, borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.75)', alignItems: 'center', justifyContent: 'center',
  },
  title: { fontSize: 24, lineHeight: 30, fontFamily: font.extrabold, color: ob.text },
  sub: { fontSize: 14, lineHeight: 20, fontFamily: font.regular, color: ob.muted },
});
