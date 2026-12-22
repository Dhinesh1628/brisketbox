import React, { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, ScrollView, ActivityIndicator, useWindowDimensions, Animated, Easing } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LocateFixed, MapPin, CircleCheck, CircleAlert, CheckCircle2, MapPin as MapPinIcon, Sparkles } from 'lucide-react-native';
import { ob, font } from '../config/onboardingTheme';
import { cityForPincode, cleanPincode, NOT_SERVICEABLE_MESSAGE, SERVICE_CITY_LIST } from '../config/serviceArea';
import { detectCurrentLocation, saveDeliveryLocation, DetectError } from '../services/deliveryLocation';
import type { DeliveryLocation } from '../services/deliveryLocation';
import { useKeyboardInset } from '../hooks/useKeyboardInset';

interface Props {
  /** Called when the person continues or skips. */
  onDone: () => void;
}

// Asks where to deliver, and says honestly whether BrisketBox delivers there.
/** "Also delivering in A and B", leaving out the city the customer is already in. */
const alsoLine = (city?: string | null) => {
  const others = SERVICE_CITY_LIST.replace(' and ', ', ').split(', ').filter((c) => c.toLowerCase() !== (city || '').toLowerCase());
  if (!others.length) return '';
  return `Also delivering in ${others.length > 1 ? `${others.slice(0, -1).join(', ')} and ${others[others.length - 1]}` : others[0]}`;
};

