import React, { Suspense, useEffect, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, Text, View } from 'react-native';
import { Check, Snowflake } from 'lucide-react-native';
import { font, obd } from '../../config/onboardingTheme';
import { nativeDriver } from '../Motion';
import { EdgeFade, Rise, ScreenProps, eyebrowStyle, useEntrance } from './shared';

const ColdChainScene = React.lazy(() => import('./ColdChainScene'));
const LOGO = require('../../../assets/logo-dark.png') as number;

const webglWorks = () => {
  if (Platform.OS !== 'web') return true;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
};
// EXPO_PUBLIC_INTRO_3D=0 switches every 3D box off, as for the opening.
const ENABLED = process.env.EXPO_PUBLIC_INTRO_3D !== '0';
const GIVE_UP_MS = 3500;

class Guard extends React.Component<{ onError: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

/** Screen 3: trust the delivery. The real 3D box where the phone can draw it, a flat animated one where it cannot. */
export default function ColdChainScreen({ active, width, height, top, bottom, still }: ScreenProps) {
  const p = useEntrance(active, still);
  const [mode, setMode] = useState<'3d' | 'flat'>(() => (ENABLED && webglWorks() ? '3d' : 'flat'));
  const [ready, setReady] = useState(false);
  const [canvasIn] = useState(() => new Animated.Value(0));
  // The copy sits at the bottom; on a short screen the box area gives way so the two never meet.
  const [copyH, setCopyH] = useState(0);
  const sceneH = Math.round(Math.min(height * 0.42, 340, copyH ? Math.max(150, height - copyH - 6) : 340));
  const use3d = active && mode === '3d' && !still;

  // The flat box stays until the 3D one has drawn its first frame; if that takes too long, the flat one is kept.
  useEffect(() => {
    if (!use3d || ready) return;
    const t = setTimeout(() => setMode('flat'), GIVE_UP_MS);
    return () => clearTimeout(t);
  }, [use3d, ready]);
  useEffect(() => {
    if (!use3d) return;
    return () => { setReady(false); canvasIn.setValue(0); };
  }, [use3d, canvasIn]);
  const onReady = () => {
    setReady(true);
    Animated.timing(canvasIn, { toValue: 1, duration: 450, useNativeDriver: nativeDriver }).start();
  };

  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={{ height: sceneH + top, paddingTop: top }}>
        {!(ready && use3d) && (
          <View style={{ position: 'absolute', left: 0, right: 0, top, height: sceneH }}>
            <FlatBox width={width} height={sceneH} still={still} active={active} />
          </View>
        )}
        {use3d && (
          <Animated.View style={[StyleSheet.absoluteFill, { top, opacity: canvasIn }]} pointerEvents="none">
            <Guard onError={() => setMode('flat')}>
              <Suspense fallback={null}>
                <ColdChainScene width={width} height={sceneH} onReady={onReady} />
              </Suspense>
            </Guard>
          </Animated.View>
        )}
        <EdgeFade width={width} height={56} direction="toBottom" />
        <Hud width={width} sceneH={sceneH} top={top} p={p} active={active} still={still} />
      </View>

      <View style={[styles.copy, { paddingBottom: bottom }]} onLayout={(e) => setCopyH(Math.round(e.nativeEvent.layout.height))}>
        <Rise p={p} a={0.1} b={0.6} rise={14}>
          <Text style={[eyebrowStyle, { fontFamily: font.bold }]}>03  THE COLD CHAIN</Text>
        </Rise>
        <Rise p={p} a={0.2} b={0.7} style={{ marginTop: 10 }}>
          <Text style={styles.title} accessibilityRole="header">Sealed with Care.{'\n'}Delivered with Confidence.</Text>
        </Rise>
        <Rise p={p} a={0.4} b={0.95} style={{ marginTop: 10 }}>
          <Text style={styles.body}>
            Your order travels in temperature-controlled cold boxes, with real-time tracking and a secure 4-digit doorstep handover PIN.
          </Text>
        </Rise>
      </View>
    </View>
  );
}

