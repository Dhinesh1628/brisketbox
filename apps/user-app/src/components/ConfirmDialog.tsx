import React from 'react';
import { Modal, View, Text, Pressable, StyleSheet } from 'react-native';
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

// A centred confirmation card over a dimmed screen. Tapping outside or pressing Back cancels.
export const ConfirmDialog: React.FC<Props> = ({
  visible, title, message, confirmLabel, cancelLabel = 'Cancel', destructive, onConfirm, onCancel,
}) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityLabel={cancelLabel} />
      <View style={styles.card} accessibilityViewIsModal>
        <Text style={styles.title}>{title}</Text>
        {!!message && <Text style={styles.message}>{message}</Text>}
        <View style={styles.actions}>
          <Pressable style={[styles.btn, styles.cancel]} onPress={onCancel} accessibilityRole="button">
            <Text style={styles.cancelText}>{cancelLabel}</Text>
          </Pressable>
          <Pressable
            style={[styles.btn, { backgroundColor: destructive ? '#b91c1c' : theme.colors.primary }]}
            onPress={onConfirm}
            accessibilityRole="button"
          >
            <Text style={styles.confirmText}>{confirmLabel}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  </Modal>
);

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 360, backgroundColor: theme.colors.surface, borderRadius: 20, padding: 22 },
  title: { fontSize: 18, fontWeight: '800', color: theme.colors.navy },
  message: { fontSize: 14, lineHeight: 20, color: theme.colors.textSecondary, marginTop: 8 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 20 },
  btn: { flex: 1, paddingVertical: 13, borderRadius: 12, alignItems: 'center' },
  cancel: { backgroundColor: theme.colors.surfaceSubtle },
  cancelText: { fontSize: 15, fontWeight: '700', color: theme.colors.navy },
  confirmText: { fontSize: 15, fontWeight: '700', color: '#ffffff' },
});
