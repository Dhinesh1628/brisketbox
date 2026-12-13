import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, Alert, ActivityIndicator, Image, RefreshControl } from 'react-native';
import { orderStatusLabel, getProductWeightOptions } from '@brisketbox/shared';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { theme } from '../theme';
import { assetUrl } from '../config';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { SavedAddresses } from '../components/SavedAddresses';

interface Props {
  /** Which section to show: they are separate screens, like the website's dashboard sections */
  section: 'orders' | 'profile';
  onBrowse: () => void;
  onTrackOrder: (orderId: string) => void;
  onOpenWallet: () => void;
  onOpenCart: () => void;
  onRequireLogin: () => void;
  onOpenGroups?: () => void;
}

// The website's customer dashboard for the phone: My Orders and Profile.
export const AccountScreen: React.FC<Props> = ({ section, onBrowse, onTrackOrder, onOpenWallet, onOpenCart, onRequireLogin, onOpenGroups }) => {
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
  const tab = section;
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [city, setCity] = useState(user?.city || '');
  const [address, setAddress] = useState(user?.address || '');
  const [saving, setSaving] = useState(false);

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

  if (!user) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>
          {section === 'orders' ? 'Sign in to view your orders' : 'Your BrisketBox Account'}
        </Text>
        <Text style={styles.emptySub}>
          {section === 'orders'
            ? 'Track live deliveries, view invoices and reorder past cuts.'
            : 'Sign in to manage your profile, saved addresses and wallet.'}
        </Text>
        <Pressable style={styles.primary} onPress={onRequireLogin}><Text style={styles.primaryText}>Login</Text></Pressable>
      </View>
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

  const save = async () => {
    setSaving(true);
    try {
      await api.updateProfile({ name: name.trim(), phone: phone.trim(), city: city.trim(), address: address.trim() });
      await refreshUser();
      Alert.alert('Saved', 'Your details are updated.');
    } catch (e: any) {
      Alert.alert('Could not save', e?.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const statusColor = (s: string) =>
    s === 'DELIVERED' || s === 'COOLER_RETURNED' ? { bg: '#ecfdf5', fg: '#065f46' }
      : s === 'CANCELLED' || s === 'REFUNDED' ? { bg: '#fef2f2', fg: '#991b1b' }
      : { bg: '#fffbeb', fg: '#92400e' };

  return (
    <View style={styles.container}>
      <View style={styles.sectionBar}>
        <Text style={styles.sectionTitle}>{tab === 'orders' ? `My Orders (${orders.length})` : 'Profile'}</Text>
      </View>

      {tab === 'orders' ? (
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} colors={[theme.colors.primary]} />}
        >
          {!!onOpenGroups && (
            <Pressable style={styles.card} onPress={onOpenGroups}>
              <Text style={styles.orderNo}>Order with your building</Text>
              <Text style={styles.meta}>Start or join a group order: one rider, one slot, lower delivery fee.</Text>
            </Pressable>
          )}
          {loading ? (
            <ActivityIndicator color={theme.colors.primary} style={{ marginTop: 40 }} />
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
                    <Text style={styles.orderNo}>#{o.orderNumber || o.id}</Text>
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
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{(user.name || 'U')[0].toUpperCase()}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.orderNo} numberOfLines={1}>{user.name}</Text>
              <Text style={styles.meta} numberOfLines={1}>{user.email}</Text>
              {user.authProvider === 'google' && <Text style={styles.verified}>✓ Verified with Google</Text>}
            </View>
          </View>
          <View style={styles.card}>
            <Text style={styles.label}>Name</Text>
            <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={theme.colors.textMuted} />
            <Text style={styles.label}>Email</Text>
            <TextInput style={[styles.input, { opacity: 0.6 }]} value={user.email} editable={false} />
            <Text style={styles.label}>Mobile number</Text>
            <TextInput style={styles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="10-digit mobile" placeholderTextColor={theme.colors.textMuted} />
            <Text style={styles.label}>City</Text>
            <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder="City" placeholderTextColor={theme.colors.textMuted} />
            <Text style={styles.label}>Address</Text>
            <TextInput style={[styles.input, { height: 72 }]} value={address} onChangeText={setAddress} multiline placeholder="Flat, building and street" placeholderTextColor={theme.colors.textMuted} />
            <Pressable style={[styles.primary, saving && { opacity: 0.6 }]} onPress={save} disabled={saving}>
              {saving ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryText}>Save changes</Text>}
            </Pressable>
          </View>
          <SavedAddresses />
          <Pressable style={styles.card} onPress={onOpenWallet}>
            <Text style={styles.label}>BrisketBox Wallet</Text>
            <Text style={styles.total}>₹{Number(user.walletBalance || 0)}</Text>
          </Pressable>
          <Pressable style={styles.ghostWide} onPress={() => setConfirmLogout(true)}><Text style={[styles.ghostText, { color: '#b91c1c' }]}>Log out</Text></Pressable>
          <ConfirmDialog
            visible={confirmLogout}
            title="Log out?"
            message="You will need to log in again to order, track deliveries or use your wallet."
            confirmLabel="Log out"
            destructive
            onCancel={() => setConfirmLogout(false)}
            onConfirm={() => { setConfirmLogout(false); logout(); }}
          />
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  sectionBar: { paddingHorizontal: 16, paddingVertical: 14, backgroundColor: theme.colors.surface, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  sectionTitle: { fontSize: 16, fontWeight: '900', color: theme.colors.navy },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#ffffff', fontSize: 19, fontWeight: '900' },
  verified: { marginTop: 4, alignSelf: 'flex-start', fontSize: 11, fontWeight: '800', color: '#047857', backgroundColor: '#ecfdf5', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  tabs: { flexDirection: 'row', backgroundColor: theme.colors.surface, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  tab: { flex: 1, paddingVertical: 14, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabActive: { borderBottomColor: theme.colors.primary },
  tabText: { fontSize: 13, fontWeight: '700', color: theme.colors.textSecondary },
  tabTextActive: { color: theme.colors.primary },
  scroll: { padding: 16, gap: 12, paddingBottom: 100 },
  center: { alignItems: 'center', padding: 32, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: theme.colors.navy },
  emptySub: { fontSize: 13, color: theme.colors.textSecondary, textAlign: 'center' },
  error: { color: theme.colors.danger, textAlign: 'center', marginTop: 30 },
  card: { backgroundColor: theme.colors.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, padding: 14, gap: 8 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNo: { fontSize: 15, fontWeight: '900', color: theme.colors.navy },
  chip: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  chipText: { fontSize: 11, fontWeight: '800' },
  meta: { fontSize: 11, color: theme.colors.textMuted },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, backgroundColor: theme.colors.surfaceSubtle, borderRadius: 12 },
  itemImg: { width: 44, height: 44, borderRadius: 8, backgroundColor: theme.colors.border },
  itemName: { fontSize: 13, fontWeight: '800', color: theme.colors.navy },
  itemSub: { fontSize: 11, color: theme.colors.textSecondary },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTopWidth: 1, borderTopColor: theme.colors.border },
  total: { fontSize: 18, fontWeight: '900', color: theme.colors.navy },
  small: { backgroundColor: theme.colors.primary, paddingHorizontal: 16, height: 38, borderRadius: 10, justifyContent: 'center' },
  smallText: { color: '#ffffff', fontSize: 13, fontWeight: '800' },
  ghost: { borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 14, height: 38, borderRadius: 10, justifyContent: 'center' },
  ghostWide: { borderWidth: 1, borderColor: theme.colors.border, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.surface },
  ghostText: { fontSize: 13, fontWeight: '800' },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: theme.colors.textSecondary },
  input: { borderWidth: 1, borderColor: theme.colors.borderStrong, backgroundColor: theme.colors.surfaceSubtle, borderRadius: 10, paddingHorizontal: 12, height: 44, fontSize: 14, color: theme.colors.navy },
  primary: { backgroundColor: theme.colors.primary, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, marginTop: 6 },
  primaryText: { color: '#ffffff', fontSize: 14, fontWeight: '800' },
});
