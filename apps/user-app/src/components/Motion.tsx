import React, { createContext, useContext, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleProp, ViewStyle } from 'react-native';

// Shared motion settings for moving between the app and the sign-in screens.
export const NAV_MS = 300;
export const easeOut = Easing.out(Easing.cubic);
export const nativeDriver = Platform.OS !== 'web';

// "Reduce motion" (and prefers-reduced-motion on web), read once at start so the first screen already knows.
let reduced = false;
const listeners = new Set<(v: boolean) => void>();
const update = (v: boolean) => { reduced = v; listeners.forEach((l) => l(v)); };
AccessibilityInfo.isReduceMotionEnabled().then(update).catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', update);

export function useReducedMotion() {
  const [value, setValue] = useState(reduced);
  useEffect(() => {
    listeners.add(setValue);
    return () => { listeners.delete(setValue); };
  }, []);
  return value;
}

/** False once the screen has been navigated within, so entrance animations don't replay. */
export const IntroContext = createContext(true);

interface RevealProps {
  delay: number;
  children: React.ReactNode;
  duration?: number;
  rise?: number;
  fromScale?: number;
  style?: StyleProp<ViewStyle>;
}

/** Fades its children in, optionally rising or growing a little. Only opacity and transform change. */
export function Reveal({ delay, children, duration = 300, rise = 0, fromScale = 1, style }: RevealProps) {
  const intro = useContext(IntroContext);
  const still = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(intro && !reduced ? 0 : 1));

  useEffect(() => {
    if (still) { progress.setValue(1); return; }
    const anim = Animated.timing(progress, { toValue: 1, delay, duration, easing: easeOut, useNativeDriver: nativeDriver });
    anim.start();
    return () => anim.stop();
  }, [still, progress, delay, duration]);

  return (
    <Animated.View
      style={[style, {
        opacity: progress,
        transform: [
          { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] }) },
          { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [fromScale, 1] }) },
        ],
      }]}
    >
      {children}
    </Animated.View>
  );
}
