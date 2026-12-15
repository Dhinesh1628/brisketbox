import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import * as THREE from 'three';
import { font } from '../../config/onboardingTheme';
import { nativeDriver, useReducedMotion } from '../Motion';
import { BoxScene, SCENE_COLOR } from './BoxScene';
import { Canvas } from './r3f';

// The opening shown once, on the first launch after installing. Total 6 seconds:
//   0 - 1.2s  dark, ice specks, red light grows, the box rises
//   1.2 - 2.1 camera moves in, the lid opens, mist spills out
//   1.8 - 3.2 chicken, mutton and fish float out of the box in slow motion, turning
//   3.2 - 3.7 the food bursts into particles and everything else, the box included, fades to an empty dark screen
//   3.2 - 4.3 the particles stream into the letters of the logo, in the centre of the screen, in its own white and red
//   4.3 - 5.5 the real logo is solid, a light sweeps across it and the slogan appears; a short hold
//   5.5 - 6.0 the logo flies up to the header and the app appears underneath
const TOTAL = 6.0;
const HANDOFF = 5.5;
const WAIT_FOR_GL_MS = 1500;
const LOGO = require('../../../assets/logo-dark.png');
const LOGO_RATIO = 920 / 160;

const webglWorks = () => {
  if (Platform.OS !== 'web') return true;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
};
// EXPO_PUBLIC_INTRO_3D=0 switches the 3D box off and uses the plain version.
const ENABLED = process.env.EXPO_PUBLIC_INTRO_3D !== '0';

class Guard extends React.Component<{ onError: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function LaunchIntro({ onHandoff, onDone }: { onHandoff: () => void; onDone: () => void }) {
  const still = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'3d' | 'plain'>(() => (ENABLED && webglWorks() ? '3d' : 'plain'));
  const [progress] = useState(() => new Animated.Value(0));
  const [leave] = useState(() => new Animated.Value(1));
  const started = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const finished = useRef(false);

  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => clear, []);

  const finish = (fast: boolean) => {
    if (finished.current) return;
    finished.current = true;
    clear();
    progress.stopAnimation();
    onHandoff();
    if (fast) {
      Animated.timing(leave, { toValue: 0, duration: 220, useNativeDriver: nativeDriver }).start(() => onDone());
    } else {
      timers.current.push(setTimeout(onDone, (TOTAL - HANDOFF) * 1000));
    }
  };

  const play = (from: number) => {
    if (started.current) return;
    started.current = true;
    progress.setValue(from);
    Animated.timing(progress, { toValue: TOTAL, duration: (TOTAL - from) * 1000, easing: Easing.linear, useNativeDriver: nativeDriver }).start();
    timers.current.push(setTimeout(() => { finish(false); }, (HANDOFF - from) * 1000));
  };

  // People who asked their phone to reduce motion go straight to the app.
  useEffect(() => {
    if (!still) return;
    onHandoff();
    onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still]);

