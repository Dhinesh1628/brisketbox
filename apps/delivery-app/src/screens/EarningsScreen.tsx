import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Pressable } from 'react-native';
import { RefreshCw } from 'lucide-react-native';
import { theme } from '../theme';
import { useRider } from '../context/RiderContext';

export const EarningsScreen: React.FC = () => {
  const { profile, loading, error, fetchOrders } = useRider();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchOrders();
    setRefreshing(false);
  };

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
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#ffffff" />}
        showsVerticalScrollIndicator={false}
      >
        {!!error && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable style={styles.retryBtn} onPress={fetchOrders}>
              <RefreshCw size={14} color="#ffffff" />
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        )}

        {loading && !refreshing && !profile ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={theme.colors.primary} />
            <Text style={styles.emptyText}>Loading earnings...</Text>
          </View>
        ) : !profile ? (
          <View style={styles.centerState}>
            <Text style={styles.emptyText}>No earnings profile available yet. Pull down to refresh.</Text>
          </View>
        ) : (
          <>
            <View style={styles.heroCard}>
              <Text style={styles.heroSub}>Earned today</Text>
              <Text style={styles.heroTotal}>₹{profile.earningsToday ?? 0}</Text>
            </View>

            {rows.map(([label, value]) => (
              <View key={label} style={styles.row}>
                <Text style={styles.rowTitle}>{label}</Text>
                <Text style={styles.rowAmount}>{value}</Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  scrollContent: { padding: theme.spacing.lg, gap: theme.spacing.md, flexGrow: 1 },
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
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: theme.colors.dangerBg,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
  },
  errorText: { color: '#fca5a5', fontSize: 13, flex: 1 },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
  },
  retryText: { color: '#ffffff', fontSize: 12, fontWeight: theme.typography.weightBold },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 48, gap: 10 },
  emptyText: { color: theme.colors.textMuted, fontSize: 13, textAlign: 'center' },
});
