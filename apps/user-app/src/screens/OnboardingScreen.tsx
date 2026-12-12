import React, { useEffect, useRef, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent, ImageSourcePropType } from 'react-native';
import { View, Text, StyleSheet, Pressable, Animated, FlatList, ScrollView, Image, BackHandler, useWindowDimensions, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, Truck, Sparkles, Snowflake } from 'lucide-react-native';
import { assetUrl } from '../config';
import { ob, font } from '../config/onboardingTheme';

// Three welcome screens with richer content and micro-interactions
const P = '/images/products/';
const SLIDES = [
  {
    key: 'fresh',
    line1: 'Fresh Cuts.',
    line2: 'Better Meals.',
    body: 'Discover quality chicken, mutton and seafood, prepared fresh for your kitchen every morning.',
    icon: Sparkles,
    photo: { uri: assetUrl(P + 'prod_6.webp') },
    accent: ob.redText,
  },
  {
    key: 'cuts',
    line1: 'Cut the Way',
    line2: 'You Like.',
    body: 'Choose from curry cuts, steaks, boneless fillets, and more. Prepared and packed with care by our partner butchers.',
    icon: Snowflake,
    photo: require('../../assets/onboarding/butcher.webp') as number,
    accent: ob.sky,
  },
  {
    key: 'chilled',
    line1: 'Freshness,',
    line2: 'Delivered.',
    body: 'Your order travels in temperature-controlled cold boxes with real-time tracking. Doorstep handover with a 4-digit PIN.',
    icon: Truck,
    photo: require('../../assets/onboarding/delivery-box.webp') as number,
    accent: ob.emerald,
  },
];

type Slide = (typeof SLIDES)[number];

// Enhanced Hero with parallax and layered fade
const Hero: React.FC<{ 
  source: ImageSourcePropType; 
  width: number; 
  height: number;
  scrollX: Animated.Value;
  index: number;
  pageWidth: number;
}> = ({ source, width, height, scrollX, index, pageWidth }) => {
  const input = [(index - 1) * pageWidth, index * pageWidth, (index + 1) * pageWidth];
  
  const parallaxX = scrollX.interpolate({
    inputRange: input,
    outputRange: [-width * 0.15, 0, width * 0.15],
    extrapolate: 'clamp',
  });
  
  const scale = scrollX.interpolate({
    inputRange: input,
    outputRange: [1.08, 1, 1.08],
    extrapolate: 'clamp',
  });

  return (
    <View style={{ width, height, backgroundColor: ob.surface, overflow: 'hidden' }}>
      <Animated.Image
        source={source}
        style={{
          width: width * 1.2,
          height: height * 1.2,
          position: 'absolute',
          top: -height * 0.1,
          left: -width * 0.1,
          resizeMode: 'cover',
          transform: [{ translateX: parallaxX }, { scale }],
        }}
      />
      {/* Top gradient fade */}
      <View style={styles.topFade} pointerEvents="none">
        {Array.from({ length: 16 }).map((_, i) => {
          const t = 1 - i / 15;
          return <View key={i} style={{ flex: 1, backgroundColor: `rgba(13,14,17,${(t ** 1.5).toFixed(3)})` }} />;
        })}
      </View>
      {/* Bottom gradient fade */}
      <View style={styles.fade} pointerEvents="none">
        {Array.from({ length: 32 }).map((_, i) => {
          const t = i / 31;
          return <View key={i} style={{ flex: 1, backgroundColor: `rgba(13,14,17,${(t ** 1.4).toFixed(3)})` }} />;
        })}
      </View>
    </View>
  );
};

