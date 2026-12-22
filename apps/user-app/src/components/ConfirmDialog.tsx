import React, { useEffect, useMemo, useState } from 'react';
import { Modal, View, Text, Pressable, StyleSheet, Animated, PanResponder } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { theme } from '../theme';

interface Props {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const KNOB_SIZE = 44;
const TRACK_PAD = 4;

// Centered confirmation dialog. Destructive actions use a tactile Slide-to-Confirm pill.
export const ConfirmDialog: React.FC<Props> = ({
  visible, title, message, confirmLabel, cancelLabel = 'Cancel', destructive, onConfirm, onCancel,
}) => {
  const [trackWidth, setTrackWidth] = useState(260);
  const [slideX] = useState(() => new Animated.Value(0));
  const maxSlide = Math.max(40, trackWidth - KNOB_SIZE - TRACK_PAD * 2);

  useEffect(() => {
    if (!visible) slideX.setValue(0);
  }, [visible, slideX]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderMove: (_, g) => {
          const clamped = Math.max(0, Math.min(maxSlide, g.dx));
          slideX.setValue(clamped);
        },
        onPanResponderRelease: (_, g) => {
          if (g.dx >= maxSlide * 0.8) {
            Animated.timing(slideX, { toValue: maxSlide, duration: 120, useNativeDriver: false }).start(() => {
              slideX.setValue(0);
              onConfirm();
            });
          } else {
            Animated.spring(slideX, { toValue: 0, useNativeDriver: false, tension: 80, friction: 9 }).start();
          }
        },
      }),
    [slideX, maxSlide, onConfirm],
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityRole="button" accessibilityLabel={cancelLabel} />
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.title}>{title}</Text>
          {!!message && <Text style={styles.message}>{message}</Text>}

          {destructive ? (
            <View style={styles.swipeGroup}>
              <View
                style={styles.track}
                onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
              >
                <Animated.View
                  style={[
                    styles.trackFill,
                    { width: Animated.add(slideX, KNOB_SIZE / 2 + TRACK_PAD) },
                  ]}
                />
                <View style={styles.trackLabelWrap} pointerEvents="none">
                  <Text style={styles.trackLabel} numberOfLines={1}>
                    Slide right to {confirmLabel.toLowerCase()} →
                  </Text>
                </View>
                <Animated.View
                  {...panResponder.panHandlers}
                  style={[styles.knob, { transform: [{ translateX: slideX }] }]}
                  accessibilityRole="button"
                  accessibilityLabel={confirmLabel}
                >
                  <ChevronRight size={20} color="#ffffff" />
                </Animated.View>
              </View>
              <Pressable style={[styles.btn, styles.colBtn, styles.cancel]} onPress={onCancel} accessibilityRole="button">
                <Text style={styles.cancelText}>{cancelLabel}</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.actions}>
              <Pressable style={[styles.btn, styles.rowBtn, styles.cancel]} onPress={onCancel} accessibilityRole="button">
                <Text style={styles.cancelText}>{cancelLabel}</Text>
              </Pressable>
              <Pressable
                style={[styles.btn, styles.rowBtn, { backgroundColor: theme.colors.primary }]}
                onPress={onConfirm}
                accessibilityRole="button"
              >
                <Text style={styles.confirmText}>{confirmLabel}</Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.68)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 24,
    padding: 22,
  },
  title: { fontSize: 18, fontWeight: '800', color: theme.colors.navy, textAlign: 'center' },
  message: { fontSize: 14, lineHeight: 20, color: theme.colors.textSecondary, marginTop: 8, textAlign: 'center' },
  swipeGroup: { marginTop: 20, gap: 10 },
  track: {
    height: 52,
    borderRadius: 999,
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    justifyContent: 'center',
    padding: TRACK_PAD,
    overflow: 'hidden',
    position: 'relative',
  },
  trackFill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(220, 38, 38, 0.25)',
    borderRadius: 999,
  },
  trackLabelWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: KNOB_SIZE + TRACK_PAD * 2,
    paddingRight: 14,
  },
  trackLabel: {
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '800',
    color: theme.colors.danger,
  },
  knob: {
    width: KNOB_SIZE,
    height: KNOB_SIZE,
    borderRadius: KNOB_SIZE / 2,
    backgroundColor: '#dc2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 20 },
  btn: { minHeight: 44, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  rowBtn: { flex: 1 },
  colBtn: { width: '100%' },
  cancel: { backgroundColor: theme.colors.surfaceSubtle, borderWidth: 1, borderColor: theme.colors.border },
  cancelText: { fontSize: 15, fontWeight: '700', color: theme.colors.navy },
  confirmText: { fontSize: 15, fontWeight: '700', color: '#ffffff' },
});
