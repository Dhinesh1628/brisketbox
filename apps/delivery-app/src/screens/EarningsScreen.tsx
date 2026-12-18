import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { theme } from '../theme';
import { useRider } from '../context/RiderContext';

export const EarningsScreen: React.FC = () => {
  const { profile, error } = useRider();

  const rows: Array<[string, string]> = profile
    ? [
        ['Deliveries today', String(profile.deliveriesToday ?? 0)],
        ['Total deliveries', String(profile.totalDeliveries ?? 0)],
        ['Cash in hand to deposit', `₹${profile.cashInHand ?? 0}`],
        ...(profile.upiId ? ([['Payout UPI ID', profile.upiId]] as Array<[string, string]>) : []),
      ]
    : [];

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <Text style={styles.heroSub}>Earned today</Text>
          <Text style={styles.heroTotal}>{profile ? `₹${profile.earningsToday ?? 0}` : '—'}</Text>
        </View>

        {rows.map(([label, value]) => (
          <View key={label} style={styles.row}>
            <Text style={styles.rowTitle}>{label}</Text>
            <Text style={styles.rowAmount}>{value}</Text>
          </View>
        ))}

        {!!error && <Text style={styles.errorText}>{error}</Text>}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  scrollContent: { padding: theme.spacing.lg, gap: theme.spacing.md },
  heroCard: { backgroundColor: theme.colors.fleetCard, borderRadius: theme.radius.lg, padding: theme.spacing.lg, alignItems: 'center' },
  heroSub: { fontSize: 13, color: theme.colors.textMuted },
  heroTotal: { fontSize: 36, fontWeight: theme.typography.weightBold, color: '#ffffff', marginTop: 4 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: theme.colors.fleetCard,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
  },
  rowTitle: { fontSize: 14, color: theme.colors.textSecondary },
  rowAmount: { flexShrink: 1, fontSize: 14, fontWeight: theme.typography.weightBold, color: '#ffffff' },
  errorText: { color: '#fca5a5', fontSize: 13 },
});
