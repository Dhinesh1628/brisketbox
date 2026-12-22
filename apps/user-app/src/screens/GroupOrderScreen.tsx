import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, Alert, ActivityIndicator, Share } from 'react-native';
import { theme } from '../theme';
import { api, type DeliverySlot, type GroupView } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { setActiveGroup, clearActiveGroup, useActiveGroup } from '../services/group';

interface Props {
  onBrowse: () => void;
  onRequireLogin: () => void;
}

const fmtClose = (when: string) =>
  new Date(when).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const SITE = 'https://brisketbox.vercel.app';

// Building group orders: neighbours order and pay separately but share one slot, shop and rider,
// and pay a lower delivery fee. Same idea as the website's group page.
export const GroupOrderScreen: React.FC<Props> = ({ onBrowse, onRequireLogin }) => {
  const { user } = useAuth();
  const active = useActiveGroup();
  const [group, setGroup] = useState<GroupView | null>(null);
  const [mineAll, setMine] = useState<GroupView[]>([]);
  const mine = user ? mineAll : [];
  const [slots, setSlots] = useState<DeliverySlot[]>([]);
  const [building, setBuilding] = useState('');
  const [pincode, setPincode] = useState('');
  const [slotId, setSlotId] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMine = useCallback(() => {
    if (!user) return;
    api.getMyGroups().then(setMine).catch(() => setMine([]));
  }, [user]);
  useEffect(loadMine, [loadMine, group?.code]);
  useEffect(() => {
    api.getDeliverySlots().then((d) => setSlots((d?.slots || []).filter((s) => !s.isFull && !s.isPastCutoff))).catch(() => setSlots([]));
  }, []);

  const byDay = useMemo(() => {
    const m = new Map<string, DeliverySlot[]>();
    slots.forEach((s) => {
      const k = s.dayLabel || (s.isToday ? 'Today' : 'Tomorrow');
      m.set(k, [...(m.get(k) || []), s]);
    });
    return [...m.entries()];
  }, [slots]);

  const open = async (code: string) => {
    setError(null);
    setBusy(true);
    try { setGroup(await api.getGroup(code.trim().toUpperCase())); }
    catch (e: any) { setError(e?.message || 'Group not found.'); }
    finally { setBusy(false); }
  };

  const create = async () => {
    if (!user) return onRequireLogin();
    setError(null);
    if (building.trim().length < 3) return setError('Enter your building or society name.');
    if (pincode.replace(/\D/g, '').length !== 6) return setError('Enter the 6-digit pincode.');
    if (!slotId) return setError('Pick a delivery slot.');
    setBusy(true);
    try {
      const created = await api.createGroup({ building: building.trim(), pincode: pincode.replace(/\D/g, ''), slotId });
      await setActiveGroup(created);
      setGroup(created);
    } catch (e: any) {
      setError(e?.message || 'Could not start the group.');
    } finally {
      setBusy(false);
    }
  };

  const orderWith = async (g: GroupView) => {
    await setActiveGroup(g);
    Alert.alert('Ordering with ' + g.building, 'Add your cuts, then check out. Delivery uses the group slot and fee.');
    onBrowse();
  };

  const share = (g: GroupView) =>
    Share.share({
      message: `Join our ${g.building} BrisketBox order for ${g.slotLabel}. Everyone orders and pays for their own cuts, and delivery is just ₹${g.deliveryFee} (free above ₹${g.freeDeliveryAbove}). ${SITE}/group/${g.code}`,
    }).catch(() => {});

  const close = (g: GroupView) =>
    Alert.alert('Close this group?', 'Neighbours will not be able to add new orders.', [
      { text: 'Keep open', style: 'cancel' },
      {
        text: 'Close group', style: 'destructive',
        onPress: async () => {
          try {
            const closed = await api.closeGroup(g.code);
            setGroup(closed);
            if (active?.code === closed.code) await clearActiveGroup();
          } catch (e: any) { Alert.alert('Could not close', e?.message || 'Please try again.'); }
        },
      },
    ]);

  if (group) {
    const isActive = active?.code === group.code;
    return (
      <ScrollView contentContainerStyle={styles.scroll}>
        <Pressable style={styles.backLink} onPress={() => setGroup(null)} accessibilityRole="button" accessibilityLabel="All groups"><Text style={styles.link}>‹ All groups</Text></Pressable>
        <View style={styles.card}>
          <Text style={styles.kicker}>Building group order</Text>
          <Text style={styles.h1}>{group.building}</Text>
          <Text style={styles.meta}>Started by {group.organiserFirstName} · pincode {group.pincode} · code {group.code}</Text>
          <Text style={styles.line}>Delivery {group.slotLabel}</Text>
          <Text style={styles.line}>⏰ {group.isOpen ? `Order before ${fmtClose(group.closesAt)}` : 'Closed for new orders'}</Text>
          <Text style={styles.line}>{group.memberCount} of {group.maxMembers} {group.memberCount === 1 ? 'order' : 'orders'} so far</Text>
          <Text style={styles.note}>
            Everyone orders and pays for their own cuts. One rider brings the whole building&apos;s orders together, so delivery is ₹{group.deliveryFee} instead of ₹40 (free above ₹{group.freeDeliveryAbove}).
          </Text>
          {group.isOpen ? (
            <>
              {isActive ? (
                <>
                  <Pressable style={styles.primary} onPress={onBrowse} accessibilityRole="button"><Text style={styles.primaryText}>Keep adding cuts</Text></Pressable>
                  <Pressable style={styles.ghost} onPress={() => clearActiveGroup()} accessibilityRole="button"><Text style={styles.ghostText}>Stop ordering with this group</Text></Pressable>
                </>
              ) : (
                <Pressable style={styles.primary} onPress={() => orderWith(group)} accessibilityRole="button"><Text style={styles.primaryText}>Order with {group.building}</Text></Pressable>
              )}
              <Pressable style={styles.ghost} onPress={() => share(group)} accessibilityRole="button"><Text style={styles.ghostText}>Share with neighbours</Text></Pressable>
              {group.isOrganiser && (
                <Pressable style={styles.ghost} onPress={() => close(group)} accessibilityRole="button"><Text style={[styles.ghostText, { color: '#b91c1c' }]}>Close group</Text></Pressable>
              )}
            </>
          ) : null}
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text style={styles.kicker}>Order with your building</Text>
        <Text style={styles.sub}>Start or join a group order: one rider, one slot, lower delivery fee.</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput style={[styles.input, { flex: 1 }]} value={joinCode} onChangeText={setJoinCode} autoCapitalize="characters" autoCorrect={false} placeholder="Group code" placeholderTextColor={theme.colors.textMuted} accessibilityLabel="Group code" />
          <Pressable style={styles.small} onPress={() => joinCode.trim() && open(joinCode)} accessibilityRole="button" accessibilityLabel="Join group"><Text style={styles.smallText}>Join</Text></Pressable>
        </View>
      </View>

      {mine.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.label}>Your groups</Text>
          {mine.map((g) => (
            <Pressable key={g.code} style={styles.row} onPress={() => setGroup(g)} accessibilityRole="button">
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{g.building}</Text>
                <Text style={styles.meta}>{g.slotLabel} · {g.isOpen ? 'Open' : 'Closed'}</Text>
              </View>
              <Text style={styles.link}>View</Text>
            </Pressable>
          ))}
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.label}>Start a group</Text>
        <TextInput style={styles.input} value={building} onChangeText={setBuilding} placeholder="Building or society name" placeholderTextColor={theme.colors.textMuted} accessibilityLabel="Building or society name" />
        <TextInput style={styles.input} value={pincode} onChangeText={setPincode} keyboardType="number-pad" maxLength={6} placeholder="Pincode" placeholderTextColor={theme.colors.textMuted} accessibilityLabel="Pincode" />
        <Text style={styles.label}>Delivery slot</Text>
        {byDay.map(([day, list]) => (
          <View key={day} style={{ gap: 6 }}>
            <Text style={styles.meta}>{day}</Text>
            <View style={styles.wrap}>
              {list.map((s) => (
                <Pressable key={s.id} style={[styles.chip, slotId === s.id && styles.chipActive]} onPress={() => setSlotId(s.id)} accessibilityRole="radio" accessibilityState={{ checked: slotId === s.id }}>
                  <Text style={[styles.chipText, slotId === s.id && { color: '#ffffff' }]}>{s.label.replace(/^[^,]+,\s*/, '')}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
        {!!error && <Text style={styles.error}>{error}</Text>}
        <Pressable style={[styles.primary, busy && { opacity: 0.6 }]} onPress={create} disabled={busy} accessibilityRole="button" accessibilityState={{ disabled: busy, busy }}>
          {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryText}>Start group order</Text>}
        </Pressable>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 12, paddingBottom: 100 },
  card: { backgroundColor: theme.colors.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, padding: 16, gap: 10 },
  kicker: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', color: '#047857' },
  h1: { fontSize: 22, fontWeight: '900', color: theme.colors.navy },
  sub: { fontSize: 13, color: theme.colors.textSecondary },
  meta: { fontSize: 12, color: theme.colors.textSecondary },
  line: { fontSize: 14, color: theme.colors.navy },
  note: { fontSize: 12, color: '#065f46', backgroundColor: '#ecfdf5', padding: 10, borderRadius: 10 },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: theme.colors.textSecondary },
  input: { borderWidth: 1, borderColor: theme.colors.borderStrong, backgroundColor: theme.colors.surfaceSubtle, borderRadius: 10, paddingHorizontal: 12, height: 44, fontSize: 14, color: theme.colors.navy },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: theme.colors.border },
  chipActive: { backgroundColor: theme.colors.navy, borderColor: theme.colors.navy },
  chipText: { fontSize: 12, fontWeight: '700', color: theme.colors.navyMuted },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingVertical: 8, borderTopWidth: 1, borderTopColor: theme.colors.border },
  rowTitle: { fontSize: 14, fontWeight: '800', color: theme.colors.navy },
  backLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { color: theme.colors.primary, fontWeight: '800', fontSize: 13 },
  error: { color: theme.colors.danger, fontSize: 13 },
  primary: { backgroundColor: theme.colors.primary, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#ffffff', fontSize: 14, fontWeight: '800' },
  ghost: { height: 46, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: 13, fontWeight: '800', color: theme.colors.navy },
  small: { backgroundColor: theme.colors.navy, paddingHorizontal: 18, height: 44, borderRadius: 10, justifyContent: 'center' },
  smallText: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
});
