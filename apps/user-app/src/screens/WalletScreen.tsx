import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { Wallet, ArrowUpRight, ArrowDownLeft } from 'lucide-react-native';
import { theme } from '../theme';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

interface WalletTx {
  id?: string;
  type: 'credit' | 'debit';
  amount: number;
  title?: string;
  description?: string;
  timestamp?: string;
}

const formatDate = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

// The customer's wallet: the balance and every credit and debit, exactly as the server records them.
export const WalletScreen: React.FC = () => {
  const { user } = useAuth();
  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState<WalletTx[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api.getWallet();
      setBalance(Number(data?.balance) || 0);
      setTransactions(Array.isArray(data?.transactions) ? [...data.transactions].reverse() : []);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (user) load();
    else setLoading(false);
  }, [user, load]);

  if (!user) {
    return (
      <View style={styles.center}>
        <Wallet size={40} color={theme.colors.textMuted} />
        <Text style={styles.emptyTitle}>Sign in to see your wallet</Text>
        <Text style={styles.emptyText}>Refunds and credits you receive are kept here and can be used on your next order.</Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
    >
      <View style={styles.balanceCard}>
        <View>
          <Text style={styles.balanceLabel}>Wallet balance</Text>
          <Text style={styles.balanceAmount}>₹{balance}</Text>
        </View>
        <View style={styles.iconCircle}>
          <Wallet size={24} color="#ffffff" />
        </View>
      </View>

      {failed && <Text style={styles.errorText}>Could not load your wallet. Pull down to try again.</Text>}

      <View style={styles.ledger}>
        <Text style={styles.ledgerHeader}>Activity</Text>
        {transactions.length === 0 && !failed && <Text style={styles.emptyText}>No wallet activity yet.</Text>}
        {transactions.map((tx, i) => {
          const credit = tx.type === 'credit';
          return (
            <View key={tx.id || i} style={[styles.row, i !== transactions.length - 1 && styles.rowBorder]}>
              <View style={[styles.txIcon, credit ? styles.txCredit : styles.txDebit]}>
                {credit ? <ArrowDownLeft size={16} color={theme.colors.emerald} /> : <ArrowUpRight size={16} color={theme.colors.navy} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.txTitle}>{tx.title || (credit ? 'Credit' : 'Payment')}</Text>
                {!!tx.description && <Text style={styles.txDesc} numberOfLines={1}>{tx.description}</Text>}
                <Text style={styles.txDate}>{formatDate(tx.timestamp)}</Text>
              </View>
              <Text style={[styles.txAmount, credit ? { color: theme.colors.emerald } : { color: theme.colors.navy }]}>
                {credit ? '+' : '-'} ₹{tx.amount}
              </Text>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  content: { padding: theme.spacing.lg, gap: theme.spacing.md, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  emptyTitle: { fontSize: 18, fontWeight: theme.typography.weightBold, color: theme.colors.navy },
  emptyText: { fontSize: 14, color: theme.colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  errorText: { fontSize: 13, color: theme.colors.danger },
  balanceCard: {
    backgroundColor: theme.colors.navy,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balanceLabel: { color: '#cbd5e1', fontSize: 13 },
  balanceAmount: { color: '#ffffff', fontSize: 34, fontWeight: '800', marginTop: 4 },
  iconCircle: { width: 48, height: 48, borderRadius: 24, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' },
  ledger: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.md,
  },
  ledgerHeader: { fontSize: 16, fontWeight: theme.typography.weightBold, color: theme.colors.navy, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  txIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  txCredit: { backgroundColor: theme.colors.emeraldLight },
  txDebit: { backgroundColor: theme.colors.surfaceSubtle },
  txTitle: { fontSize: 14, fontWeight: theme.typography.weightSemi, color: theme.colors.navy },
  txDesc: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 1 },
  txDate: { fontSize: 11, color: theme.colors.textMuted, marginTop: 2 },
  txAmount: { fontSize: 15, fontWeight: theme.typography.weightBold },
});
