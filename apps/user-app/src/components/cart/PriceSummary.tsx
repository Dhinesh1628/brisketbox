import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { ReceiptText } from 'lucide-react-native';
import { font, ob } from '../../config/onboardingTheme';
import { Card, CardTitle, Pulse, rupees } from './ui';

export interface Bill {
  subtotal: number; delivery: number; discount: number; coupon: string | null;
  memberDiscount?: number; memberPlan?: string | null;
  tip: number; express: number; wallet: number; total: number;
}

export function PriceSummary({ bill, checking }: { bill: Bill; checking: boolean }) {
  const row = (label: string, value: string, good = false) => (
    <View style={styles.row} key={label}>
      <Text style={[styles.label, good && styles.good]}>{label}</Text>
      <Text style={[styles.value, good && styles.good]}>{value}</Text>
    </View>
  );
  return (
    <Card>
      <CardTitle icon={<ReceiptText size={18} color={ob.redText} />} title="Price details" right={checking ? <ActivityIndicator size="small" color={ob.muted} accessibilityLabel="Checking prices" /> : null} />
      {row('Item total', rupees(bill.subtotal))}
      {row('Delivery fee', bill.delivery === 0 ? 'FREE' : rupees(bill.delivery), bill.delivery === 0)}
      {bill.express > 0 && row('Express delivery', rupees(bill.express))}
      {bill.discount > 0 && row(`Discount${bill.coupon ? ` (${bill.coupon})` : ''}`, `− ${rupees(bill.discount)}`, true)}
      {(bill.memberDiscount ?? 0) > 0 && row(`Member discount${bill.memberPlan ? ` (${bill.memberPlan})` : ''}`, `− ${rupees(bill.memberDiscount!)}`, true)}
      {bill.tip > 0 && row('Delivery partner tip', rupees(bill.tip))}
      {bill.wallet > 0 && row('Wallet credit', `− ${rupees(bill.wallet)}`, true)}
      <View style={[styles.row, styles.total]}>
        <Text style={styles.totalText}>Grand total</Text>
        <Pulse style={styles.totalText}>{rupees(bill.total)}</Pulse>
      </View>
      <Text style={styles.fine}>No packaging or handling charges.</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  label: { flex: 1, fontFamily: font.regular, fontSize: 13, color: ob.muted },
  value: { fontFamily: font.semibold, fontSize: 13, color: ob.text },
  good: { color: ob.ok },
  total: { borderTopWidth: 1, borderTopColor: ob.border, paddingTop: 10, alignItems: 'center' },
  totalText: { fontFamily: font.extrabold, fontSize: 17, color: ob.text },
  fine: { fontFamily: font.regular, fontSize: 12, color: ob.muted },
});
