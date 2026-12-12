import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Animated, Easing, Image, useWindowDimensions } from 'react-native';
import Logo from './Logo';
import { ob } from '../config/onboardingTheme';

// The first thing on screen after the system splash: the logo on charcoal, easing in. It stays only as
// long as the app needs to get ready (the caller removes it).
export const Splash: React.FC = () => {
  const { width, height } = useWindowDimensions();
  const w = Math.min(width, 520);
  // The photo takes the lower ~60% of the screen; the logo is centred in the space above it.
  const photoH = Math.round(height * 0.68);
  const [progress] = useState(() => new Animated.Value(0));

  const [bar] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    Animated.timing(bar, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.quad), useNativeDriver: false }).start();
  }, [progress, bar]);

  return (
    <View style={styles.container}>
      {/* Meat photo in the lower part of the screen, fading up into the charcoal background. */}
      <View style={[styles.photo, { width: w, height: photoH }]} pointerEvents="none">
        <Image source={require('../../assets/onboarding/splash-meat.webp') as number} style={{ width: w, height: photoH }} resizeMode="cover" accessible={false} />
        <View style={StyleSheet.absoluteFill}>
          {Array.from({ length: 28 }).map((_, i) => {
            const t = i / 27;
            return <View key={i} style={{ flex: 1, backgroundColor: `rgba(13,14,17,${(1 - t) ** 1.6})` }} />;
          })}
        </View>
      </View>
      <Animated.View
        style={{
          position: 'absolute',
          top: 0,
          height: height - photoH + 24,
          justifyContent: 'center',
          opacity: progress,
          transform: [
            { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) },
            { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
          ],
        }}
      >
        <Logo width={230} stacked subtitle="Freshness. Delivered." />
      </Animated.View>
      <View style={styles.track} accessibilityLabel="Loading" accessible>
        <Animated.View style={[styles.fill, { width: bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ob.bg, alignItems: 'center', justifyContent: 'flex-start', },
  photo: { position: 'absolute', bottom: 0, alignSelf: 'center', overflow: 'hidden' },
  track: { position: 'absolute', bottom: 44, width: 120, height: 3, borderRadius: 2, backgroundColor: ob.border, overflow: 'hidden' },
  fill: { height: 3, backgroundColor: ob.red },
});