/** Temperature, live tracking line and the PIN handover, laid over the box as a quiet instrument panel. */
function Hud({ width, sceneH, top, p, active, still }: { width: number; sceneH: number; top: number; p: Animated.Value; active: boolean; still: boolean }) {
  const [t] = useState(() => new Animated.Value(still ? 1 : 0));
  useEffect(() => {
    if (!active) { t.setValue(0); return; }
    if (still) { t.setValue(1); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(t, { toValue: 1, duration: 4200, delay: 700, easing: Easing.inOut(Easing.cubic), useNativeDriver: nativeDriver }),
      Animated.delay(1800),
      Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: nativeDriver }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [active, still, t]);

  const trackW = width - 48;
  const fill = t.interpolate({ inputRange: [0, 0.7], outputRange: [-trackW, 0], extrapolate: 'clamp' });
  const rider = t.interpolate({ inputRange: [0, 0.7], outputRange: [0, trackW - 8], extrapolate: 'clamp' });
  const slot = (i: number) => t.interpolate({ inputRange: [0.72 + i * 0.045, 0.76 + i * 0.045], outputRange: [0, 1], extrapolate: 'clamp' });
  const lock = t.interpolate({ inputRange: [0.92, 0.98], outputRange: [0, 1], extrapolate: 'clamp' });
  const hud = p.interpolate({ inputRange: [0.3, 0.9], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { top, opacity: hud }]} pointerEvents="none">
      {/* chilled reading */}
      <View style={styles.temp} accessible accessibilityLabel="Chilled, 0 to 4 degrees Celsius">
        <Snowflake size={13} color={obd.chill} />
        <Text style={styles.tempText}>0–4°C</Text>
        <Text style={styles.tempSub}>CHILLED</Text>
      </View>

      {/* doorstep PIN */}
      <View style={styles.pin} accessible accessibilityLabel="Four digit doorstep PIN handover">
        <Text style={styles.hudLabel}>DOORSTEP PIN</Text>
        <View style={{ flexDirection: 'row', gap: 5, marginTop: 6, alignItems: 'center' }}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={styles.slot}>
              <Animated.View style={[styles.slotDot, { opacity: slot(i), transform: [{ scale: slot(i) }] }]} />
            </View>
          ))}
          <Animated.View style={{ opacity: lock, marginLeft: 4 }}><Check size={16} color={obd.chill} /></Animated.View>
        </View>
      </View>

      {/* live tracking line */}
      <View style={[styles.track, { bottom: 14, width: trackW }]} accessible accessibilityLabel="Live order tracking">
        <View style={styles.trackRow}>
          <Text style={styles.hudLabel}>STORE</Text>
          <Text style={styles.hudLabel}>LIVE TRACKING</Text>
          <Text style={styles.hudLabel}>YOU</Text>
        </View>
        <View style={{ height: 2, backgroundColor: obd.line, overflow: 'hidden', marginTop: 6 }}>
          <Animated.View style={{ height: 2, width: trackW, backgroundColor: obd.chill, transform: [{ translateX: fill }] }} />
        </View>
        <Animated.View style={[styles.rider, { transform: [{ translateX: rider }] }]} />
      </View>
    </Animated.View>
  );
}