export const LocationScreen: React.FC<Props> = ({ onDone }) => {
  const { width } = useWindowDimensions();
  const keyboard = useKeyboardInset();
  const [pin, setPin] = useState('');
  const [result, setResult] = useState<DeliveryLocation | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Animations
  const [iconAnim] = useState(() => new Animated.Value(0));
  const [contentAnim] = useState(() => new Animated.Value(0));
  const [resultAnim] = useState(() => new Animated.Value(0));
  const [pulseAnim] = useState(() => new Animated.Value(0));
  
  const resultIconScale = resultAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 1],
  });
  
  const resultOpacity = resultAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });
  
  const resultTranslateY = resultAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [20, 0],
  });

  // Entrance animations
  useEffect(() => {
    Animated.parallel([
      Animated.timing(iconAnim, { toValue: 1, duration: 600, easing: Easing.out(Easing.back(1.2)), useNativeDriver: true }),
      Animated.timing(contentAnim, { toValue: 1, duration: 500, delay: 100, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, []);

  // Pulse animation for location button
  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, []);

  const evaluate = (pincode: string, source: DeliveryLocation['source']) => {
    const city = cityForPincode(pincode);
    setPin(pincode);
    setResult({ pincode, city, serviceable: city !== null, source });
    Animated.timing(resultAnim, { toValue: 1, duration: 400, easing: Easing.out(Easing.back(1.1)), useNativeDriver: true }).start();
  };

  const useCurrent = async () => {
    setError(null);
    setResult(null);
    Animated.timing(resultAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start();
    setDetecting(true);
    try {
      const found = await detectCurrentLocation();
      evaluate(found.pincode, 'current');
    } catch (e) {
      const code = e instanceof DetectError ? e.code : 'unavailable';
      setError(
        code === 'denied'
          ? 'Location permission was not given. You can type your pincode below instead.'
          : code === 'no_address'
            ? 'We found your location but could not work out the pincode. Please type it below.'
            : 'We could not read your location. Check that location is on, or type your pincode below.',
      );
    } finally {
      setDetecting(false);
    }
  };

  const checkTyped = () => {
    setError(null);
    const clean = cleanPincode(pin);
    if (clean.length !== 6) {
      setResult(null);
      Animated.timing(resultAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start();
      setError('Enter your 6-digit pincode.');
      return;
    }
    evaluate(clean, 'manual');
  };

  const finish = async (saveIt: boolean) => {
    if (saveIt && result) await saveDeliveryLocation(result);
    onDone();
  };

  const pulseStyle = {
    transform: [{ scale: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) }],
  };

  return (
    <View style={styles.container}>
      <SafeAreaView style={{ flex: 1, alignItems: 'center' }} edges={['top', 'bottom', 'left', 'right']}>
        <ScrollView
          style={{ width: Math.min(width, ob.maxWidth) }}
          contentContainerStyle={[styles.scroll, { paddingBottom: 24 + keyboard }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Animated Hero Icon */}
          <Animated.View
            style={[
              styles.pinIcon,
              {
                opacity: iconAnim,
                transform: [{ scale: iconAnim.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }],
              },
            ]}
          >
            <Animated.View style={pulseStyle}>
              <MapPin size={26} color={ob.red} />
            </Animated.View>
          </Animated.View>

          <Animated.View
            style={{
              opacity: contentAnim,
              transform: [{ translateY: contentAnim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }],
            }}
          >
            <Text style={styles.title} accessibilityRole="header">Where should we deliver?</Text>
            <Text style={styles.sub}>
              We use your location only to check that we deliver to you and to fill in your city and pincode when you order.
              We deliver in {SERVICE_CITY_LIST}.
            </Text>

            {/* Location Button with Pulse */}
            <Animated.View style={pulseStyle}>
              <Pressable
                style={({ pressed }) => [
                  styles.primary,
                  (pressed || detecting) && { opacity: 0.85 },
                  detecting && { backgroundColor: ob.surfaceHigh },
                ]}
                onPress={useCurrent}
                disabled={detecting}
                accessibilityRole="button"
              >
                {detecting ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <LocateFixed size={20} color="#ffffff" />
                )}
                <Text style={styles.primaryText}>
                  {detecting ? 'Finding your location...' : 'Use my current location'}
                </Text>
              </Pressable>
            </Animated.View>

            <Text style={styles.or}>or enter your pincode</Text>

            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={pin}
                onChangeText={(t) => { setPin(cleanPincode(t)); setResult(null); setError(null); Animated.timing(resultAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start(); }}
                placeholder="6-digit pincode"
                placeholderTextColor={ob.faint}
                keyboardType="number-pad"
                maxLength={6}
                selectionColor={ob.red}
                onSubmitEditing={checkTyped}
                accessibilityLabel="Delivery pincode"
              />
              <Pressable style={({ pressed }) => [styles.check, pressed && { opacity: 0.85 }]} onPress={checkTyped} accessibilityRole="button" accessibilityLabel="Check pincode">
                <Text style={styles.checkText}>Check</Text>
              </Pressable>
            </View>

            {/* Error with shake animation */}
            {!!error && (
              <Animated.View
                style={[
                  styles.note,
                  { opacity: contentAnim },
                  { transform: [{ translateX: error ? 0 : 0 }] }
                ]}
                accessibilityLiveRegion="polite"
              >
                <CircleAlert size={18} color={ob.error} />
                <Text style={[styles.noteText, { color: ob.error }]}>{error}</Text>
              </Animated.View>
            )}

            {/* Result Card with Spring Animation. Mounted only when there is a result, so it leaves no gap and no hidden text. */}
            {result && (
            <Animated.View
              style={[
                styles.note,
                result?.serviceable && styles.noteOk,
                result && !result.serviceable && styles.noteBad,
                { opacity: resultOpacity, transform: [{ translateY: resultTranslateY }, { scale: resultIconScale }] }
              ]}
              accessibilityLiveRegion="polite"
            >
              {result?.serviceable ? (
                <Animated.View style={[styles.resultIcon, { transform: [{ scale: resultIconScale }] }]}>
                  <CheckCircle2 size={24} color={ob.ok} />
                </Animated.View>
              ) : result ? (
                <Animated.View style={[styles.resultIcon, { transform: [{ scale: resultIconScale }] }]}>
                  <CircleAlert size={24} color={ob.error} />
                </Animated.View>
              ) : null}
              
              <Text style={[
                styles.noteText, 
                { color: result?.serviceable ? ob.text : ob.text }
              ]}>
                {result?.serviceable 
                  ? `We deliver to ${result.pincode}${result.city ? ` in ${result.city}` : ''}.`
                  : NOT_SERVICEABLE_MESSAGE}
              </Text>
            </Animated.View>
            )}

            {/* Serviceable cities hint */}
            {result?.serviceable && !!alsoLine(result.city) && (
              <View style={styles.citiesHint}>
                <Sparkles size={14} color={ob.sky} />
                <Text style={styles.citiesHintText}>
                  {alsoLine(result.city)}
                </Text>
              </View>
            )}

            <View style={{ flex: 1, minHeight: 20 }} />

            {result?.serviceable ? (
              <Pressable style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85 }]} onPress={() => finish(true)} accessibilityRole="button">
                <Text style={styles.primaryText}>Start shopping</Text>
              </Pressable>
            ) : result ? (
              <Pressable style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.85 }]} onPress={() => finish(true)} accessibilityRole="button">
                <Text style={styles.secondaryText}>Browse the menu anyway</Text>
              </Pressable>
            ) : null}
            <Pressable style={styles.skip} onPress={() => finish(false)} accessibilityRole="button">
              <Text style={styles.skipText}>Skip for now</Text>
            </Pressable>
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ob.bg },
  scroll: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 36 },
  pinIcon: { 
    width: 72, 
    height: 72, 
    borderRadius: 36, 
    backgroundColor: ob.surface, 
    alignItems: 'center', 
    justifyContent: 'center', 
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: ob.border,
    shadowColor: ob.red,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 4,
  },
  title: { color: ob.text, fontSize: 30, fontFamily: font.extrabold, lineHeight: 36, marginTop: 24, letterSpacing: -0.4, textAlign: 'center' },
  sub: { color: ob.muted, fontSize: 15, fontFamily: font.regular, lineHeight: 23, marginTop: 12, marginBottom: 32, textAlign: 'center' },
  primary: { backgroundColor: ob.red, borderRadius: 999, minHeight: 56, flexDirection: 'row', gap: 12, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#ffffff', fontSize: 17, fontFamily: font.bold },
  secondary: { borderRadius: 999, minHeight: 54, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: ob.red },
  secondaryText: { color: ob.text, fontSize: 16, fontFamily: font.semibold },
  or: { color: ob.faint, fontSize: 13, fontFamily: font.medium, textAlign: 'center', marginVertical: 20 },
  inputRow: { flexDirection: 'row', gap: 10 },
  input: { flex: 1, minWidth: 0, backgroundColor: ob.surface, borderWidth: 1, borderColor: ob.border, borderRadius: 14, paddingHorizontal: 16, minHeight: 56, color: ob.text, fontSize: 18, fontFamily: font.medium, letterSpacing: 2 },
  check: { backgroundColor: ob.surfaceHigh, borderRadius: 14, paddingHorizontal: 24, minHeight: 56, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: ob.border },
  checkText: { color: ob.text, fontSize: 16, fontFamily: font.bold },
  note: { 
    flexDirection: 'row', 
    gap: 12, 
    alignItems: 'flex-start', 
    marginTop: 20,
    padding: 16,
    borderRadius: 16,
    backgroundColor: ob.surface,
    borderWidth: 1,
    borderColor: ob.border,
  },
  noteOk: { borderColor: ob.ok + '60', backgroundColor: ob.ok + '10' },
  noteBad: { borderColor: ob.error + '60', backgroundColor: ob.error + '10' },
  noteText: { flex: 1, fontSize: 15, fontFamily: font.medium, lineHeight: 22, marginTop: 2 },
  resultIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -2,
  },
  citiesHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: ob.sky + '15',
    alignSelf: 'center',
  },
  citiesHintText: {
    flexShrink: 1,
    color: ob.sky,
    fontSize: 13,
    fontFamily: font.medium,
  },
  skip: { minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  skipText: { color: ob.muted, fontSize: 15, fontFamily: font.semibold },
});
