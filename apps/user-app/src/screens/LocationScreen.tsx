import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, ScrollView, ActivityIndicator, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LocateFixed, MapPin, CircleCheck, CircleAlert } from 'lucide-react-native';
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
export const LocationScreen: React.FC<Props> = ({ onDone }) => {
  const { width } = useWindowDimensions();
  const keyboard = useKeyboardInset();
  const [pin, setPin] = useState('');
  const [result, setResult] = useState<DeliveryLocation | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const evaluate = (pincode: string, source: DeliveryLocation['source']) => {
    const city = cityForPincode(pincode);
    setPin(pincode);
    setResult({ pincode, city, serviceable: city !== null, source });
  };

  const useCurrent = async () => {
    setError(null);
    setResult(null);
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
      setError('Enter your 6-digit pincode.');
      return;
    }
    evaluate(clean, 'manual');
  };

  const finish = async (saveIt: boolean) => {
    if (saveIt && result) await saveDeliveryLocation(result);
    onDone();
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
          <View style={styles.pinIcon}><MapPin size={26} color={ob.red} /></View>
          <Text style={styles.title} accessibilityRole="header">Where should we deliver?</Text>
          <Text style={styles.sub}>
            We use your location only to check that we deliver to you and to fill in your city and pincode when you order.
            We deliver in {SERVICE_CITY_LIST}.
          </Text>

          <Pressable
            style={({ pressed }) => [styles.primary, (pressed || detecting) && { opacity: 0.85 }]}
            onPress={useCurrent}
            disabled={detecting}
            accessibilityRole="button"
          >
            {detecting ? <ActivityIndicator color="#ffffff" /> : <LocateFixed size={20} color="#ffffff" />}
            <Text style={styles.primaryText}>{detecting ? 'Finding your location' : 'Use my current location'}</Text>
          </Pressable>

          <Text style={styles.or}>or enter your pincode</Text>

          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              value={pin}
              onChangeText={(t) => { setPin(cleanPincode(t)); setResult(null); setError(null); }}
              placeholder="6-digit pincode"
              placeholderTextColor={ob.faint}
              keyboardType="number-pad"
              maxLength={6}
              selectionColor={ob.red}
              onSubmitEditing={checkTyped}
              accessibilityLabel="Delivery pincode"
            />
            <Pressable style={({ pressed }) => [styles.check, pressed && { opacity: 0.85 }]} onPress={checkTyped} accessibilityRole="button">
              <Text style={styles.checkText}>Check</Text>
            </Pressable>
          </View>

          {!!error && (
            <View style={styles.note} accessibilityLiveRegion="polite">
              <CircleAlert size={18} color={ob.error} />
              <Text style={[styles.noteText, { color: ob.error }]}>{error}</Text>
            </View>
          )}

          {result?.serviceable && (
            <View style={[styles.note, styles.noteOk]} accessibilityLiveRegion="polite">
              <CircleCheck size={20} color={ob.ok} />
              <Text style={[styles.noteText, { color: ob.text }]}>
                We deliver to {result.pincode}{result.city ? ` in ${result.city}` : ''}.
              </Text>
            </View>
          )}
          {result && !result.serviceable && (
            <View style={[styles.note, styles.noteBad]} accessibilityLiveRegion="polite">
              <CircleAlert size={20} color={ob.error} />
              <Text style={[styles.noteText, { color: ob.text }]}>{NOT_SERVICEABLE_MESSAGE}</Text>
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
        </ScrollView>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ob.bg },
  scroll: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 36 },
  pinIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: ob.surface, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  title: { color: ob.text, fontSize: 28, fontFamily: font.extrabold, lineHeight: 34, marginTop: 20, letterSpacing: -0.3, textAlign: 'center' },
  sub: { color: ob.muted, fontSize: 15, fontFamily: font.regular, lineHeight: 22, marginTop: 10, marginBottom: 28, textAlign: 'center' },
  primary: { backgroundColor: ob.red, borderRadius: 999, minHeight: 54, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#ffffff', fontSize: 16, fontFamily: font.bold },
  secondary: { borderRadius: 999, minHeight: 52, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: ob.red },
  secondaryText: { color: ob.text, fontSize: 16, fontFamily: font.semibold },
  or: { color: ob.faint, fontSize: 13, fontFamily: font.medium, textAlign: 'center', marginVertical: 18 },
  inputRow: { flexDirection: 'row', gap: 10 },
  input: { flex: 1, minWidth: 0, backgroundColor: ob.surface, borderWidth: 1, borderColor: ob.border, borderRadius: 14, paddingHorizontal: 16, minHeight: 54, color: ob.text, fontSize: 17, fontFamily: font.medium, letterSpacing: 1 },
  check: { backgroundColor: ob.surfaceHigh, borderRadius: 14, paddingHorizontal: 22, minHeight: 54, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: ob.border },
  checkText: { color: ob.text, fontSize: 16, fontFamily: font.bold },
  note: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginTop: 16 },
  noteOk: { backgroundColor: ob.surface, borderRadius: 14, padding: 14, alignItems: 'center' },
  noteBad: { backgroundColor: ob.surface, borderRadius: 14, padding: 14 },
  noteText: { flex: 1, fontSize: 14.5, fontFamily: font.medium, lineHeight: 21 },
  skip: { minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  skipText: { color: ob.muted, fontSize: 15, fontFamily: font.semibold },
});
