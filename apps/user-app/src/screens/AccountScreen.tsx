import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Alert, ActivityIndicator, Image, RefreshControl } from 'react-native';
import { orderStatusLabel, getProductWeightOptions } from '@brisketbox/shared';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { assetUrl } from '../config';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { Reveal } from '../components/Motion';
import { ProfileTab } from '../components/account/ProfileTab';
import { SettingsTab } from '../components/account/SettingsTab';
import { PickupTab } from '../components/account/PickupTab';
import { ob, font } from '../config/onboardingTheme';
import { WalletScreen } from './WalletScreen';

export type AccountSegment = 'profile' | 'orders' | 'wallet' | 'pickup' | 'settings';

interface Props {
  /** Which section to show: 'orders' for the Orders tab, 'profile' for the 5-section Account hub */
  section: 'orders' | 'profile';
  onBrowse: () => void;
  onTrackOrder: (orderId: string) => void;
  onOpenWallet: () => void;
  onOpenCart: () => void;
  onRequireLogin: () => void;
  onOpenGroups?: () => void;
  onOpenChat?: () => void;
  onOpenSupport?: () => void;
}

const ACCOUNT_SEGMENTS: { id: AccountSegment; label: string }[] = [
  { id: 'profile', label: 'Profile' },
  { id: 'orders', label: 'Orders' },
  { id: 'wallet', label: 'Wallet' },
  { id: 'pickup', label: 'Pickup' },
  { id: 'settings', label: 'Settings' },
];

