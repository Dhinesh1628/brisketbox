import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Briefcase, Home, MapPin, Pencil, Plus, Trash2 } from 'lucide-react-native';
import type { SavedAddress } from '@brisketbox/shared';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { ConfirmDialog } from './ConfirmDialog';
import { BottomSheet } from './BottomSheet';
import { Banner, Button, Field, press, ui } from './account/ui';
import { ob, font } from '../config/onboardingTheme';

const TYPES: SavedAddress['type'][] = ['home', 'work', 'other'];
const ICONS = { home: Home, work: Briefcase, other: MapPin };
const label = (t: SavedAddress['type']) => t[0].toUpperCase() + t.slice(1);
const MAX = 10; // the server's limit

// Saved delivery addresses, kept on the account so they follow the customer to any phone.
export const SavedAddresses: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const list: SavedAddress[] = user?.savedAddresses || [];
  /** null = closed; no id = adding a new one. */
  const [editing, setEditing] = useState<{ id?: string; type: SavedAddress['type']; text: string } | null>(null);
  const [removing, setRemoving] = useState<SavedAddress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (next: SavedAddress[], done: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api.updateProfile({ savedAddresses: next });
      await refreshUser();
      setNotice(done);
      setEditing(null);
    } catch (e: any) {
      setError(e?.message || 'Could not save. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    if (!editing) return;
    const text = editing.text.trim();
    if (text.length < 6) return setError('Enter the flat, building, street, city and pincode.');
    const next = editing.id
      ? list.map((a) => (a.id === editing.id ? { ...a, type: editing.type, text } : a))
      : [...list, { id: `addr_${Date.now()}`, type: editing.type, text, isDefault: list.length === 0 }];
    save(next, 'Address saved.');
  };

  const remove = (a: SavedAddress) => {
    setRemoving(null);
    const rest = list.filter((x) => x.id !== a.id);
    if (a.isDefault && rest.length) rest[0] = { ...rest[0], isDefault: true };
    save(rest, 'Address removed.');
  };

  const open = (a?: SavedAddress) => {
    setError(null);
    setNotice(null);
    setEditing(a ? { id: a.id, type: a.type, text: a.text } : { type: 'home', text: '' });
  };

  return (
    <View style={{ gap: 8 }}>
      <Text style={ui.groupTitle} accessibilityRole="header">Saved addresses</Text>
      {!!notice && <Banner tone="ok" text={notice} />}
      {!!error && !editing && <Banner tone="error" text={error} />}
      {list.length === 0 && <Text style={styles.hint}>Save your home or work address once and pick it at checkout.</Text>}
      {list.map((a) => {
        const Icon = ICONS[a.type] || MapPin;
        return (
          <View key={a.id} style={[ui.card, styles.item]}>
            <View style={styles.head}>
              <Icon size={18} color={ob.text} strokeWidth={1.8} />
              <Text style={styles.type}>{label(a.type)}</Text>
              {a.isDefault && <Text style={styles.def}>Default</Text>}
              <View style={{ flex: 1 }} />
              <Pressable onPress={() => open(a)} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel={`Edit ${a.type} address`}>
                <Pencil size={18} color={ob.muted} />
              </Pressable>
              <Pressable onPress={() => setRemoving(a)} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel={`Delete ${a.type} address`} disabled={busy}>
                <Trash2 size={18} color={ob.error} />
              </Pressable>
            </View>
            <Text style={styles.addr}>{a.text}</Text>
            {!a.isDefault && (
              <Pressable onPress={() => save(list.map((x) => ({ ...x, isDefault: x.id === a.id })), 'Default address updated.')} style={styles.linkBtn} disabled={busy} accessibilityRole="button">
                <Text style={styles.link}>Use as default</Text>
              </Pressable>
            )}
          </View>
        );
      })}
      {list.length < MAX && (
        <Pressable style={(s) => [styles.add, press(s)]} onPress={() => open()} accessibilityRole="button">
          <Plus size={18} color={ob.redText} />
          <Text style={styles.link}>Add new address</Text>
        </Pressable>
      )}

      {editing && (
        <BottomSheet title={editing.id ? 'Edit address' : 'Add address'} onClose={() => setEditing(null)}>
          <View style={styles.typeRow}>
            {TYPES.map((t) => (
              <Pressable key={t} onPress={() => setEditing({ ...editing, type: t })} style={[styles.chip, editing.type === t && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: editing.type === t }}>
                <Text style={[styles.chipText, editing.type === t && { color: '#ffffff' }]}>{label(t)}</Text>
              </Pressable>
            ))}
          </View>
          <Field label="Full address" value={editing.text} onChangeText={(text) => { setEditing({ ...editing, text }); setError(null); }} multiline maxLength={300} placeholder="Flat, building, street, city, pincode" />
          {!!error && <Banner tone="error" text={error} />}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label="Cancel" kind="ghost" onPress={() => setEditing(null)} style={{ flex: 1 }} />
            <Button label="Save address" onPress={submit} busy={busy} style={{ flex: 2 }} />
          </View>
        </BottomSheet>
      )}
      <ConfirmDialog
        visible={!!removing}
        title="Delete this address?"
        message={removing?.text}
        confirmLabel="Delete"
        onCancel={() => setRemoving(null)}
        onConfirm={() => removing && remove(removing)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  hint: { fontSize: 13, lineHeight: 18, fontFamily: font.regular, color: ob.muted, marginLeft: 4 },
  item: { paddingLeft: 16, paddingBottom: 12, paddingRight: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  type: { fontSize: 14, lineHeight: 20, fontFamily: font.semibold, color: ob.text },
  def: { fontSize: 12, lineHeight: 16, fontFamily: font.semibold, color: ob.ok, backgroundColor: '#ECFDF5', paddingHorizontal: 8, borderRadius: 8, overflow: 'hidden' },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  addr: { fontSize: 13, lineHeight: 19, fontFamily: font.regular, color: ob.muted, paddingRight: 12 },
  linkBtn: { alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center', marginTop: 4 },
  link: { fontSize: 13, lineHeight: 18, fontFamily: font.semibold, color: ob.redText },
  add: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: ob.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  typeRow: { flexDirection: 'row', gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 20, borderRadius: 12, backgroundColor: ob.surface, justifyContent: 'center' },
  chipOn: { backgroundColor: ob.red },
  chipText: { fontSize: 13, fontFamily: font.semibold, color: ob.text },
});
