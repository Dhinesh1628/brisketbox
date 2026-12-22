import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, RefreshControl, Pressable } from 'react-native';
import { Wallet, ShieldCheck, ShoppingBag } from 'lucide-react-native';
import { theme } from '../theme';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

interface WalletTx {
  id?: string;
  type: 'credit' | 'debit';
  amount: number;
  title?: string;
  description?: string;
  date?: string;
  timestamp?: string;
  balanceAfter?: number;
}

const formatDate = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
};

const STEPS = [
  { title: 'Fresh Delivery', text: 'Packed in a cold box for direct delivery.' },
  { title: 'Customer Support', text: 'If you ever have any issue with your order, let us know promptly for quick resolution.' },
  { title: '1-Click Checkout', text: 'Use your wallet balance to pay for your fresh meat cuts. If your wallet covers 100% of the total, you pay ₹0 out of pocket.' },
];

interface Props {
  onShop: () => void;
  onRequireLogin: () => void;
}

// The website's wallet tab for the phone: account, balance, how it works and the passbook.
export const WalletScreen: React.FC<Props> = ({ onShop, onRequireLogin }) => {
  const { user, refreshUser } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);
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

  // First load (pull-to-refresh uses load); results are ignored once the screen has closed
  useEffect(() => {
    if (!user) return;
    let live = true;
    api.getWallet()
      .then((data) => {
        if (!live) return;
        setBalance(Number(data?.balance) || 0);
        setTransactions(Array.isArray(data?.transactions) ? [...data.transactions].reverse() : []);
        setFailed(false);
      })
      .catch(() => { if (live) setFailed(true); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [user]);

  if (!user) {
    return (
      <View style={styles.center}>
        <Wallet size={40} color={theme.colors.textMuted} />
        <Text style={styles.emptyTitle}>Sign in to see your wallet</Text>
        <Text style={styles.emptyText}>Refunds and credits you receive are kept here and can be used on your next order.</Text>
        <Pressable style={styles.shopBtnDark} onPress={onRequireLogin} accessibilityRole="button" accessibilityLabel="Login"><Text style={styles.shopBtnDarkText}>Login</Text></Pressable>
      </View>
    );
  }

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color={theme.colors.primary} /></View>;
  }

  const shown = balance ?? Number(user.walletBalance || 0);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); refreshUser(); }} colors={[theme.colors.primary]} />}
    >
      {/* Account details */}
      <View style={styles.account}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{(user.name || 'U')[0].toUpperCase()}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.accName} numberOfLines={1}>{user.name}</Text>
          <Text style={styles.accEmail} numberOfLines={1}>{user.email}</Text>
          {user.authProvider === 'google' && <Text style={styles.verified}>✓ Verified with Google</Text>}
        </View>
      </View>

      <View style={styles.titleRow}>
        <View style={styles.titleIcon}><Wallet size={16} color="#047857" /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>BrisketBox Vault Wallet</Text>
          <Text style={styles.titleSub}>Your direct store credit from refunds and order credits.</Text>
        </View>
      </View>

      {/* Balance hero */}
      <View style={styles.hero}>
        <View style={styles.heroCircle} />
        <View style={styles.heroBadges}>
          <View style={styles.heroBadge}>
            <ShieldCheck size={13} color="#ffffff" />
            <Text style={styles.heroBadgeText}>Active Store Credit</Text>
          </View>
          <Text style={styles.heroNever}>• Never Expires</Text>
        </View>
        <Text style={styles.heroLabel}>Available Balance</Text>
        <Text style={styles.heroAmount}>₹{shown} <Text style={styles.heroInr}>INR</Text></Text>
        <Text style={styles.heroText}>
          Ready to redeem on your next order. At checkout, turn on the wallet option to deduct this amount directly.
        </Text>
        <Pressable style={styles.shopBtn} onPress={onShop} accessibilityRole="button" accessibilityLabel="Shop Cuts and Use Wallet">
          <ShoppingBag size={16} color="#047857" />
          <Text style={styles.shopBtnText}>Shop Cuts (Use Wallet)</Text>
        </Pressable>
      </View>

      {failed && <Text style={styles.errorText}>Could not load your wallet activity. Pull down to try again.</Text>}

      {/* How it works */}
      <View style={styles.card}>
        <Text style={styles.cardKicker}>How the BrisketBox Wallet works</Text>
        {STEPS.map((s, i) => (
          <View key={s.title} style={styles.step}>
            <View style={styles.stepNo}><Text style={styles.stepNoText}>{i + 1}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.stepTitle}>{s.title}</Text>
              <Text style={styles.stepText}>{s.text}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* Passbook */}
      <View style={styles.card}>
        <View style={styles.passHead}>
          <View style={{ flex: 1 }}>
            <Text style={styles.passTitle}>Wallet Passbook</Text>
            <Text style={styles.titleSub}>History of refunds and order credits.</Text>
          </View>
          <Text style={styles.count}>{transactions.length} {transactions.length === 1 ? 'transaction' : 'transactions'}</Text>
        </View>
        {transactions.length === 0 && !failed && <Text style={styles.emptyText}>No wallet activity yet.</Text>}
        {transactions.map((tx, i) => {
          const credit = tx.type === 'credit';
          return (
            <View key={tx.id || i} style={[styles.tx, i > 0 && styles.txBorder]}>
              <View style={[styles.txIcon, credit ? styles.txCredit : styles.txDebit]}>
                <Text style={[styles.txSign, { color: credit ? '#047857' : theme.colors.primary }]}>{credit ? '+' : '−'}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.txTitleRow}>
                  <Text style={styles.txTitle} numberOfLines={1}>{tx.title || (credit ? 'Credit' : 'Payment')}</Text>
                  <Text style={[styles.txTag, credit ? styles.txTagCredit : styles.txTagDebit]}>{credit ? 'CREDIT' : 'DEBIT'}</Text>
                </View>
                {!!tx.description && <Text style={styles.txDesc}>{tx.description}</Text>}
                <Text style={styles.txDate}>{formatDate(tx.date || tx.timestamp)}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.txAmount, credit && { color: '#047857' }]}>{credit ? '+' : '−'}₹{tx.amount}</Text>
                {typeof tx.balanceAfter === 'number' && <Text style={styles.txBal}>Balance: ₹{tx.balanceAfter}</Text>}
              </View>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  content: { padding: 16, gap: 14, paddingBottom: 100 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: theme.colors.navy },
  emptyText: { fontSize: 13, color: theme.colors.textSecondary, textAlign: 'center', lineHeight: 19 },
  errorText: { fontSize: 13, color: theme.colors.danger },
  shopBtnDark: { backgroundColor: theme.colors.primary, height: 46, paddingHorizontal: 28, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  shopBtnDarkText: { color: '#ffffff', fontWeight: '800' },
  account: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#ffffff', fontSize: 19, fontWeight: '900' },
  accName: { fontSize: 16, fontWeight: '900', color: theme.colors.navy },
  accEmail: { fontSize: 12, color: theme.colors.textSecondary },
  verified: { marginTop: 4, alignSelf: 'flex-start', fontSize: 12, fontWeight: '800', color: theme.colors.emerald, backgroundColor: theme.colors.emeraldLight, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  titleIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: theme.colors.emeraldLight, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '900', color: theme.colors.navy },
  titleSub: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 1 },
  hero: { overflow: 'hidden', borderRadius: 24, padding: 20, backgroundColor: '#047857', gap: 6 },
  heroCircle: { position: 'absolute', right: -50, top: -50, width: 190, height: 190, borderRadius: 95, backgroundColor: 'rgba(255,255,255,0.10)' },
  heroBadges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  heroBadgeText: { color: '#ffffff', fontSize: 12, fontWeight: '800', textTransform: 'uppercase' },
  heroNever: { color: '#d1fae5', fontSize: 12, fontWeight: '600' },
  heroLabel: { color: '#d1fae5', fontSize: 12, fontWeight: '600', marginTop: 8 },
  heroAmount: { color: '#ffffff', fontSize: 44, lineHeight: 50, fontWeight: '900' },
  heroInr: { fontSize: 14, fontWeight: '700', color: '#a7f3d0' },
  heroText: { color: '#d1fae5', fontSize: 12, lineHeight: 18 },
  shopBtn: { marginTop: 10, height: 48, borderRadius: 12, backgroundColor: '#ffffff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  shopBtnText: { color: '#064e3b', fontWeight: '900', fontSize: 13 },
  card: { backgroundColor: theme.colors.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, padding: 16, gap: 12 },
  cardKicker: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', color: theme.colors.textSecondary },
  step: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: 12, backgroundColor: theme.colors.surfaceSubtle },
  stepNo: { width: 26, height: 26, borderRadius: 8, backgroundColor: theme.colors.emeraldLight, alignItems: 'center', justifyContent: 'center' },
  stepNoText: { fontSize: 12, fontWeight: '900', color: theme.colors.emerald },
  stepTitle: { fontSize: 13, fontWeight: '800', color: theme.colors.navy },
  stepText: { fontSize: 12, color: theme.colors.textSecondary, lineHeight: 17, marginTop: 2 },
  passHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  passTitle: { fontSize: 15, fontWeight: '900', color: theme.colors.navy },
  count: { fontSize: 12, fontWeight: '700', color: theme.colors.textSecondary },
  tx: { flexDirection: 'row', gap: 10, paddingVertical: 12 },
  txBorder: { borderTopWidth: 1, borderTopColor: theme.colors.border },
  txIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  txCredit: { backgroundColor: theme.colors.emeraldLight },
  txDebit: { backgroundColor: theme.colors.primaryLight },
  txSign: { fontSize: 18, fontWeight: '900' },
  txTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  txTitle: { flexShrink: 1, fontSize: 13, fontWeight: '800', color: theme.colors.navy },
  txTag: { fontSize: 12, lineHeight: 16, fontWeight: '800', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' },
  txTagCredit: { backgroundColor: theme.colors.emeraldLight, color: theme.colors.emerald },
  txTagDebit: { backgroundColor: theme.colors.surfaceSubtle, color: theme.colors.navyMuted },
  txDesc: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 2 },
  txDate: { fontSize: 12, lineHeight: 16, color: theme.colors.textMuted, marginTop: 2 },
  txAmount: { fontSize: 15, fontWeight: '900', color: theme.colors.navy },
  txBal: { fontSize: 12, lineHeight: 16, color: theme.colors.textSecondary, marginTop: 2, fontWeight: '600' },
});