// The website's customer dashboard for the phone: Orders tab and 5-section Account hub.
export const AccountScreen: React.FC<Props> = ({ section, onBrowse, onTrackOrder, onOpenWallet, onOpenCart, onRequireLogin, onOpenGroups, onOpenChat, onOpenSupport }) => {
  const { user, logout, refreshUser } = useAuth();
  const { addItem } = useCart();
  const [reordering, setReordering] = useState<string | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);

  // Put the items of a past order back in the cart at today's prices, skipping anything sold out.
  const reorder = async (o: any) => {
    setReordering(o.id);
    let added = 0;
    let skipped = 0;
    try {
      for (const it of o.items || []) {
        try {
          const p = await api.getProduct(it.productId);
          if (!p || p.stock <= 0) { skipped++; continue; }
          // Price the pack size the same way the product page and the server do
          const weight = it.selectedWeight || it.weight || p.unit;
          const opt = getProductWeightOptions(p).find((o) => o.weight === weight);
          addItem(p, opt?.weight || weight, it.selectedCutStyle || it.cutStyle, it.quantity || 1, opt?.price, opt?.mrp);
          added++;
        } catch {
          skipped++;
        }
      }
    } finally {
      setReordering(null);
    }
    if (added === 0) return Alert.alert('Reorder', 'None of these items are available right now.');
    if (skipped > 0) Alert.alert('Reorder', `${added} item(s) added. ${skipped} could not be added because they are unavailable.`, [{ text: 'View cart', onPress: onOpenCart }, { text: 'OK' }]);
    else onOpenCart();
  };
  const [segment, setSegment] = useState<AccountSegment>('profile');
  const activeSegment: AccountSegment = section === 'orders' ? 'orders' : segment;
  const [showAddresses, setShowAddresses] = useState(false);
  const openSegment = (id: AccountSegment, addresses = false) => { setShowAddresses(addresses); setSegment(id); };
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const list = await api.getMyOrders();
      setOrders(list || []);
      setError(null);
    } catch {
      setError('Could not load your orders. Pull down to retry.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  // First load (pull-to-refresh uses load); results are ignored once the screen has closed
  useEffect(() => {
    if (!user) return;
    let live = true;
    api.getMyOrders()
      .then((list) => { if (live) { setOrders(list || []); setError(null); } })
      .catch(() => { if (live) setError('Could not load your orders. Pull down to retry.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [user]);

  const renderLoginPrompt = (title: string, subtitle: string) => (
    <View style={styles.center}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptySub}>{subtitle}</Text>
      <Pressable style={styles.primary} onPress={onRequireLogin}><Text style={styles.primaryText}>Login</Text></Pressable>
    </View>
  );

  if (!user && section === 'orders') {
    return renderLoginPrompt(
      'Sign in to view your orders',
      'Track live deliveries, view invoices and reorder past cuts.'
    );
  }

  const cancel = (o: any) =>
    Alert.alert('Cancel this order?', `#${o.orderNumber || o.id} will be cancelled. Any online payment is refunded.`, [
      { text: 'Keep order', style: 'cancel' },
      {
        text: 'Cancel order', style: 'destructive',
        onPress: async () => {
          try {
            await api.cancelOrder(o.id);
            await Promise.all([load(), refreshUser()]);
          } catch (e: any) {
            Alert.alert('Could not cancel', e?.message || 'Please try again.');
          }
        },
      },
    ]);

  const statusColor = (s: string) =>
    s === 'DELIVERED' || s === 'COOLER_RETURNED' ? { bg: '#ecfdf5', fg: '#065f46' }
      : s === 'CANCELLED' || s === 'REFUNDED' ? { bg: '#fef2f2', fg: '#991b1b' }
      : { bg: '#fffbeb', fg: '#92400e' };

  return (
    <View style={styles.container}>
      {section === 'orders' ? (
        <View style={styles.sectionBar}>
          <Text style={styles.sectionTitle}>{`My Orders (${orders.length})`}</Text>
        </View>
      ) : (
        <View style={styles.segmentBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.segmentScroll}>
            {ACCOUNT_SEGMENTS.map((seg) => {
              const active = activeSegment === seg.id;
              return (
                <Pressable
                  key={seg.id}
                  style={({ pressed }) => [styles.segmentPill, active && styles.segmentPillActive, pressed && { transform: [{ scale: 0.97 }] }]}
                  onPress={() => openSegment(seg.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{seg.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      <Reveal key={activeSegment} delay={0} duration={180} rise={6} style={{ flex: 1 }}>
      {activeSegment === 'wallet' ? (
        <WalletScreen onShop={onBrowse} onRequireLogin={onRequireLogin} />
      ) : activeSegment === 'pickup' ? (
        !user ? renderLoginPrompt('Return your cold box', 'Sign in to request a cold box pickup.') : <PickupTab />
      ) : activeSegment === 'settings' ? (
        <SettingsTab
          signedIn={!!user}
          onProfile={() => openSegment('profile')}
          onAddresses={() => openSegment('profile', true)}
          onWallet={() => openSegment('wallet')}
          onSupport={onOpenSupport}
          onChat={onOpenChat}
          onLogout={() => setConfirmLogout(true)}
        />
      ) : activeSegment === 'orders' ? (
        !user ? (
          renderLoginPrompt(
            'Sign in to view your orders',
            'Track live deliveries, view invoices and reorder past cuts.'
          )
        ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} colors={[ob.red]} />}
        >
          {!!onOpenGroups && (
            <Pressable style={styles.card} onPress={onOpenGroups}>
              <Text style={styles.orderNo}>Order with your building</Text>
              <Text style={styles.meta}>Start or join a group order: one rider, one slot, lower delivery fee.</Text>
            </Pressable>
          )}
          {loading ? (
            <ActivityIndicator color={ob.red} style={{ marginTop: 40 }} />
          ) : error ? (
            <Text style={styles.error}>{error}</Text>
          ) : orders.length === 0 ? (
            <View style={styles.center}>
              <Text style={styles.emptyTitle}>No orders placed yet</Text>
              <Text style={styles.emptySub}>Explore fresh fish, chicken and mutton cuts packed in cold boxes.</Text>
              <Pressable style={styles.primary} onPress={onBrowse}><Text style={styles.primaryText}>Browse Fresh Cuts</Text></Pressable>
            </View>
          ) : (
            orders.map((o) => {
              const st = String(o.orderStatus || o.status || '').toUpperCase().replace(/\s+/g, '_');
              const c = statusColor(st);
              const done = st === 'DELIVERED' || st === 'CANCELLED' || st === 'COOLER_RETURNED';
              const policy = o.customerPolicy;
              const canCancel = policy ? policy.canCancel : !done && st !== 'PACKED' && st !== 'OUT_FOR_DELIVERY';
              return (
                <View key={o.id} style={styles.card}>
                  <View style={styles.cardTop}>
                    <Text style={styles.orderNo} numberOfLines={1}>#{o.orderNumber || o.id}</Text>
                    <View style={[styles.chip, { backgroundColor: c.bg }]}>
                      <Text style={[styles.chipText, { color: c.fg }]}>{orderStatusLabel(o.orderStatus || o.status)}</Text>
                    </View>
                  </View>
                  <Text style={styles.meta}>
                    {o.createdAt ? new Date(o.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                    {o.paymentStatus ? `  ·  Payment: ${o.paymentStatus}` : ''}
                  </Text>
                  {(o.items || []).map((it: any, i: number) => (
                    <View key={i} style={styles.itemRow}>
                      <Image source={{ uri: assetUrl(it.image || it.imageUrl || `/images/products/${it.productId}.webp`) }} style={styles.itemImg} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemName} numberOfLines={1}>{it.name}</Text>
                        <Text style={styles.itemSub}>{it.quantity} x ₹{it.price}{it.cutStyle ? ` (${it.cutStyle})` : ''}</Text>
                      </View>
                    </View>
                  ))}
                  <View style={styles.cardBottom}>
                    <Text style={styles.total}>₹{o.total ?? o.totalAmount}</Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {canCancel && (
                        <Pressable style={styles.ghost} onPress={() => cancel(o)}><Text style={[styles.ghostText, { color: '#b91c1c' }]}>Cancel</Text></Pressable>
                      )}
                      {done && (
                        <Pressable style={[styles.small, reordering === o.id && { opacity: 0.6 }]} onPress={() => reorder(o)} disabled={reordering !== null}>
                          <Text style={styles.smallText}>{reordering === o.id ? 'Adding...' : 'Reorder'}</Text>
                        </Pressable>
                      )}
                      {!done && (
                        <Pressable style={styles.small} onPress={() => onTrackOrder(o.id)}><Text style={styles.smallText}>Track</Text></Pressable>
                      )}
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
        )
      ) : !user ? (
        renderLoginPrompt(
          'Your BrisketBox Profile',
          'Sign in to manage your name, mobile number and saved addresses.'
        )
      ) : (
        <ProfileTab
          user={user}
          showAddresses={showAddresses}
          onOrders={() => openSegment('orders')}
          onWallet={() => openSegment('wallet')}
          onLogout={() => setConfirmLogout(true)}
        />
      )}
      </Reveal>

      <ConfirmDialog
        visible={confirmLogout}
        title="Log out?"
        message="You will be signed out. Log in again to order, track deliveries or use your wallet."
        confirmLabel="Logout"
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => { setConfirmLogout(false); logout(); }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ob.bg },
  sectionBar: { paddingHorizontal: 16, paddingVertical: 14, backgroundColor: ob.bg, borderBottomWidth: 1, borderBottomColor: ob.border },
  sectionTitle: { fontSize: 16, fontFamily: font.bold, color: ob.text },
  segmentBar: { backgroundColor: ob.bg, borderBottomWidth: 1, borderBottomColor: ob.border },
  segmentScroll: { paddingHorizontal: 16, paddingVertical: 8, gap: 8, flexDirection: 'row' },
  segmentPill: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, backgroundColor: ob.surface, justifyContent: 'center' },
  segmentPillActive: { backgroundColor: ob.red },
  segmentText: { fontSize: 13, fontFamily: font.semibold, color: ob.text },
  segmentTextActive: { color: '#ffffff' },
  scroll: { padding: 16, gap: 12, paddingBottom: 100 },
  center: { alignItems: 'center', padding: 32, gap: 8 },
  emptyTitle: { fontSize: 16, fontFamily: font.semibold, color: ob.text },
  emptySub: { fontSize: 13, color: ob.muted, textAlign: 'center' },
  error: { color: ob.error, textAlign: 'center', marginTop: 30 },
  card: { backgroundColor: ob.bg, borderRadius: 16, borderWidth: 1, borderColor: ob.border, padding: 14, gap: 8 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNo: { fontSize: 15, fontFamily: font.bold, color: ob.text, flexShrink: 1, marginRight: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  chipText: { fontSize: 11, fontFamily: font.semibold },
  meta: { fontSize: 11, color: ob.muted },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, backgroundColor: ob.surface, borderRadius: 12 },
  itemImg: { width: 44, height: 44, borderRadius: 8, backgroundColor: ob.border },
  itemName: { fontSize: 13, fontFamily: font.semibold, color: ob.text },
  itemSub: { fontSize: 11, color: ob.muted },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTopWidth: 1, borderTopColor: ob.border },
  total: { fontSize: 18, fontFamily: font.bold, color: ob.text },
  small: { backgroundColor: ob.red, paddingHorizontal: 16, height: 38, borderRadius: 10, justifyContent: 'center' },
  smallText: { color: '#ffffff', fontSize: 13, fontFamily: font.semibold },
  ghost: { borderWidth: 1, borderColor: ob.border, paddingHorizontal: 14, height: 38, borderRadius: 10, justifyContent: 'center' },
  ghostText: { fontSize: 13, fontFamily: font.semibold },
  primary: { backgroundColor: ob.red, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, marginTop: 6 },
  primaryText: { color: '#ffffff', fontSize: 14, fontFamily: font.semibold },
});
