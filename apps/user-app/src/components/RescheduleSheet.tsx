import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from './BottomSheet';
import { Banner, Button } from './account/ui';
import { api, type DeliverySlot } from '../services/api';
import { ob, font } from '../config/onboardingTheme';

const dayOf = (s: DeliverySlot) => s.dayLabel || (s.isToday ? 'Today' : 'Tomorrow');

/** Move an order to another delivery slot. The server enforces the 2-hour and 2-times rules. */
export function RescheduleSheet({ order, onClose, onDone }: { order: any; onClose: () => void; onDone: (order: any) => void }) {
  const [slots, setSlots] = useState<DeliverySlot[] | null>(null);
  const [day, setDay] = useState('');
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    api.getDeliverySlots()
      .then((d) => {
        if (!live) return;
        const list = (d.slots || []).filter((s) => !s.isFull && !s.isPastCutoff && s.id !== order.deliverySlotId);
        setSlots(list);
        setDay(list[0] ? dayOf(list[0]) : '');
      })
      .catch(() => { if (live) { setSlots([]); setError('Could not load delivery slots.'); } });
    return () => { live = false; };
  }, [order.deliverySlotId]);

  const days = useMemo(() => [...new Set((slots || []).map(dayOf))], [slots]);
  const shown = (slots || []).filter((s) => dayOf(s) === day);
  const chosen = (slots || []).find((s) => s.id === selected);

  const submit = async () => {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.rescheduleOrder(order.id, selected);
      onDone(res.order);
    } catch (err: any) {
      setError(err.message || 'Could not reschedule.');
      setBusy(false);
    }
  };

  return (
    <BottomSheet title="Reschedule delivery" onClose={onClose}>
      <Text style={styles.sub}>Current: {order.deliverySlot}. Free until 2 hours before your slot, up to 2 times.</Text>
      {slots === null && <ActivityIndicator color={ob.red} />}
      {slots && slots.length === 0 && !error && <Text style={styles.sub}>No other slots are available right now.</Text>}
      {slots && slots.length > 0 && (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days} accessibilityRole="tablist">
            {days.map((d) => (
              <Pressable key={d} style={[styles.day, day === d && styles.dayOn]} onPress={() => setDay(d)} accessibilityRole="tab" accessibilityState={{ selected: day === d }}>
                <Text style={[styles.dayText, day === d && { color: '#ffffff' }]}>{d}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={{ gap: 8 }} accessibilityRole="radiogroup">
            {shown.map((s) => (
              <Pressable key={s.id} style={[styles.slot, selected === s.id && styles.slotOn]} onPress={() => setSelected(s.id)} accessibilityRole="radio" accessibilityState={{ checked: selected === s.id }}>
                <Text style={styles.slotText}>{s.label}</Text>
                {typeof s.availableCapacity === 'number' && <Text style={styles.sub}>{s.availableCapacity} left</Text>}
              </Pressable>
            ))}
          </View>
          {chosen?.isPreorder && <Text style={styles.pre}>Pre-order day: the shop cuts your order fresh on the delivery day.</Text>}
        </>
      )}
      {!!error && <Banner tone="error" text={error} />}
      <Button label="Move my delivery" onPress={submit} busy={busy} style={!selected ? { opacity: 0.5 } : undefined} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sub: { fontSize: 13, lineHeight: 19, fontFamily: font.regular, color: ob.muted },
  days: { gap: 8 },
  day: { minHeight: 44, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: ob.border, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: ob.text, borderColor: ob.text },
  dayText: { fontSize: 13, fontFamily: font.semibold, color: ob.text },
  slot: { minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: ob.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  slotOn: { borderColor: ob.red, backgroundColor: '#FDEDF1' },
  slotText: { flex: 1, fontSize: 14, fontFamily: font.semibold, color: ob.text },
  pre: { fontSize: 12, lineHeight: 17, fontFamily: font.medium, color: ob.ok, backgroundColor: '#ECFDF5', borderRadius: 10, padding: 10 },
});
