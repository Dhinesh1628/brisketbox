import React, { useEffect, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { easeOut, nativeDriver } from '../Motion';
import { obd } from '../../config/onboardingTheme';

export interface ScreenProps {
  /** True while this is the screen being looked at. */
  active: boolean;
  width: number;
  height: number;
  /** Space the top bar and the bottom bar take up. */
  top: number;
  bottom: number;
  /** The phone is set to reduce motion. */
  still: boolean;
}

/** 0 -> 1 over one second each time the screen becomes the active one (instantly for reduced motion). */
export function useEntrance(active: boolean, still: boolean) {
  const [p] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (active) {
      if (still) { p.setValue(1); return; }
      p.setValue(0);
      const a = Animated.timing(p, { toValue: 1, duration: 1000, delay: 120, easing: easeOut, useNativeDriver: nativeDriver });
      a.start();
      return () => a.stop();
    }
    // reset once the crossfade has hidden the screen, so it plays again next time
    const t = setTimeout(() => p.setValue(0), 600);
    return () => clearTimeout(t);
  }, [active, still, p]);
  return p;
}

/** A slice of an entrance: 0 until `a`, 1 from `b`. */
export const seg = (p: Animated.Value, a: number, b: number) =>
  p.interpolate({ inputRange: [a, b], outputRange: [0, 1], extrapolate: 'clamp' });

/** Text that fades up into place. Runs about half a second inside the one-second entrance. */
export function Rise({ p, a, b, rise = 18, style, children }: { p: Animated.Value; a: number; b: number; rise?: number; style?: object; children: React.ReactNode }) {
  const k = seg(p, a, b);
  return (
    <Animated.View style={[style, { opacity: k, transform: [{ translateY: k.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

let fadeId = 0;
/** A fade between the background colour and clear, drawn once and cached by size. */
export function EdgeFade({ width, height, direction }: { width: number; height: number; direction: 'toBottom' | 'toTop' }) {
  const [id] = useState(() => `obfade${fadeId++}`);
  const solid = direction === 'toBottom';
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', left: 0, [solid ? 'bottom' : 'top']: 0 }} pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={obd.bg} stopOpacity={solid ? 0 : 0.92} />
          <Stop offset={solid ? 0.55 : 1} stopColor={obd.bg} stopOpacity={solid ? 0.8 : 0} />
          <Stop offset="1" stopColor={obd.bg} stopOpacity={solid ? 1 : 0} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} fill={`url(#${id})`} />
    </Svg>
  );
}

/** A slow breathing zoom for photographs. Does nothing when motion is reduced. */
export function useSlowZoom(active: boolean, still: boolean, to = 1.1, ms = 12000) {
  const [z] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active || still) { z.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(z, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: nativeDriver }),
      Animated.timing(z, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: nativeDriver }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [active, still, z, ms]);
  return z.interpolate({ inputRange: [0, 1], outputRange: [1, to] });
}

export const eyebrowStyle = { color: obd.red, fontSize: 12, letterSpacing: 2.2 } as const;
export const Rule = () => <View style={{ width: 28, height: 2, backgroundColor: obd.red }} />;
