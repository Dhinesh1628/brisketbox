import React, { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { easeOut, nativeDriver, useReducedMotion } from './Motion';
import { useKeyboardInset } from '../hooks/useKeyboardInset';
import { ob, font } from '../config/onboardingTheme';

/** A form that slides up from the bottom. Mount it to open it; `onClose` should unmount it. */
export function BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const still = useReducedMotion();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const { height } = useWindowDimensions();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (still) { progress.setValue(1); return; }
    Animated.timing(progress, { toValue: 1, duration: 240, easing: easeOut, useNativeDriver: nativeDriver }).start();
  }, [still, progress]);

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { paddingBottom: keyboard }]}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.dim, { opacity: progress }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          style={[styles.sheet, { maxHeight: height * 0.88 - keyboard, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [height * 0.5, 0] }) }] }]}
        >
          <View style={styles.head}>
            <Text style={styles.title} accessibilityRole="header">{title}</Text>
            <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
              <X size={20} color={ob.text} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, { paddingBottom: 16 + (keyboard ? 0 : insets.bottom) }]}>
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  dim: { backgroundColor: 'rgba(23,25,35,0.5)' },
  sheet: { backgroundColor: ob.bg, borderTopLeftRadius: 18, borderTopRightRadius: 18, width: '100%', maxWidth: ob.maxWidth, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16, paddingRight: 8, paddingTop: 8 },
  title: { flex: 1, marginRight: 8, fontSize: 18, lineHeight: 24, fontFamily: font.bold, color: ob.text },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 16, gap: 12 },
});