/** The flat box: charcoal body, red band, lid that opens, mist and ice, all moving with simple transforms. */
function FlatBox({ width, height, still, active }: { width: number; height: number; still: boolean; active: boolean }) {
  const [open] = useState(() => new Animated.Value(still ? 1 : 0));
  const [drift] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active) { open.setValue(still ? 1 : 0); return; }
    if (still) { open.setValue(1); return; }
    const a = Animated.timing(open, { toValue: 1, duration: 1200, delay: 500, easing: Easing.inOut(Easing.cubic), useNativeDriver: nativeDriver });
    a.start();
    const d = Animated.loop(Animated.timing(drift, { toValue: 1, duration: 3200, easing: Easing.linear, useNativeDriver: nativeDriver }));
    d.start();
    return () => { a.stop(); d.stop(); };
  }, [active, still, open, drift]);

  const bw = Math.min(230, width * 0.58);
  const bh = bw * 0.5;
  const lidH = bw * 0.3;
  const baseY = height * 0.55;
  const puffs = [0, 1, 2, 3, 4, 5];
  const specks = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: obd.bg }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {specks.map((i) => {
        const x = ((i * 37) % 100) / 100 * width;
        const y = 24 + ((i * 53) % 100) / 100 * (height - 60);
        return <Animated.View key={i} style={[styles.speck, { left: x, top: y, opacity: 0.55, transform: [{ translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -10 - (i % 3) * 6] }) }] }]} />;
      })}
      <View style={{ position: 'absolute', left: (width - bw) / 2, top: baseY - bh / 2 }}>
        {/* mist rising out of the opened box */}
        {puffs.map((i) => {
          const phase = (i * 0.17) % 1;
          const size = 26 + (i % 3) * 10;
          const rise = Animated.modulo(Animated.add(drift, phase), 1);
          return (
            <Animated.View
              key={i}
              style={[styles.mist, {
                width: size, height: size, borderRadius: size / 2, left: bw * (0.1 + (i % 4) * 0.22) - size / 2, top: -size / 2,
                opacity: Animated.multiply(open, rise.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.16, 0] })),
                transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [0, -bh * 0.9] }) }, { translateX: rise.interpolate({ inputRange: [0, 1], outputRange: [0, (i % 2 ? 18 : -18)] }) }],
              }]}
            />
          );
        })}
        <View style={{ width: bw, height: bh, backgroundColor: '#2A2D33', borderRadius: 6, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, elevation: 10 }}>
          <Image source={LOGO} style={{ width: bw * 0.6, height: bw * 0.6 * (160 / 920) }} resizeMode="contain" />
        </View>
        <Animated.View
          style={{
            position: 'absolute', left: -3, top: -lidH, width: bw + 6, height: lidH, backgroundColor: '#33363D', borderRadius: 5, overflow: 'hidden',
            transform: [{ perspective: 700 }, { rotateX: open.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-62deg'] }) }],
            transformOrigin: 'bottom',
          }}
        >
          <View style={{ position: 'absolute', left: (bw + 6) / 2 - 8, top: 0, bottom: 0, width: 16, backgroundColor: obd.red }} />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  copy: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 24 },
  title: { color: obd.text, fontSize: 29, lineHeight: 35, fontFamily: font.extrabold, letterSpacing: -0.7 },
  body: { color: obd.muted, fontSize: 15, lineHeight: 22, fontFamily: font.regular },
  temp: { position: 'absolute', right: 24, top: 10, alignItems: 'flex-end' },
  tempText: { color: obd.chill, fontFamily: font.extrabold, fontSize: 22, letterSpacing: -0.4, marginTop: 2 },
  tempSub: { color: obd.chill, fontFamily: font.bold, fontSize: 12, letterSpacing: 2, opacity: 0.9 },
  pin: { position: 'absolute', left: 24, top: 10 },
  hudLabel: { color: '#8C93A3', fontFamily: font.bold, fontSize: 12, letterSpacing: 1.6 },
  slot: { width: 22, height: 28, borderWidth: 1, borderColor: 'rgba(135,232,255,0.45)', alignItems: 'center', justifyContent: 'center', borderRadius: 2 },
  slotDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: obd.chill },
  track: { position: 'absolute', left: 24 },
  trackRow: { flexDirection: 'row', justifyContent: 'space-between' },
  rider: { position: 'absolute', left: 0, bottom: -3, width: 8, height: 8, backgroundColor: obd.red },
  mist: { position: 'absolute', backgroundColor: '#DDF1FF' },
  speck: { position: 'absolute', width: 3, height: 3, backgroundColor: '#DDF1FF' },
});
