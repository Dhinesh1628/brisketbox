import React, { useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ban, CalendarClock, CheckCircle2, ChevronRight, Clock, FileText, Headphones, PackageOpen, RotateCcw, Star, Truck, Users } from 'lucide-react-native';
import { orderStatusLabel } from '@brisketbox/shared';
import { Reveal } from '../Motion';
import { Shimmer } from '../PremiumMotion';
import { Button, press } from './ui';
import { canRate } from '../RateDeliverySheet';
import { assetUrl } from '../../config';
import { ob, font } from '../../config/onboardingTheme';

const STEPS = ['Confirmed', 'Being cut', 'Packed', 'On the way', 'Delivered'];
const STEP_OF: Record<string, number> = {
  PENDING: 0, PENDING_PAYMENT: 0, CONFIRMED: 0, PREPARING: 1, QUALITY_CHECK: 1, PACKED: 2, READY_FOR_PICKUP: 2,
  RIDER_ASSIGNED: 2, PICKED_UP: 3, OUT_FOR_DELIVERY: 3, ARRIVED: 3, DELIVERED: 4, COOLER_RETURNED: 4,
};
const ENDED = ['DELIVERED', 'COOLER_RETURNED', 'CANCELLED', 'REFUNDED', 'RETURNED_TO_HUB'];

const statusOf = (o: any) => String(o.orderStatus || o.status || '').toUpperCase().replace(/\s+/g, '_');

/** What the customer needs to know about the money; nothing when there is nothing useful to say. */
function paymentNote(o: any, status: string) {
  const paid = String(o.paymentStatus || '').toUpperCase();
  if (paid === 'PAID') return 'Paid';
  if (paid === 'REFUNDED') return 'Refunded';
  if (status !== 'CANCELLED' && /cash|\bcod\b/i.test(String(o.paymentMethod || ''))) return 'Cash on delivery';
  return '';
}

interface Props {
  orders: any[];
  loading: boolean;
  error: string | null;
  refreshing: boolean;
  reordering: string | null;
  onRefresh: () => void;
  onBrowse: () => void;
  onTrack: (id: string) => void;
  onReorder: (order: any) => void;
  onCancel: (order: any) => void;
  onHelp: (order: any) => void;
  onInvoice: (order: any) => void;
  onReschedule: (order: any) => void;
  onRate: (order: any) => void;
  onOpenGroups?: () => void;
}

