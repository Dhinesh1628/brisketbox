import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, Image, Pressable } from 'react-native';
import { ShieldCheck, Scale, Thermometer, Store, Clock, Camera, AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react-native';
import { theme } from '../theme';
import { api, type Passport } from '../services/api';

const fmtTime = (when: string | null) => {
  if (!when) return null;
  const d = new Date(when);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};
const grams = (g: number | null) => (g === null ? '—' : g >= 1000 ? `${(g / 1000).toFixed(g % 1000 === 0 ? 0 : 2)} kg` : `${g} g`);

// The order's freshness passport, the same record the website shows from the seal label's QR code.
export const PassportScreen: React.FC<{ token: string; onBack: () => void }> = ({ token, onBack }) => {
  const [p, setP] = useState<Passport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.getPassport(token)
      .then((x) => { if (!cancelled) setP(x); })
      .catch((e) => { if (!cancelled) setError(e?.message || 'This freshness passport could not be found.'); });
    return () => { cancelled = true; };
  }, [token]);

  const back = (
    <Pressable onPress={onBack} style={styles.back} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back">
      <ArrowLeft size={18} color={theme.colors.navy} /><Text style={styles.backText}>Back</Text>
    </Pressable>
  );

  if (error) {
    return (
      <View style={styles.center}>
        <AlertCircle size={32} color={theme.colors.textMuted} />
        <Text style={styles.h1}>Passport not found</Text>
        <Text style={styles.muted}>We could not open this freshness passport. Please try again in a moment.</Text>
        {back}
      </View>
    );
  }
  if (!p) return <View style={styles.center}><ActivityIndicator color={theme.colors.primary} size="large" /><Text style={styles.muted}>Loading freshness passport…</Text></View>;

  const steps: [string, string | null][] = [
    ['Ordered', p.timeline.orderedAt],
    ['Cutting started', p.timeline.cuttingStartedAt],
    ['Packed and sealed', p.timeline.packedAt],
    ['Picked up by rider', p.timeline.pickedUpAt],
    ['Delivered', p.timeline.deliveredAt],
  ];
  const weighed = p.items.filter((i) => i.orderedGrams !== null);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.colors.bg }} contentContainerStyle={styles.content}>
      {back}
      <View style={styles.card}>
        <View style={styles.kicker}><ShieldCheck size={14} color="#047857" /><Text style={styles.kickerText}>Freshness passport</Text></View>
        <Text style={styles.h1}>Order #{p.orderRef}</Text>
        <View style={styles.tags}>
          {!!p.sealTag && <Text style={styles.tag}>Seal {p.sealTag}</Text>}
          {!!p.batchLotId && <Text style={styles.tag}>Batch {p.batchLotId}</Text>}
          {p.stage === 'cancelled' && <Text style={styles.tag}>Order cancelled</Text>}
        </View>
      </View>

      {!!p.packPhotoUrl && (
        <View style={[styles.card, { padding: 0, overflow: 'hidden' }]}>
          <Image source={{ uri: p.packPhotoUrl }} style={{ width: '100%', height: 260 }} resizeMode="cover" accessibilityLabel="Your order photographed at the shop when it was packed" />
          <View style={[styles.row, { padding: 12 }]}><Camera size={13} color={theme.colors.textSecondary} /><Text style={[styles.muted, { flex: 1 }]}>Photographed at the shop when it was packed{fmtTime(p.timeline.packedAt) ? `, ${fmtTime(p.timeline.packedAt)}` : ''}</Text></View>
        </View>
      )}

      <View style={styles.card}>
        <View style={styles.row}><Store size={15} color={theme.colors.navy} /><Text style={styles.h2}>Cut and packed by</Text></View>
        <Text style={styles.strong}>{p.shop.name}{p.shop.city ? `, ${p.shop.city}` : ''}</Text>
        {!!p.shop.butcher && <Text style={styles.muted}>Butcher: {p.shop.butcher}</Text>}
        {!!p.shop.record && <Text style={styles.good}>This shop packed {p.shop.record.fullWeightPercent}% of its last {p.shop.record.orders} weighed {p.shop.record.orders === 1 ? 'order' : 'orders'} at full weight.</Text>}
      </View>

      <View style={styles.card}>
        <View style={styles.row}><Scale size={15} color={theme.colors.navy} /><Text style={styles.h2}>Honest weight</Text></View>
        {p.weight?.allFull ? (
          <View style={styles.row}><CheckCircle2 size={15} color="#047857" /><Text style={[styles.strong, { color: '#047857' }]}>Packed at full weight</Text></View>
        ) : p.weight && p.weight.totalRefund > 0 ? (
          <Text style={styles.strong}>Packed slightly under weight, so ₹{p.weight.totalRefund} was given back automatically.</Text>
        ) : null}
        {weighed.length === 0 ? <Text style={styles.muted}>No scale readings were recorded for this order.</Text> : weighed.map((it, i) => (
          <View key={i} style={styles.line}>
            <Text style={[styles.body, { flex: 1 }]}>{it.name}{it.cutStyle ? ` · ${it.cutStyle}` : ''}</Text>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.strong}>{grams(it.packedGrams)} <Text style={styles.muted}>of {grams(it.orderedGrams)}</Text></Text>
              {it.weightStatus === 'full' && <Text style={[styles.muted, { color: '#047857' }]}>Full weight</Text>}
              {it.weightStatus === 'under' && <Text style={styles.muted}>₹{it.refund} back</Text>}
              {it.weightStatus === 'unweighed' && <Text style={styles.muted}>Not weighed</Text>}
            </View>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <View style={styles.row}><Thermometer size={15} color={theme.colors.navy} /><Text style={styles.h2}>Cold chain</Text></View>
        {p.coldChain.count === 0 ? <Text style={styles.muted}>No temperature readings were recorded for this order.</Text> : (
          <>
            <Text style={[styles.strong, p.coldChain.allSafe && { color: '#047857' }]}>
              {p.coldChain.allSafe ? `Kept at or below ${p.coldChain.safeMaxC}°C at every check` : `${p.coldChain.count} readings between ${p.coldChain.min}°C and ${p.coldChain.max}°C (safe limit ${p.coldChain.safeMaxC}°C)`}
            </Text>
            {p.coldChain.readings.map((r, i) => (
              <View key={i} style={styles.line}>
                <Text style={[styles.muted, { flex: 1 }]}>{fmtTime(r.at) || r.time || '—'} · {r.source}</Text>
                <Text style={[styles.strong, r.temp > p.coldChain.safeMaxC && { textDecorationLine: 'underline' }]}>{r.temp}°C</Text>
              </View>
            ))}
          </>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.row}><Clock size={15} color={theme.colors.navy} /><Text style={styles.h2}>Journey</Text></View>
        {steps.map(([label, at]) => (
          <View key={label} style={styles.row}>
            <View style={[styles.dot, { backgroundColor: at ? '#059669' : theme.colors.border }]} />
            <Text style={[styles.body, { flex: 1, color: at ? theme.colors.navy : theme.colors.textMuted }]}>{label}</Text>
            <Text style={styles.muted}>{fmtTime(at) || ''}</Text>
          </View>
        ))}
      </View>

      <Text style={[styles.muted, { textAlign: 'center' }]}>Every reading here was recorded by the shop or rider while handling this order. BrisketBox never fills in missing data.</Text>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 60 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 44, paddingVertical: 4 },
  backText: { fontSize: 14, fontWeight: '800', color: theme.colors.navy },
  card: { backgroundColor: theme.colors.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, padding: 16, gap: 8 },
  kicker: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kickerText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', color: theme.colors.emerald },
  h1: { fontSize: 20, fontWeight: '900', color: theme.colors.navy },
  h2: { fontSize: 14, fontWeight: '900', color: theme.colors.navy },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { fontSize: 12, color: theme.colors.navyMuted, backgroundColor: theme.colors.surfaceSubtle, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 4 },
  strong: { fontSize: 14, fontWeight: '800', color: theme.colors.navy },
  body: { fontSize: 14, color: theme.colors.navy },
  muted: { fontSize: 12, color: theme.colors.textSecondary },
  good: { fontSize: 12, color: theme.colors.emerald, backgroundColor: theme.colors.emeraldLight, padding: 10, borderRadius: 10, overflow: 'hidden' },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
