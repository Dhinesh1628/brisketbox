import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { nativeDriver, useReducedMotion } from '../Motion';

// the logo artwork with its blank margins trimmed off, so it sits flush and its size is its real size
const LOGO = require('../../../assets/intro/logo-trim.png');
const LOGO_RATIO = 565 / 86;

// Bundled product photos (the same eight as the website), so every tile is there on the first frame.
const ORBIT_IMAGES = [
  require('../../../assets/intro/prod_1.webp'),
  require('../../../assets/intro/prod_2.webp'),
  require('../../../assets/intro/prod_3.webp'),
  require('../../../assets/intro/prod_4.webp'),
  require('../../../assets/intro/prod_5.webp'),
  require('../../../assets/intro/prod_6.webp'),
  require('../../../assets/intro/prod_7.webp'),
  require('../../../assets/intro/prod_8.webp'),
];

const HEADLINES = [
  'Fresh cuts delivered\nchilled to your door',
  'Cut to order, tracked\nstep by step',
];

const LOGO_HOLD_MS = 500; // the logo on its own
const ORBIT_HOLD_MS = 3200; // then the burst, after which the shop opens by itself
const HEADLINE_MS = 1600;

export default function LaunchIntro({
  onHandoff,
  onDone,
}: {
  onHandoff: () => void;
  onDone: () => void;
}) {
  const still = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [stage, setStage] = useState<'logo' | 'orbit'>('logo');
  const [headlineIndex, setHeadlineIndex] = useState(0);

  const logoAnim = useRef(new Animated.Value(0)).current; // 0 = big and centred, 1 = small in the ring
  const headFade = useRef(new Animated.Value(1)).current;
  const autoAnim = useRef(new Animated.Value(0)).current;
  const burstAnim = useRef(new Animated.Value(0)).current;
  const orbitAnim = useRef(new Animated.Value(0)).current;
  const ctaAnim = useRef(new Animated.Value(0)).current;
  const leaveAnim = useRef(new Animated.Value(1)).current;
  const finished = useRef(false);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onHandoff();
    Animated.timing(leaveAnim, {
      toValue: 0,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: nativeDriver,
    }).start(() => onDone());
  };

  useEffect(() => {
    if (still) {
      onHandoff();
      onDone();
      return;
    }

    let cycle: ReturnType<typeof setInterval> | undefined;
    let autoTimer: ReturnType<typeof setTimeout> | undefined;
    const burstTimer = setTimeout(() => {
      setStage('orbit');
      Animated.parallel([
        // the logo settles into the middle of the ring
        Animated.timing(logoAnim, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: nativeDriver }),
        Animated.spring(burstAnim, { toValue: 1, tension: 60, friction: 9, useNativeDriver: nativeDriver }),
        Animated.timing(ctaAnim, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: nativeDriver }),
      ]).start();

      Animated.loop(
        Animated.timing(orbitAnim, { toValue: 1, duration: 40000, easing: Easing.linear, useNativeDriver: nativeDriver })
      ).start();

      // a hairline on Get Started fills as the shop is about to open by itself
      Animated.timing(autoAnim, { toValue: 1, duration: ORBIT_HOLD_MS, easing: Easing.linear, useNativeDriver: false }).start();

      // headlines cross-fade instead of jumping
      cycle = setInterval(() => {
        Animated.timing(headFade, { toValue: 0, duration: 180, useNativeDriver: nativeDriver }).start(() => {
          setHeadlineIndex((n) => (n + 1) % HEADLINES.length);
          Animated.timing(headFade, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: nativeDriver }).start();
        });
      }, HEADLINE_MS);
      autoTimer = setTimeout(finish, ORBIT_HOLD_MS);
    }, LOGO_HOLD_MS);

    return () => {
      clearTimeout(burstTimer);
      if (cycle) clearInterval(cycle);
      if (autoTimer) clearTimeout(autoTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still]);

  if (still) return null;

  const isCompact = width < 380 || height < 700;
  const tileSize = isCompact ? 52 : 60;
  // the ring gets the room left between the top bar and the headline + button
  const arenaHeight = height - insets.top - Math.max(insets.bottom, 20) - 330;
  const maxByHeight = Math.max(80, Math.floor((arenaHeight - tileSize) / 2 - 6));
  const radius = Math.min(width * 0.34, 146, maxByHeight);
  const logoW = isCompact ? 150 : 176;

  const orbitRotate = orbitAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const counterRotate = orbitAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '-360deg'],
  });

  // the logo settles into the middle of the ring: as large as fits between the tiles
  const logoFinal = Math.max(96, Math.min(logoW * 0.85, 2 * (radius - tileSize / 2) - 24));
  const logoScale = logoAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, logoFinal / logoW],
  });
  const leaveScale = leaveAnim.interpolate({ inputRange: [0, 1], outputRange: [1.03, 1] });
  const autoWidth = autoAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  const ctaTranslateY = ctaAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [24, 0],
  });

  return (
    <Animated.View
      style={[
        styles.root,
        {
          backgroundColor: stage === 'logo' ? '#0B0C10' : '#121114',
          opacity: leaveAnim,
          transform: [{ scale: leaveScale }],
          paddingTop: insets.top + 14,
          paddingBottom: Math.max(insets.bottom, 20) + 12,
        },
      ]}
    >
      <StatusBar style="light" />
      <Pressable style={styles.fillPress} onPress={finish} accessibilityLabel="Dismiss opening intro">
        {/* Top brand lockup + Skip Intro */}
        <View style={styles.topBar}>
          <Animated.View style={[styles.topBrand, { opacity: ctaAnim }]}>
            <Image source={LOGO} style={styles.topLogo} resizeMode="contain" />
            <Text style={styles.topSub}>· Cut to order</Text>
          </Animated.View>
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              finish();
            }}
            hitSlop={10}
            style={styles.skipBtn}
            accessibilityRole="button"
            accessibilityLabel="Skip Intro"
          >
            <Text style={styles.skipText}>Skip Intro</Text>
          </Pressable>
        </View>

        {/* Center orbital arena */}
        <View style={styles.arena}>
          {/* Phase 1: Centered logo */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.centerLogoWrap,
              {
                opacity: logoAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1] }),
                transform: [{ scale: logoScale }],
              },
            ]}
          >
            <Image
              source={LOGO}
              style={{ width: logoW, height: logoW / LOGO_RATIO }}
              resizeMode="contain"
            />
          </Animated.View>

          {/* Phase 2: 8 orbiting bundled product tiles on native driver */}
          <Animated.View
            pointerEvents="none"
            style={[styles.orbitRing, { transform: [{ rotate: orbitRotate }] }]}
          >
            {ORBIT_IMAGES.map((img, i) => {
              const angle = (i / ORBIT_IMAGES.length) * Math.PI * 2 - Math.PI / 2;
              const targetX = Math.cos(angle) * radius;
              const targetY = Math.sin(angle) * radius;
              const tx = burstAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, targetX],
              });
              const ty = burstAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, targetY],
              });
              const sc = burstAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0.2, 1],
              });

              return (
                <Animated.View
                  key={i}
                  style={[
                    styles.tile,
                    {
                      width: tileSize,
                      height: tileSize,
                      marginLeft: -(tileSize / 2),
                      marginTop: -(tileSize / 2),
                      opacity: burstAnim,
                      transform: [{ translateX: tx }, { translateY: ty }, { scale: sc }],
                    },
                  ]}
                >
                  {/* the ring turns, each tile turns back by the same amount, so frames and photos stay upright */}
                  <Animated.View style={{ flex: 1, transform: [{ rotate: counterRotate }] }}>
                    <View style={[styles.tileFrame, { transform: [{ rotate: `${(i % 2 === 0 ? 1 : -1) * (3 + (i % 3) * 2)}deg` }] }]}>
                      <Image source={img} style={styles.tileImg} resizeMode="cover" />
                    </View>
                  </Animated.View>
                </Animated.View>
              );
            })}
          </Animated.View>
        </View>

        {/* Headline, under the ring so it never sits on the photos */}
        <Animated.View
          pointerEvents="none"
          style={[styles.headlineWrap, { opacity: Animated.multiply(ctaAnim, headFade), transform: [{ translateY: ctaTranslateY }] }]}
        >
          <Text style={styles.headline}>{HEADLINES[headlineIndex]}</Text>
        </Animated.View>

        {/* Bottom Get Started CTA */}
        <Animated.View
          style={[
            styles.bottom,
            { opacity: ctaAnim, transform: [{ translateY: ctaTranslateY }] },
          ]}
        >
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              finish();
            }}
            style={styles.ctaBtn}
            accessibilityRole="button"
            accessibilityLabel="Get Started"
          >
            <Text style={styles.ctaText}>Get Started</Text>
            <Animated.View pointerEvents="none" style={[styles.autoBar, { width: autoWidth }]} />
          </Pressable>
          <Text style={styles.hint}>Freshness Sealed with Flavour · Tap anywhere to enter</Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 50,
  },
  fillPress: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 10,
  },
  topBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topLogo: {
    width: 132,
    height: 20,
  },
  topSub: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 13,
    fontWeight: '600',
  },
  skipBtn: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  arena: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLogoWrap: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headlineWrap: {
    alignSelf: 'center',
    minHeight: 52,
    maxWidth: 300,
    marginBottom: 18,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  headline: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 23,
    textAlign: 'center',
  },
  orbitRing: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  tile: {
    position: 'absolute',
    left: '50%',
    top: '50%',
  },
  tileFrame: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: '#15171D',
  },
  tileImg: {
    width: '100%',
    height: '100%',
  },
  bottom: {
    width: '100%',
    maxWidth: 380,
    alignSelf: 'center',
    alignItems: 'center',
    gap: 10,
    zIndex: 10,
  },
  ctaBtn: {
    width: '100%',
    minHeight: 48,
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: '#E31845',
    alignItems: 'center',
    justifyContent: 'center',
  },
  autoBar: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  hint: {
    color: '#8E8D92',
    fontSize: 11,
    textAlign: 'center',
  },
});