export function OrdersList({ orders, loading, error, refreshing, reordering, onRefresh, onBrowse, onTrack, onReorder, onCancel, onHelp, onInvoice, onReschedule, onRate, onOpenGroups }: Props) {
  const [filter, setFilter] = useState<'All' | 'Active' | 'Past'>('All');
  const active = orders.filter((o) => !ENDED.includes(statusOf(o)));
  const shown = filter === 'All' ? orders : filter === 'Active' ? active : orders.filter((o) => ENDED.includes(statusOf(o)));
  const counts = { All: orders.length, Active: active.length, Past: orders.length - active.length };

  return (
    <ScrollView contentContainerStyle={styles.scroll} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[ob.red]} />}>
      {!!onOpenGroups && (
        <Pressable style={(s) => [styles.group, press(s)]} onPress={onOpenGroups} accessibilityRole="button">
          <View style={styles.groupIcon}><Users size={20} color={ob.red} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.groupTitle}>Order with your building</Text>
            <Text style={styles.sub}>One rider, one slot, lower delivery fee</Text>
          </View>
          <ChevronRight size={18} color={ob.muted} />
        </Pressable>
      )}

      {loading ? (
        <View style={{ gap: 12, marginTop: 12 }}>{[0, 1, 2].map((i) => <Shimmer key={i} style={{ height: 96, borderRadius: 16 }} />)}</View>
      ) : error ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>{error}</Text>
          <Button label="Try again" onPress={onRefresh} />
        </View>
      ) : orders.length === 0 ? (
        <View style={styles.empty}>
          <PackageOpen size={40} color={ob.muted} strokeWidth={1.5} />
          <Text style={styles.emptyTitle}>No orders yet</Text>
          <Text style={styles.emptyText}>Fresh fish, chicken and mutton cuts, packed in a cold box.</Text>
          <Button label="Browse fresh cuts" onPress={onBrowse} />
        </View>
      ) : (
        <>
          <View style={styles.filters}>
            {(['All', 'Active', 'Past'] as const).map((f) => (
              <Pressable key={f} style={[styles.filter, filter === f && styles.filterOn]} onPress={() => setFilter(f)} accessibilityRole="button" accessibilityState={{ selected: filter === f }}>
                <Text style={[styles.filterText, filter === f && { color: ob.text }]}>{f} ({counts[f]})</Text>
              </Pressable>
            ))}
          </View>
          {shown.length === 0 && <Text style={[styles.emptyText, { marginTop: 24 }]}>No {filter.toLowerCase()} orders.</Text>}
          {shown.map((o, index) => {
            const status = statusOf(o);
            const ended = ENDED.includes(status);
            const bad = status === 'CANCELLED' || status === 'REFUNDED' || status === 'RETURNED_TO_HUB';
            const tone = bad ? { bg: '#FEF2F2', fg: '#B42332', Icon: Ban } : ended ? { bg: '#ECFDF5', fg: ob.ok, Icon: CheckCircle2 } : { bg: '#FFF7E6', fg: '#92400E', Icon: Truck };
            const items: any[] = o.items || [];
            const policy = o.customerPolicy;
            const canCancel = policy ? policy.canCancel : !ended && !['PACKED', 'OUT_FOR_DELIVERY'].includes(status);
            const canReschedule = Boolean(policy?.canReschedule) && !ended;
            const rateable = canRate(o);
            const step = STEP_OF[status] ?? 0;
            const note = paymentNote(o, status);
            return (
              <Reveal key={o.id} delay={Math.min(index, 4) * 50} duration={200} rise={8}>
                <View style={styles.card}>
                  <View style={styles.top}>
                    <View style={[styles.pill, { backgroundColor: tone.bg }]}>
                      <tone.Icon size={14} color={tone.fg} />
                      <Text style={[styles.pillText, { color: tone.fg }]}>{orderStatusLabel(o.orderStatus || o.status)}</Text>
                    </View>
                    <Text style={styles.sub}>{o.createdAt ? new Date(o.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</Text>
                  </View>

                  {items.map((it, i) => (
                    <View key={i} style={styles.item}>
                      <Image source={{ uri: assetUrl(it.image || it.imageUrl || `/images/products/${it.productId}.webp`) }} style={styles.image} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.itemName} numberOfLines={1}>{it.name}</Text>
                        <Text style={styles.sub} numberOfLines={1}>
                          Qty {it.quantity}{it.selectedWeight || it.weight ? ` · ${it.selectedWeight || it.weight}` : ''}{it.selectedCutStyle || it.cutStyle ? ` · ${it.selectedCutStyle || it.cutStyle}` : ''}
                        </Text>
                      </View>
                      <Text style={styles.price}>₹{it.price * it.quantity}</Text>
                    </View>
                  ))}

                  {!ended && (
                    <View accessibilityLabel={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
                      <View style={styles.track}>
                        {STEPS.map((s, i) => <View key={s} style={[styles.bar, i <= step && { backgroundColor: ob.red }]} />)}
                      </View>
                      <View style={styles.slot}>
                        <Clock size={14} color={ob.muted} />
                        <Text style={styles.sub}>{o.deliverySlot || STEPS[step]}</Text>
                      </View>
                    </View>
                  )}

                  <View style={styles.totalRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.total}>₹{o.total ?? o.totalAmount}{note ? <Text style={styles.sub}>  {note}</Text> : null}</Text>
                      <Text style={styles.number} selectable numberOfLines={1}>#{o.orderNumber || o.id}</Text>
                    </View>
                  </View>

                  <View style={styles.actions}>
                    <Pressable style={(s) => [styles.ghost, press(s)]} onPress={() => onInvoice(o)} accessibilityRole="button" accessibilityLabel="Invoice">
                      <FileText size={16} color={ob.text} />
                      <Text style={styles.ghostText}>Invoice</Text>
                    </Pressable>
                    {canReschedule && (
                      <Pressable style={(s) => [styles.ghost, press(s)]} onPress={() => onReschedule(o)} accessibilityRole="button">
                        <CalendarClock size={16} color={ob.text} />
                        <Text style={styles.ghostText}>Reschedule</Text>
                      </Pressable>
                    )}
                    {rateable && (
                      <Pressable style={(s) => [styles.ghost, press(s)]} onPress={() => onRate(o)} accessibilityRole="button">
                        <Star size={16} color="#F5A524" fill="#F5A524" />
                        <Text style={styles.ghostText}>Rate</Text>
                      </Pressable>
                    )}
                    <Pressable style={(s) => [styles.ghost, press(s)]} onPress={() => onHelp(o)} accessibilityRole="button">
                      <Headphones size={16} color={ob.text} />
                      <Text style={styles.ghostText}>Help</Text>
                    </Pressable>
                    {canCancel && !ended && (
                      <Pressable style={(s) => [styles.ghost, press(s)]} onPress={() => onCancel(o)} accessibilityRole="button">
                        <Text style={[styles.ghostText, { color: ob.error }]}>Cancel</Text>
                      </Pressable>
                    )}
                    {ended ? (
                      <Pressable style={(s) => [styles.main, reordering === o.id && { opacity: 0.6 }, press(s)]} onPress={() => onReorder(o)} disabled={reordering !== null} accessibilityRole="button">
                        <RotateCcw size={16} color="#ffffff" />
                        <Text style={styles.mainText}>{reordering === o.id ? 'Adding…' : 'Reorder'}</Text>
                      </Pressable>
                    ) : (
                      <Pressable style={(s) => [styles.main, press(s)]} onPress={() => onTrack(o.id)} accessibilityRole="button">
                        <Truck size={16} color="#ffffff" />
                        <Text style={styles.mainText}>Track order</Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              </Reveal>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 12, paddingBottom: 96, width: '100%', maxWidth: ob.maxWidth, alignSelf: 'center' },
  group: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: ob.surface },
  groupIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: ob.bg, alignItems: 'center', justifyContent: 'center' },
  groupTitle: { fontSize: 14, lineHeight: 20, fontFamily: font.semibold, color: ob.text },
  sub: { fontSize: 12, lineHeight: 17, fontFamily: font.regular, color: ob.muted },
  filters: { flexDirection: 'row', backgroundColor: ob.surface, borderRadius: 12, padding: 4 },
  filter: { flex: 1, minHeight: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  filterOn: { backgroundColor: ob.bg, boxShadow: '0px 1px 4px rgba(23,25,35,0.1)' },
  filterText: { fontSize: 13, fontFamily: font.semibold, color: ob.muted },
  card: { backgroundColor: ob.bg, borderRadius: 18, borderWidth: 1, borderColor: ob.border, padding: 16, gap: 12, boxShadow: '0px 2px 8px rgba(23,25,35,0.06)' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 28, borderRadius: 14 },
  pillText: { fontSize: 12, fontFamily: font.semibold },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  image: { width: 56, height: 56, borderRadius: 12, backgroundColor: ob.surface },
  itemName: { fontSize: 14, lineHeight: 20, fontFamily: font.semibold, color: ob.text },
  price: { fontSize: 14, fontFamily: font.semibold, color: ob.text },
  track: { flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: ob.border },
  slot: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  totalRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: ob.border, paddingTop: 12 },
  total: { fontSize: 18, lineHeight: 24, fontFamily: font.bold, color: ob.text },
  number: { fontSize: 12, lineHeight: 17, fontFamily: font.regular, color: ob.muted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ghost: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: ob.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  ghostText: { fontSize: 13, fontFamily: font.semibold, color: ob.text },
  main: { flex: 1, minWidth: 110, minHeight: 44, borderRadius: 12, backgroundColor: ob.red, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  mainText: { fontSize: 13, fontFamily: font.semibold, color: '#ffffff' },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 32, paddingHorizontal: 16 },
  emptyTitle: { fontSize: 16, fontFamily: font.bold, color: ob.text },
  emptyText: { fontSize: 13, lineHeight: 19, fontFamily: font.regular, color: ob.muted, textAlign: 'center', marginBottom: 8 },
});