interface OnboardingScreenProps {
  /** Called when the person finishes the last screen or skips. */
  onDone: () => void;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ onDone }) => {
  const { width, height } = useWindowDimensions();
  const pageWidth = Math.min(width, ob.maxWidth);
  const photoHeight = Math.max(220, Math.min(width >= 768 ? 460 : 500, height - 420));
  const listRef = useRef<FlatList<Slide>>(null);
  const [scrollX] = useState(() => new Animated.Value(0));
  const [index, setIndex] = useState(0);
  const [ctaPressAnim] = useState(() => new Animated.Value(0));
  const last = index === SLIDES.length - 1;

  const goTo = (i: number) => {
    setIndex(i);
    listRef.current?.scrollToOffset({ offset: i * pageWidth, animated: true });
  };
  const next = () => {
    // Haptic feedback would go here
    last ? onDone() : goTo(index + 1);
  };
  const back = () => goTo(index - 1);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollX.setValue(e.nativeEvent.contentOffset.x);
    const page = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
    if (page >= 0 && page < SLIDES.length && page !== index) setIndex(page);
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (index > 0) { goTo(index - 1); return true; }
      return false;
    });
    return () => sub.remove();
  }, [index, pageWidth]);

  // CTA press animation
  const ctaStyle = {
    transform: [{ scale: ctaPressAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.96] }) }],
  };

  return (
    <View style={styles.container}>
      <SafeAreaView style={{ flex: 1, alignItems: 'center' }} edges={['top', 'bottom', 'left', 'right']}>
        <View style={{ flex: 1, width: pageWidth }}>
          {/* Top bar with progress */}
          <View style={styles.topRow}>
            <View style={styles.progress}>
              {SLIDES.map((s, i) => (
                <Animated.View
                  key={s.key}
                  style={[
                    styles.segment,
                    {
                        backgroundColor: i <= index ? ob.red : ob.border,
                        width: pageWidth / SLIDES.length - 6,
                      },
                  ]}
                >
                  <Animated.View
                    style={{
                      flex: 1,
                      backgroundColor: i <= index ? ob.red : 'transparent',
                      borderRadius: 2,
                    }}
                  />
                </Animated.View>
              ))}
            </View>
            <Pressable onPress={onDone} accessibilityRole="button" accessibilityLabel="Skip introduction" style={styles.skipBtn} hitSlop={6}>
              <Text style={styles.skip}>Skip</Text>
            </Pressable>
          </View>

          <FlatList
            ref={listRef}
            data={SLIDES}
            horizontal
            pagingEnabled
            style={{ flex: 1 }}
            showsHorizontalScrollIndicator={false}
            keyExtractor={(s) => s.key}
            onScroll={onScroll}
            scrollEventThrottle={16}
            getItemLayout={(_, i) => ({ length: pageWidth, offset: pageWidth * i, index: i })}
            renderItem={({ item, index: i }) => {
              const input = [(i - 1) * pageWidth, i * pageWidth, (i + 1) * pageWidth];
              const slideOpacity = scrollX.interpolate({
                inputRange: input,
                outputRange: [0, 1, 0],
                extrapolate: 'clamp',
              });
              const slideTranslateX = scrollX.interpolate({
                inputRange: input,
                outputRange: [30, 0, -30],
                extrapolate: 'clamp',
              });
              const iconScale = scrollX.interpolate({
                inputRange: input,
                outputRange: [0.8, 1, 0.8],
                extrapolate: 'clamp',
              });

              return (
                <ScrollView style={{ width: pageWidth }} contentContainerStyle={styles.slide} showsVerticalScrollIndicator={false}>
                  <Animated.View
                    style={{
                      opacity: slideOpacity,
                      transform: [{ translateX: slideTranslateX }],
                    }}
                  >
                    <Hero 
                      source={item.photo} 
                      width={pageWidth} 
                      height={photoHeight}
                      scrollX={scrollX}
                      index={i}
                      pageWidth={pageWidth}
                    />
                    
                    {/* Floating icon badge */}
                    <Animated.View
                      style={{
                        position: 'absolute',
                        top: photoHeight * 0.85,
                        alignSelf: 'center',
                        transform: [{ scale: iconScale }],
                        opacity: slideOpacity,
                      }}
                    >
                      <View style={[
                        styles.iconBadge,
                        { backgroundColor: item.accent + '20', borderColor: item.accent + '80' }
                      ]}>
                        <item.icon size={28} color={item.accent} />
                      </View>
                    </Animated.View>

                    <View style={styles.copy}>
                      <Animated.Text
                        style={[
                          styles.title,
                          { color: slideOpacity.interpolate({ inputRange: [0, 1], outputRange: [ob.muted, ob.text] }) }
                        ]}
                        accessibilityRole="header"
                      >
                        {item.line1}{'\n'}<Text style={{ color: item.accent }}>{item.line2}</Text>
                      </Animated.Text>
                      <Animated.Text
                        style={[
                          styles.body,
                          { opacity: slideOpacity }
                        ]}
                      >
                        {item.body}
                      </Animated.Text>
                    </View>
                  </Animated.View>
                </ScrollView>
              );
            }}
          />

          <View style={styles.bottom}>
            <View style={styles.dots} accessible accessibilityLabel={`Step ${index + 1} of ${SLIDES.length}`}>
              {SLIDES.map((s, i) => (
                <Animated.View
                  key={s.key}
                  style={[
                    styles.dot,
                    i === index && styles.dotActive,
                    {
                      width: i === index ? 28 : 8,
                      backgroundColor: i === index ? ob.red : ob.border,
                    },
                  ]}
                />
              ))}
            </View>
            
            <Pressable
              style={({ pressed }) => [
                styles.cta,
                ctaStyle,
                pressed && { opacity: 0.88 }
              ]}
              onPress={next}
              onPressIn={() => Animated.timing(ctaPressAnim, { toValue: 1, duration: 80, useNativeDriver: true }).start()}
              onPressOut={() => Animated.timing(ctaPressAnim, { toValue: 0, duration: 120, useNativeDriver: true }).start()}
              accessibilityRole="button"
            >
              <Text style={styles.ctaText}>{last ? 'Get Started' : 'Continue'}</Text>
              {!last && <ChevronLeft size={20} color="#ffffff" style={{ transform: [{ rotate: '180deg' }], marginLeft: 6 }} />}
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ob.bg },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingTop: 10, minHeight: 56 },
  progress: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center' },
  segment: { 
    flex: 1, 
    height: 4, 
    borderRadius: 2, 
    backgroundColor: ob.border,
    overflow: 'hidden',
  },
  skipBtn: { minHeight: 44, minWidth: 48, alignItems: 'flex-end', justifyContent: 'center' },
  skip: { fontSize: 15, fontFamily: font.semibold, color: ob.muted },
  slide: { paddingTop: 14, paddingBottom: 8 },
  topFade: { position: 'absolute', left: 0, right: 0, top: 0, height: 56 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 100 },
  copy: { paddingHorizontal: 24, marginTop: -6 },
  title: { color: ob.text, fontSize: 34, fontFamily: font.extrabold, lineHeight: 40, letterSpacing: -0.5 },
  body: { color: ob.muted, fontSize: 16, fontFamily: font.regular, lineHeight: 25, marginTop: 12 },
  bottom: { paddingHorizontal: 24, paddingBottom: 24, paddingTop: 16, gap: 16 },
  dots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 4 },
  dot: { height: 8, borderRadius: 4, backgroundColor: ob.border },
  dotActive: { backgroundColor: ob.red },
  cta: { backgroundColor: ob.red, borderRadius: 999, minHeight: 58, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  ctaText: { color: '#ffffff', fontSize: 17, fontFamily: font.bold },
  iconBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
});
