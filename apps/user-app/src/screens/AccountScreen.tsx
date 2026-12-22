import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Alert } from 'react-native';
import { getProductWeightOptions } from '@brisketbox/shared';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { Reveal } from '../components/Motion';
import { ProfileTab } from '../components/account/ProfileTab';
import { SettingsTab } from '../components/account/SettingsTab';
import { OrdersList } from '../components/account/OrdersList';
import { TicketSheet } from '../components/TicketSheet';
import { RateDeliverySheet } from '../components/RateDeliverySheet';
import { RescheduleSheet } from '../components/RescheduleSheet';
import { InvoiceSheet } from '../components/InvoiceSheet';
import { ob, font } from '../config/onboardingTheme';
import { WalletScreen } from './WalletScreen';

export type AccountSegment = 'profile' | 'orders' | 'wallet' | 'settings';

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
  /** Open the profile already scrolled to the saved addresses. */
  startAtAddresses?: boolean;
}

const ACCOUNT_SEGMENTS: { id: AccountSegment; label: string }[] = [
  { id: 'profile', label: 'Profile' },
  { id: 'orders', label: 'Orders' },
  { id: 'wallet', label: 'Wallet' },
  { id: 'settings', label: 'Settings' },
];

// The website's customer dashboard for the phone: Orders tab and 5-section Account hub.
export const AccountScreen: React.FC<Props> = ({ section, onBrowse, onTrackOrder, onOpenWallet, onOpenCart, onRequireLogin, onOpenGroups, onOpenChat, onOpenSupport, startAtAddresses }) => {
  const { user, logout, refreshUser } = useAuth();
  const { addItem } = useCart();
  const [reordering, setReordering] = useState<string | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [cancelling, setCancelling] = useState<any>(null);
  const [helpFor, setHelpFor] = useState<any>(null);
  const [invoiceFor, setInvoiceFor] = useState<any>(null);
  const [rescheduleFor, setRescheduleFor] = useState<any>(null);
  const [rateFor, setRateFor] = useState<any>(null);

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
  const [showAddresses, setShowAddresses] = useState(!!startAtAddresses);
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
      <Pressable style={styles.primary} onPress={onRequireLogin} accessibilityRole="button" accessibilityLabel="Login"><Text style={styles.primaryText}>Login</Text></Pressable>
    </View>
  );

  if (!user && section === 'orders') {
    return renderLoginPrompt(
      'Sign in to view your orders',
      'Track live deliveries, view invoices and reorder past cuts.'
    );
  }

  const cancel = async (o: any) => {
    setCancelling(null);
    try {
      await api.cancelOrder(o.id);
      await Promise.all([load(), refreshUser()]);
    } catch (e: any) {
      Alert.alert('Could not cancel', e?.message || 'Please try again.');
    }
  };

  return (
    <View style={styles.container}>
      {section === 'orders' ? (
        <View style={styles.sectionBar}>
          <Text style={styles.sectionTitle}>My Orders</Text>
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
        <OrdersList
          orders={orders}
          loading={loading}
          error={error}
          refreshing={refreshing}
          reordering={reordering}
          onRefresh={() => { setRefreshing(true); load(); }}
          onBrowse={onBrowse}
          onTrack={onTrackOrder}
          onReorder={reorder}
          onCancel={setCancelling}
          onHelp={setHelpFor}
          onInvoice={setInvoiceFor}
          onReschedule={setRescheduleFor}
          onRate={setRateFor}
          onOpenGroups={onOpenGroups}
        />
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

      {helpFor && <TicketSheet orderNumber={helpFor.orderNumber || helpFor.id} orders={orders} onClose={() => setHelpFor(null)} />}
      {invoiceFor && <InvoiceSheet order={invoiceFor} onClose={() => setInvoiceFor(null)} />}
      {rescheduleFor && (
        <RescheduleSheet
          order={rescheduleFor}
          onClose={() => setRescheduleFor(null)}
          onDone={(o) => { setOrders((list) => list.map((x) => (x.id === o.id ? { ...x, ...o } : x))); setRescheduleFor(null); Alert.alert('Delivery moved', `Your order is now set for ${o.deliverySlot}.`); }}
        />
      )}
      {rateFor && (
        <RateDeliverySheet
          order={rateFor}
          onClose={() => setRateFor(null)}
          onDone={(o) => { setOrders((list) => list.map((x) => (x.id === o.id ? { ...x, ...o } : x))); setRateFor(null); Alert.alert('Thank you', 'Your rating has been saved.'); }}
        />
      )}
      <ConfirmDialog
        visible={!!cancelling}
        title="Cancel this order?"
        message={cancelling ? `#${cancelling.orderNumber || cancelling.id} will be cancelled. Any online payment is refunded.` : ''}
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        destructive
        onCancel={() => setCancelling(null)}
        onConfirm={() => cancelling && cancel(cancelling)}
      />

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
  segmentPill: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, backgroundColor: ob.surface, alignItems: 'center', justifyContent: 'center' },
  segmentPillActive: { backgroundColor: ob.red },
  segmentText: { fontSize: 13, fontFamily: font.semibold, color: ob.text },
  segmentTextActive: { color: '#ffffff' },
  center: { alignItems: 'center', padding: 32, gap: 8 },
  emptyTitle: { fontSize: 16, fontFamily: font.semibold, color: ob.text },
  emptySub: { fontSize: 13, color: ob.muted, textAlign: 'center' },
  primary: { backgroundColor: ob.red, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, marginTop: 6 },
  primaryText: { color: '#ffffff', fontSize: 14, fontFamily: font.semibold },
});