  // The plain version starts at once; the 3D one starts when its first frame is drawn, and is dropped
  // for the plain one if the phone has not managed that quickly.
  useEffect(() => {
    if (still) return;
    if (mode === 'plain') { play(3.6); return; }
    const t = setTimeout(() => { if (!started.current) setMode('plain'); }, WAIT_FOR_GL_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, still]);

  if (still) return null;

  const clamp = (pts: [number, number][]) => progress.interpolate({ inputRange: pts.map((p) => p[0]), outputRange: pts.map((p) => p[1]), extrapolate: 'clamp' });

  const headerLogo = width < 380 ? 140 : width < 420 ? 162 : 235;
  const bigLogo = Math.min(280, width * 0.66);
  const headerY = insets.top + 6 + 22; // centre of the logo in the app's header
  const startY = height * 0.5; // the wordmark forms in the middle of an empty screen
  const logoH = bigLogo / LOGO_RATIO;
  const logoOpacity = clamp([[0, 0], [3.9, 0], [4.3, 1], [5.6, 1], [6.0, 0]]);
  const logoMove = clamp([[0, 0], [5.5, 0], [6.0, 1]]);
  // the light sweep: a narrow window that travels across the logo and shows a bright copy of it, so only the letters catch the light
  const SWEEP_W = bigLogo * 0.22;
  const sweepX = clamp([[0, -SWEEP_W], [4.5, -SWEEP_W], [5.1, bigLogo]]);
  const sweepBack = clamp([[0, SWEEP_W], [4.5, SWEEP_W], [5.1, -bigLogo]]);

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.root, { opacity: Animated.multiply(clamp([[0, 1], [5.5, 1], [6.0, 0]]), leave) }]}
      accessibilityLabel="BrisketBox. Freshness Sealed with Flavour."
      accessible
    >
      <StatusBar style="light" />
      <Pressable style={StyleSheet.absoluteFill} onPress={() => finish(true)} accessibilityRole="button" accessibilityLabel="Skip intro" />

      {mode === '3d' ? (
        <Guard onError={() => setMode('plain')}>
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Canvas
              camera={{ fov: 32, near: 0.1, far: 40, position: [0.8, 2, 8.4] }}
              gl={{ antialias: true }}
              onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; }}
              style={{ flex: 1 }}
            >
              <BoxScene
                aspect={width / height}
                logoRect={{ cx: 0.5, cy: startY / height, w: bigLogo / width }}
                onReady={() => play(0)}
              />
            </Canvas>
          </View>
        </Guard>
      ) : (
        <PlainGlow progress={progress} width={width} height={height} />
      )}

      <Animated.View
        pointerEvents="none"
        style={[styles.logoBox, {
          top: headerY - bigLogo / LOGO_RATIO / 2,
          width: bigLogo,
          height: bigLogo / LOGO_RATIO,
          opacity: logoOpacity,
          transform: [
            { translateY: logoMove.interpolate({ inputRange: [0, 1], outputRange: [startY - headerY, 0] }) },
            { scale: logoMove.interpolate({ inputRange: [0, 1], outputRange: [1, headerLogo / bigLogo] }) },
          ],
        }]}
      >
        <Animated.Image source={LOGO} style={{ width: bigLogo, height: logoH }} resizeMode="contain" accessible={false} />
        <Animated.View style={{ position: 'absolute', top: 0, left: 0, width: SWEEP_W, height: logoH, overflow: 'hidden', transform: [{ translateX: sweepX }] }}>
          <Animated.Image
            source={LOGO}
            style={{ width: bigLogo, height: logoH, opacity: 0.85, tintColor: '#FFFFFF', transform: [{ translateX: sweepBack }] }}
            resizeMode="contain"
            accessible={false}
          />
        </Animated.View>
      </Animated.View>

      <Animated.Text
        pointerEvents="none"
        style={[styles.slogan, {
          top: startY + logoH / 2 + 22,
          opacity: clamp([[0, 0], [4.55, 0], [5.0, 1], [5.4, 1], [5.7, 0]]),
          transform: [{ translateY: clamp([[0, 8], [4.55, 8], [5.0, 0]]) }],
        }]}
      >
        Freshness Sealed with Flavour.
      </Animated.Text>

      <Animated.View style={[styles.skip, { top: insets.top + 8, opacity: clamp([[0, 0], [0.5, 0], [0.8, 0.8], [3.2, 0.8], [3.4, 0]]) }]} pointerEvents="none">
        <Text style={styles.skipText}>Tap to skip</Text>
      </Animated.View>
    </Animated.View>
  );
}

/** The plain version: a soft red glow behind the logo. */
function PlainGlow({ progress, width, height }: { progress: Animated.Value; width: number; height: number }) {
  const glow = progress.interpolate({ inputRange: [0, 3.6, 4.4, 6.0], outputRange: [0, 0, 1, 0.7], extrapolate: 'clamp' });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: glow }]} pointerEvents="none">
      <Svg width={width} height={height}>
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="22%" r="55%">
            <Stop offset="0" stopColor="#E31845" stopOpacity="0.4" />
            <Stop offset="1" stopColor="#E31845" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width={width} height={height} fill="url(#glow)" />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  slogan: { position: 'absolute', alignSelf: 'center', fontFamily: font.medium, fontSize: 14, letterSpacing: 1.6, color: '#D9DCE3' },
  root: { backgroundColor: SCENE_COLOR, zIndex: 50 },
  logoBox: { position: 'absolute', alignSelf: 'center' },
  skip: { position: 'absolute', right: 16 },
  skipText: { fontFamily: font.medium, fontSize: 12, color: '#FFFFFF' },
});
