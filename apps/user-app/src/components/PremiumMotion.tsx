import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, PressableProps, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { easeOut, nativeDriver, useReducedMotion } from './Motion';
import { haptics } from '../hooks';

/** A grey placeholder with a soft light sweeping across it, so loading feels alive rather than stuck. */
export function Shimmer({ style }: { style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const [x] = useState(() => new Animated.Value(0));
  const [w, setW] = useState(0);
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(Animated.timing(x, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.quad), useNativeDriver: nativeDriver }));
    loop.start();
    return () => loop.stop();
  }, [still, x]);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={[styles.shimmer, style]}>
      {!still && w > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[styles.sweep, { width: w * 0.55, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-w * 0.55, w] }) }, { skewX: '-18deg' }] }]}
        />
      )}
    </View>
  );
}

/** A pressable that springs down a little under the finger and back on release. */
export function PressScale({ style, children, to = 0.96, ...rest }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; to?: number }) {
  const still = useReducedMotion();
  const [s] = useState(() => new Animated.Value(1));
  const go = (v: number) => { if (!still) Animated.spring(s, { toValue: v, speed: 40, bounciness: v === 1 ? 8 : 0, useNativeDriver: nativeDriver }).start(); };
  return (
    <Pressable {...rest} onPressIn={(e) => { go(to); rest.onPressIn?.(e); }} onPressOut={(e) => { go(1); rest.onPressOut?.(e); }}>
      {(state) => (
        <Animated.View style={[style, { transform: [{ scale: s }] }]}>
          {typeof children === 'function' ? children(state) : children}
        </Animated.View>
      )}
    </Pressable>
  );
}

/** Pops a number's badge each time the value goes up. Returns an animated style. */
export function useBump(value: number) {
  const still = useReducedMotion();
  const [s] = useState(() => new Animated.Value(1));
  const last = useRef(value);
  useEffect(() => {
    if (value > last.current && !still) {
      s.setValue(1);
      Animated.sequence([
        Animated.timing(s, { toValue: 1.35, duration: 120, easing: easeOut, useNativeDriver: nativeDriver }),
        Animated.spring(s, { toValue: 1, speed: 24, bounciness: 10, useNativeDriver: nativeDriver }),
      ]).start();
    }
    last.current = value;
  }, [value, still, s]);
  return { transform: [{ scale: s }] };
}

/** Slides a block up into place the first time it appears. */
export function useRiseIn(distance = 24) {
  const still = useReducedMotion();
  const [p] = useState(() => new Animated.Value(still ? 1 : 0));
  useEffect(() => {
    if (still) { p.setValue(1); return; }
    Animated.spring(p, { toValue: 1, speed: 14, bounciness: 6, useNativeDriver: nativeDriver }).start();
  }, [still, p]);
  return { opacity: p, transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }] };
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const BURST = [
  [-46, -40, '#d11243'], [0, -58, '#16a34a'], [46, -38, '#f59e0b'], [58, 4, '#d11243'],
  [42, 46, '#16a34a'], [-2, 60, '#f59e0b'], [-44, 44, '#d11243'], [-60, 2, '#16a34a'],
] as const;

/** Shown for a moment when an order goes through: the ring and tick draw themselves, a soft pulse and a small burst follow. */
export function OrderPlacedCelebration({ onDone }: { onDone: () => void }) {
  const still = useReducedMotion();
  const [ring] = useState(() => new Animated.Value(still ? 1 : 0));
  const [tick] = useState(() => new Animated.Value(still ? 1 : 0));
  const [pop] = useState(() => new Animated.Value(still ? 1 : 0.6));
  const [burst] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });

  useEffect(() => {
    haptics.orderPlaced();
    if (still) { const t = setTimeout(() => done.current(), 900); return () => clearTimeout(t); }
    Animated.sequence([
      Animated.parallel([
        Animated.timing(ring, { toValue: 1, duration: 520, easing: easeOut, useNativeDriver: false }),
        Animated.spring(pop, { toValue: 1, speed: 12, bounciness: 10, useNativeDriver: nativeDriver }),
      ]),
      Animated.parallel([
        Animated.timing(tick, { toValue: 1, duration: 320, easing: easeOut, useNativeDriver: false }),
        Animated.timing(burst, { toValue: 1, duration: 800, easing: easeOut, useNativeDriver: nativeDriver }),
      ]),
      Animated.delay(450),
      Animated.timing(fade, { toValue: 0, duration: 260, useNativeDriver: nativeDriver }),
    ]).start(({ finished }) => { if (finished) done.current(); });
  }, [still, ring, tick, pop, burst, fade]);

  return (
    <Animated.View pointerEvents="none" style={[styles.scrim, { opacity: fade }]}>
      <Animated.View style={[styles.badge, { transform: [{ scale: pop }] }]}>
        <Svg width={64} height={64} viewBox="0 0 52 52" fill="none">
          <AnimatedCircle cx={26} cy={26} r={24} stroke={'#16a34a'} strokeWidth={3} strokeLinecap="round" strokeDasharray="151" strokeDashoffset={ring.interpolate({ inputRange: [0, 1], outputRange: [151, 0] })} />
          <AnimatedPath d="M15 27l8 8 15-17" stroke={'#16a34a'} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="30" strokeDashoffset={tick.interpolate({ inputRange: [0, 1], outputRange: [30, 0] })} />
        </Svg>
      </Animated.View>
      {BURST.map(([dx, dy, c], i) => (
        <Animated.View
          key={i}
          style={[styles.speck, {
            backgroundColor: c,
            opacity: burst.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }),
            transform: [{ translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) }, { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, dy] }) }, { rotate: burst.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${40 + i * 25}deg`] }) }],
          }]}
        />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  shimmer: { backgroundColor: '#ECEDF0', overflow: 'hidden' },
  sweep: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: 'rgba(255,255,255,0.65)' },
  scrim: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.88)', zIndex: 50 },
  badge: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#DCFCE7', alignItems: 'center', justifyContent: 'center' },
  speck: { position: 'absolute', width: 7, height: 7, borderRadius: 2 },
});
