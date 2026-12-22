import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, StyleProp, ViewStyle } from 'react-native';
import { AlertCircle, CheckCircle2, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { ob, font } from '../../config/onboardingTheme';

export const press = ({ pressed }: { pressed: boolean }) => pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] };

/** A titled white card holding rows. */
export function Group({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <View>
      {!!title && <Text style={ui.groupTitle} accessibilityRole="header">{title}</Text>}
      <View style={ui.card}>{children}</View>
    </View>
  );
}

export function LinkRow({ icon: Icon, label, hint, onPress, last }: { icon: LucideIcon; label: string; hint?: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable style={({ pressed }) => [ui.row, !last && ui.divider, pressed && { backgroundColor: ob.surface }]} onPress={onPress} accessibilityRole="button">
      <Icon size={20} color={ob.text} strokeWidth={1.8} />
      <Text style={ui.rowLabel}>{label}</Text>
      {!!hint && <Text style={ui.rowHint} numberOfLines={1}>{hint}</Text>}
      <ChevronRight size={18} color={ob.muted} />
    </Pressable>
  );
}

export function Button({ label, onPress, busy, disabled, kind = 'primary', style }: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean; kind?: 'primary' | 'ghost'; style?: StyleProp<ViewStyle> }) {
  const primary = kind === 'primary';
  const off = Boolean(disabled || busy);
  return (
    <Pressable
      style={(s) => [ui.button, primary ? ui.primary : ui.ghost, off && { opacity: 0.6 }, !off && press(s), style]}
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: !!busy }}
    >
      {busy ? <ActivityIndicator color={primary ? '#ffffff' : ob.text} /> : <Text style={[ui.buttonText, !primary && { color: ob.text }]}>{label}</Text>}
    </Pressable>
  );
}

export function Field({ label, note, ...input }: { label: string; note?: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={ui.fieldLabel}>{label}</Text>
      <TextInput
        style={[ui.input, input.multiline && ui.multiline, input.editable === false && { backgroundColor: ob.surface, color: ob.muted }]}
        placeholderTextColor={ob.muted}
        selectionColor={ob.red}
        accessibilityLabel={label}
        {...input}
      />
      {!!note && <Text style={ui.note}>{note}</Text>}
    </View>
  );
}

export function Banner({ tone, text }: { tone: 'ok' | 'error'; text: string }) {
  const ok = tone === 'ok';
  const Icon = ok ? CheckCircle2 : AlertCircle;
  return (
    <View style={[ui.banner, { backgroundColor: ok ? '#ECFDF5' : '#FEF2F2' }]} accessibilityLiveRegion="polite">
      <Icon size={16} color={ok ? ob.ok : ob.error} />
      <Text style={[ui.bannerText, { color: ok ? ob.ok : ob.error }]}>{text}</Text>
    </View>
  );
}

export const ui = StyleSheet.create({
  groupTitle: { fontSize: 13, lineHeight: 18, fontFamily: font.semibold, color: ob.muted, marginBottom: 8, marginLeft: 4 },
  card: { backgroundColor: ob.bg, borderRadius: 16, borderWidth: 1, borderColor: ob.border, overflow: 'hidden' },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  divider: { borderBottomWidth: 1, borderBottomColor: ob.border },
  rowLabel: { flex: 1, fontSize: 14, lineHeight: 20, fontFamily: font.medium, color: ob.text },
  rowHint: { fontSize: 12, lineHeight: 16, fontFamily: font.regular, color: ob.muted, maxWidth: 140 },
  button: { minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  primary: { backgroundColor: ob.red },
  ghost: { backgroundColor: ob.bg, borderWidth: 1, borderColor: ob.border },
  buttonText: { fontSize: 14, lineHeight: 20, fontFamily: font.semibold, color: '#ffffff' },
  fieldLabel: { fontSize: 13, lineHeight: 18, fontFamily: font.semibold, color: ob.text },
  input: { minHeight: 48, borderWidth: 1, borderColor: ob.border, borderRadius: 12, paddingHorizontal: 12, fontSize: 15, fontFamily: font.medium, color: ob.text },
  multiline: { minHeight: 80, paddingTop: 12, textAlignVertical: 'top' },
  note: { fontSize: 12, lineHeight: 16, fontFamily: font.regular, color: ob.muted },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, padding: 12 },
  bannerText: { flex: 1, fontSize: 13, lineHeight: 18, fontFamily: font.semibold },
});
