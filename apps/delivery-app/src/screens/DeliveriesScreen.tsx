import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Linking,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import {
  MapPin,
  Phone,
  Navigation,
  KeyRound,
  Snowflake,
  Box,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react-native';
import { theme } from '../theme';
import { useRider } from '../context/RiderContext';
import { PinVerificationModal } from '../components/PinVerificationModal';
import { amountDue, isActiveOrder, isCashOrder, orderStage } from '../order';

export const DeliveriesScreen: React.FC = () => {
  const { orders, loading, error, fetchOrders, markArrived, isOnline } = useRider();
  const activeOrders = orders.filter(isActiveOrder);
  const [selectedOrderForPin, setSelectedOrderForPin] = useState<any | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [arrivingOrderId, setArrivingOrderId] = useState<string | null>(null);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchOrders();
    setRefreshing(false);
  };

  const openExternalUrl = async (url: string, fallbackMessage: string) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        Alert.alert('Unavailable', fallbackMessage);
        return;
      }
      await Linking.openURL(url);
    } catch {
      Alert.alert('Unavailable', fallbackMessage);
    }
  };

  const handleCall = (phone: string) => {
    void openExternalUrl(`tel:${phone}`, 'Could not open the phone dialer on this device.');
  };

  const handleNavigate = (address: string) => {
    const encoded = encodeURIComponent(address);
    void openExternalUrl(
      `https://www.google.com/maps/search/?api=1&query=${encoded}`,
      'Could not open Maps on this device.'
    );
  };

  const handleArrived = async (orderId: string) => {
    if (arrivingOrderId) return;
    setArrivingOrderId(orderId);
    try {
      await markArrived(orderId);
    } catch (err: any) {
      Alert.alert('Not updated', err.message || 'Please try again.');
    } finally {
      setArrivingOrderId(null);
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#ffffff" />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Active Deliveries ({activeOrders.length})</Text>
        </View>

        {!isOnline && !loading && (
          <Text style={styles.notice}>You are off duty. Go on duty at the top to receive new orders.</Text>
        )}
        {!!error && (
          <View style={styles.errorBanner}>
            <AlertTriangle size={16} color="#fca5a5" />
            <Text style={styles.errorText}>{error}</Text>
            <Pressable style={styles.retryBtn} onPress={fetchOrders} accessibilityLabel="Retry loading deliveries">
              <RefreshCw size={14} color="#ffffff" />
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        )}

        {loading && !refreshing ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={theme.colors.primary} />
            <Text style={styles.loadingText}>Loading deliveries...</Text>
          </View>
        ) : activeOrders.length === 0 ? (
          <View style={styles.centerContainer}>
            <Text style={styles.loadingText}>No deliveries to show. Pull down to refresh.</Text>
          </View>
        ) : (
          activeOrders.map((order: any) => {
            const stage = orderStage(order);
            const customerName = order.customerName || 'Customer';
            const customerPhone = order.customerPhone || order.addressDetails?.phone || '';
            const address = order.deliveryAddress || '';
            const coolerId = order.coolerId;
            const temp = order.currentTemp;

            return (
              <View key={order.id} style={styles.orderCard}>
                {/* Top Row: Order ID & Temp */}
                <View style={styles.cardHeaderRow}>
                  <View style={styles.orderIdBadge}>
                    <Text style={styles.orderIdText}>#{order.orderNumber || order.id}</Text>
                  </View>

                  {typeof temp === 'number' && (
                    <View style={styles.tempBadge}>
                      <Snowflake size={12} color={theme.colors.sky} />
                      <Text style={styles.tempText}>{temp.toFixed(1)}°C Probe</Text>
                    </View>
                  )}

                  {!!coolerId && (
                    <View style={styles.coolerBadge}>
                      <Box size={12} color="#ffffff" />
                      <Text style={styles.coolerText}>{coolerId}</Text>
                    </View>
                  )}
                </View>

                {/* Customer Details */}
                <View style={styles.customerRow}>
                  <View style={styles.customerInfo}>
                    <Text style={styles.customerName}>{customerName}</Text>
                    <Text style={styles.customerPhoneText}>{customerPhone || 'No phone number'}</Text>
                  </View>

                  {!!customerPhone && (
                    <Pressable
                      style={styles.callButton}
                      onPress={() => handleCall(customerPhone)}
                      accessibilityLabel={`Call ${customerName}`}
                    >
                      <Phone size={14} color="#ffffff" />
                      <Text style={styles.callButtonText}>Call</Text>
                    </Pressable>
                  )}
                </View>

                {/* Delivery Address */}
                <View style={styles.addressRow}>
                  <MapPin size={16} color={theme.colors.primary} style={styles.pinIcon} />
                  <Text style={styles.addressText} numberOfLines={2}>
                    {address || 'No address on this order'}
                  </Text>
                  {!!address && (
                    <Pressable
                      style={styles.navButton}
                      onPress={() => handleNavigate(address)}
                      accessibilityLabel={`Navigate to ${address}`}
                    >
                      <Navigation size={14} color="#ffffff" />
                    </Pressable>
                  )}
                </View>

                {/* Payment */}
                <View style={styles.metaRow}>
                  <Text style={styles.metaText}>
                    {isCashOrder(order) ? 'Collect cash: ' : 'Paid online: '}
                    <Text style={styles.metaBold}>₹{amountDue(order)}</Text>
                  </Text>
                </View>

                {/* Next step */}
                {stage === 'OUT_FOR_DELIVERY' && (
                  <Pressable
                    style={[styles.secondaryBtn, arrivingOrderId === order.id && styles.btnDisabled]}
                    onPress={() => handleArrived(order.id)}
                    disabled={arrivingOrderId !== null}
                  >
                    {arrivingOrderId === order.id ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <CheckCircle2 size={16} color="#ffffff" />
                    )}
                    <Text style={styles.verifyActionBtnText}>
                      {arrivingOrderId === order.id ? 'Updating...' : 'I have arrived'}
                    </Text>
                  </Pressable>
                )}
                {stage === 'OUT_FOR_DELIVERY' || stage === 'ARRIVED' ? (
                  <Pressable style={styles.verifyActionBtn} onPress={() => setSelectedOrderForPin(order)}>
                    <KeyRound size={16} color="#ffffff" />
                    <Text style={styles.verifyActionBtnText}>Verify 4-Digit Handover PIN</Text>
                  </Pressable>
                ) : (
                  <Text style={styles.notice}>
                    {order.pickupCode
                      ? `Give pickup code ${order.pickupCode} to the shop when you collect this order.`
                      : 'Waiting for the shop to hand over this order.'}
                  </Text>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* PIN VERIFICATION MODAL */}
      {selectedOrderForPin && (
        <PinVerificationModal
          order={selectedOrderForPin}
          onClose={() => setSelectedOrderForPin(null)}
          onSuccess={() => setSelectedOrderForPin(null)}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  scrollContent: {
    padding: theme.spacing.lg,
    paddingBottom: 40,
    gap: theme.spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: theme.typography.weightBold,
    color: '#ffffff',
  },
  orderCard: {
    backgroundColor: theme.colors.fleetCard,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.fleetBorder,
    padding: theme.spacing.md,
    ...theme.shadow.card,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  orderIdBadge: {
    backgroundColor: theme.colors.fleetDark,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.radius.sm,
  },
  orderIdText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: theme.typography.weightBold,
  },
  tempBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#0c4a6e',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.radius.sm,
  },
  tempText: {
    color: '#7dd3fc',
    fontSize: 11,
    fontWeight: theme.typography.weightSemi,
  },
  coolerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#334155',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.radius.sm,
    marginLeft: 'auto',
  },
  coolerText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: theme.typography.weightSemi,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  customerInfo: {},
  customerName: {
    fontSize: 15,
    fontWeight: theme.typography.weightBold,
    color: '#ffffff',
  },
  customerPhoneText: {
    fontSize: 12,
    color: theme.colors.textMuted,
    marginTop: 1,
  },
  callButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.emerald,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.md,
  },
  callButtonText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: theme.typography.weightBold,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: theme.colors.fleetDark,
    padding: 10,
    borderRadius: theme.radius.md,
    marginBottom: 10,
    gap: 6,
  },
  pinIcon: {
    marginTop: 2,
  },
  addressText: {
    flex: 1,
    color: theme.colors.textSecondary,
    fontSize: 12,
    lineHeight: 16,
  },
  navButton: {
    backgroundColor: theme.colors.primary,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  metaText: {
    fontSize: 12,
    color: theme.colors.textMuted,
  },
  metaBold: {
    color: '#ffffff',
    fontWeight: theme.typography.weightBold,
  },
  secondaryBtn: {
    backgroundColor: theme.colors.surfaceSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: theme.radius.md,
    marginBottom: 8,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  verifyActionBtn: {
    backgroundColor: theme.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: theme.radius.md,
  },
  verifyActionBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: theme.typography.weightBold,
  },
  notice: {
    color: theme.colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.colors.dangerBg,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
  },
  errorText: {
    color: '#fca5a5',
    fontSize: 13,
    flex: 1,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
  },
  retryText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: theme.typography.weightBold,
  },
  centerContainer: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: theme.colors.textMuted,
    fontSize: 12,
    marginTop: 10,
  },
});
