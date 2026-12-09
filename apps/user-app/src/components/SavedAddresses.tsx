import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, Alert } from 'react-native';
import { MapPin, Plus, Trash2 } from 'lucide-react-native';
import type { SavedAddress } from '@brisketbox/shared';
import { theme } from '../theme';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

const TYPES: Array<SavedAddress['type']> = ['home', 'work', 'other'];
const label = (t: SavedAddress['type']) => t[0].toUpperCase() + t.slice(1);

// Saved delivery addresses, kept on the account so they follow the customer to any phone.
export const SavedAddresses: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const list: SavedAddress[] = user?.savedAddresses || [];
  const [adding, setAdding] = useState(false);
  const [type, setType] = useState<SavedAddress['type']>('home');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (next: SavedAddress[]) => {
    setBusy(true);
    try {
      await api.updateProfile({ savedAddresses: next });
      await refreshUser();
    } catch (e: any) {
      Alert.alert('Could not save', e?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    if (text.trim().length < 6) return Alert.alert('Address', 'Enter the flat, building, street, city and pincode.');
    await save([...list, { id: `addr_${Date.now()}`, type, text: text.trim(), isDefault: list.length === 0 }]);
    setText('');
    setAdding(false);
  };

  const remove = (a: SavedAddress) => {
    Alert.alert('Remove address', `Remove your ${label(a.type)} address?`, [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          const rest = list.filter((x) => x.id !== a.id);
          if (a.isDefault && rest.length) rest[0] = { ...rest[0], isDefault: true };
          save(rest);
        },
      },
    ]);
  };

  const makeDefault = (a: SavedAddress) => save(list.map((x) => ({ ...x, isDefault: x.id === a.id })));

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <MapPin size={16} color={theme.colors.primary} />
        <Text style={styles.title}>Saved addresses ({list.length})</Text>
      </View>
      {list.length === 0 && !adding && <Text style={styles.hint}>Save your home or work address once and pick it at checkout.</Text>}
      {list.map((a) => (
        <View key={a.id} style={styles.row}>
          <View style={{ flex: 1 }}>
            <View style={styles.tagRow}>
              <Text style={styles.tag}>{label(a.type)}</Text>
              {a.isDefault && <Text style={styles.def}>Default</Text>}
            </View>
            <Text style={styles.addr}>{a.text}</Text>
            {!a.isDefault && <Text style={styles.link} onPress={() => makeDefault(a)}>Make default</Text>}
          </View>
          <Pressable onPress={() => remove(a)} hitSlop={10} accessibilityLabel="Remove address"><Trash2 size={18} color="#b91c1c" /></Pressable>
        </View>
      ))}
      {adding ? (
        <View style={{ gap: 10, marginTop: 8 }}>
          <View style={styles.typeRow}>
            {TYPES.map((t) => (
              <Pressable key={t} onPress={() => setType(t)} style={[styles.typeChip, type === t && styles.typeChipOn]}>
                <Text style={[styles.typeText, type === t && { color: '#ffffff' }]}>{label(t)}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            style={styles.input}
            value={text}
            onChangeText={setText}
            placeholder="Flat, building, street, city, pincode"
            placeholderTextColor={theme.colors.textMuted}
            multiline
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable style={[styles.btn, busy && { opacity: 0.6 }]} onPress={add} disabled={busy}><Text style={styles.btnText}>Save address</Text></Pressable>
            <Pressable style={styles.btnGhost} onPress={() => { setAdding(false); setText(''); }}><Text style={styles.btnGhostText}>Cancel</Text></Pressable>
          </View>
        </View>
      ) : (
        <Pressable style={styles.addRow} onPress={() => setAdding(true)}>
          <Plus size={16} color={theme.colors.primary} />
          <Text style={styles.addText}>Add a new address</Text>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, padding: 16, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 15, fontWeight: '900', color: theme.colors.navy },
  hint: { fontSize: 12, color: theme.colors.textSecondary },
  row: { flexDirection: 'row', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: theme.colors.border },
  tagRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  tag: { fontSize: 11, fontWeight: '800', color: theme.colors.navy, backgroundColor: theme.colors.surfaceSubtle, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  def: { fontSize: 11, fontWeight: '800', color: '#047857', backgroundColor: '#ecfdf5', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  addr: { fontSize: 13, color: theme.colors.navyMuted, marginTop: 4, lineHeight: 18 },
  link: { fontSize: 12, fontWeight: '800', color: theme.colors.primary, marginTop: 4 },
  typeRow: { flexDirection: 'row', gap: 8 },
  typeChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: theme.colors.border },
  typeChipOn: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  typeText: { fontSize: 12, fontWeight: '800', color: theme.colors.navy },
  input: { minHeight: 70, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, padding: 12, fontSize: 14, color: theme.colors.navy, textAlignVertical: 'top' },
  btn: { flex: 1, height: 44, borderRadius: 12, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#ffffff', fontWeight: '800' },
  btnGhost: { paddingHorizontal: 18, height: 44, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
  btnGhostText: { color: theme.colors.navy, fontWeight: '800' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 6 },
  addText: { fontSize: 13, fontWeight: '800', color: theme.colors.primary },
});
