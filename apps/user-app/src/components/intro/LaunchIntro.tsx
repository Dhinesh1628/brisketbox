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

const LOGO = require('../../../assets/logo-dark.png');
const LOGO_RATIO = 920 / 160;

// Bundled local assets so all 8 orbiting tiles render instantaneously on mobile with zero network lag.
const ORBIT_IMAGES = [
  require('../../../assets/onboarding/ob-steaks.webp'),
  require('../../../assets/onboarding/ob-boneless.webp'),
  require('../../../assets/onboarding/ob-curry.webp'),
  require('../../../assets/onboarding/splash-meat.webp'),
  require('../../../assets/onboarding/delivery-box.webp'),
  require('../../../assets/onboarding/butcher.webp'),
  require('../../../assets/onboarding/login-hero.webp'),
  require('../../../assets/onboarding/ob-steaks.webp'),
];

const HEADLINES = [
  'Fresh cuts delivered\nchilled to your door',
  'Seafood, chicken &\nmutton cut to order',
  'Track your cold-chain\norder step by step',
];

const AUTO_HANDOFF_MS = 4500;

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

  const logoAnim = useRef(new Animated.Value(1)).current;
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
      duration: 280,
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

    const burstTimer = setTimeout(() => {
      setStage('orbit');
      Animated.parallel([
        Animated.timing(logoAnim, {
          toValue: 0,
          duration: 220,
          useNativeDriver: nativeDriver,
        }),
        Animated.spring(burstAnim, {
          toValue: 1,
          tension: 68,
          friction: 9,
          useNativeDriver: nativeDriver,
        }),
        Animated.timing(ctaAnim, {
          toValue: 1,
          duration: 360,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: nativeDriver,
        }),
      ]).start();

      Animated.loop(
        Animated.timing(orbitAnim, {
          toValue: 1,
          duration: 32000,
          easing: Easing.linear,
          useNativeDriver: nativeDriver,
        })
      ).start();
    }, 450);

    const cycle = setInterval(() => {
      setHeadlineIndex((i) => (i + 1) % HEADLINES.length);
    }, 1800);

    const autoTimer = setTimeout(finish, AUTO_HANDOFF_MS);

    return () => {
      clearTimeout(burstTimer);
      clearInterval(cycle);
      clearTimeout(autoTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still]);

  if (still) return null;

  const isCompact = width < 380 || height < 700;
  const tileSize = isCompact ? 48 : 56;
  const maxByHeight = Math.max(95, Math.floor(height * 0.22 - tileSize / 2));
  const radius = Math.min(width * 0.34, 146, maxByHeight);
  const logoW = isCompact ? 168 : 196;

  const orbitRotate = orbitAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const counterRotate = orbitAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '-360deg'],
  });

  const logoScale = logoAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 1],
  });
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
                opacity: logoAnim,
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

          {/* Phase 2: Headline */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.headlineWrap,
              {
                opacity: ctaAnim,
                transform: [{ translateY: ctaTranslateY }],
              },
            ]}
          >
            <Text style={styles.headline}>{HEADLINES[headlineIndex]}</Text>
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
                  <Animated.Image
                    source={img}
                    style={[styles.tileImg, { transform: [{ rotate: counterRotate }] }]}
                    resizeMode="cover"
                  />
                </Animated.View>
              );
            })}
          </Animated.View>
        </View>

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
    gap: 6,
  },
  topLogo: {
    width: 96,
    height: 18,
  },
  topSub: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 12,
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
    maxWidth: 210,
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
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.15)',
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
    borderRadius: 12,
    backgroundColor: '#E31845',
    alignItems: 'center',
    justifyContent: 'center',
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
