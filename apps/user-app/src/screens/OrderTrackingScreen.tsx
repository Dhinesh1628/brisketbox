import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Linking,
} from 'react-native';
import {
  ShieldCheck,
  KeyRound,
  Phone,
  CheckCircle2,
  Clock,
  Truck,
  RefreshCw,
  FileText,
  CalendarClock,
  Star,
} from 'lucide-react-native';
import { theme } from '../theme';
import { api } from '../services/api';
import { getOrderDeliveryPin, orderStatusLabel } from '@brisketbox/shared';
import { SUPPORT_PHONE } from '../config/support';
import { RiderTrackingMap } from '../components/RiderTrackingMap';
import { RateDeliverySheet, canRate } from '../components/RateDeliverySheet';
import { RescheduleSheet } from '../components/RescheduleSheet';
import { InvoiceSheet } from '../components/InvoiceSheet';

interface OrderTrackingScreenProps {
  orderId?: string;
  onBackToHome: () => void;
  onOpenPassport?: (token: string) => void;
}

export const OrderTrackingScreen: React.FC<OrderTrackingScreenProps> = ({
  orderId,
  onBackToHome,
  onOpenPassport,
}) => {
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'rate' | 'reschedule' | 'invoice' | null>(null);

  const fetchOrder = useCallback(async () => {
    try {
      setError(null);
      // Without a specific order, show the latest one
      const data = orderId ? await api.getOrderById(orderId) : (await api.getMyOrders())?.[0];
      if (data) setOrder(data);
    } catch (err) {
      if (__DEV__) console.log('Error fetching order:', err);
      setError('Could not load your order. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  const statusCode = String(order?.orderStatus || order?.status || '').toUpperCase().replace(/\s+/g, '_');
  const isFinished = statusCode === 'DELIVERED' || statusCode === 'CANCELLED' || statusCode === 'COOLER_RETURNED';

  // First load when the order changes (the poll and the refresh button use fetchOrder)
  useEffect(() => {
    let live = true;
    (orderId ? api.getOrderById(orderId) : api.getMyOrders().then((list) => list?.[0]))
      .then((data) => {
        if (!live) return;
        setError(null);
        if (data) setOrder(data);
      })
      .catch((err) => {
        if (__DEV__) console.log('Error fetching order:', err);
        if (live) setError('Could not load your order. Please check your connection and try again.');
      })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [orderId]);

  // Refresh the status every 10 seconds until the order is delivered or cancelled
  useEffect(() => {
    if (isFinished) return;
    const pollInterval = setInterval(fetchOrder, 10000);
    return () => clearInterval(pollInterval);
  }, [fetchOrder, isFinished]);

  const deliveryPin = order?.deliveryPin || getOrderDeliveryPin(order);

  const isCancelled = statusCode === 'CANCELLED';
  const isDelivered = statusCode === 'DELIVERED' || statusCode === 'COOLER_RETURNED' || order?.status === 'Delivered';
  const isOutForDelivery = isDelivered || order?.status === 'Out for Delivery' || order?.orderStatus === 'OUT_FOR_DELIVERY';
  const isPacked = isOutForDelivery || order?.status === 'Cold Box Packed' || order?.status === 'Packed' || order?.orderStatus === 'PACKED' || order?.prepStage === 'ready_for_dispatch';

  const progressSteps = [
    { title: 'Order Confirmed', desc: 'Received and sent to a partner shop', done: true },
    { title: 'Packed', desc: 'Your order is packed in a cold box', done: isPacked },
    { title: 'Rider assigned', desc: order?.deliveryExecutive || 'Assigned to a delivery rider', done: isOutForDelivery },
    { title: 'Out for Delivery', desc: isDelivered ? 'Arrived at your gate' : 'Rider is on the way with your order', done: isOutForDelivery },
    { title: 'Doorstep Handover', desc: isDelivered ? '✓ Handover verified with 4-digit PIN' : 'Give the 4-digit PIN to the rider at handover', done: isDelivered },
  ];
  const trackingSteps = isCancelled
    ? [
        { title: 'Order Confirmed', desc: 'Received and sent to a partner shop', done: true },
        { title: 'Cancelled', desc: 'Any amount you paid is refunded to your wallet or original payment method.', done: true },
      ]
    : progressSteps;

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={styles.loadingText}>Loading your order...</Text>
      </View>
    );
  }

  if (error && !order) {
    return (
      <View style={styles.centerContainer}>
        <Truck size={32} color={theme.colors.textMuted} />
        <Text style={styles.loadingText}>{error}</Text>
        <Pressable
          style={[styles.homeBtn, { marginTop: 16, paddingHorizontal: 24 }]}
          onPress={() => {
            setLoading(true);
            fetchOrder();
          }}
          accessibilityRole="button"
        >
          <Text style={styles.homeBtnText}>Retry</Text>
        </Pressable>
        <Pressable
          style={[styles.homeBtn, { marginTop: 10, paddingHorizontal: 20 }]}
          onPress={onBackToHome}
          accessibilityRole="button"
        >
          <Text style={styles.homeBtnText}>Back to Fresh Cuts</Text>
        </Pressable>
      </View>
    );
  }

  if (!order) {
    return (
      <View style={styles.centerContainer}>
        <Truck size={32} color={theme.colors.textMuted} />
        <Text style={styles.loadingText}>
          No active order to track. Place an order, or log in if you already have one.
        </Text>
        <Pressable style={[styles.homeBtn, { marginTop: 16, paddingHorizontal: 20 }]} onPress={onBackToHome} accessibilityRole="button">
          <Text style={styles.homeBtnText}>Back to Fresh Cuts</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Header Summary */}
        <View style={styles.headerCard}>
          <View style={styles.headerTop}>
            <View style={styles.headerTextWrap}>
              <Text style={styles.orderNumber}>
                Order #{order?.orderNumber || order?.id}
              </Text>
              <Text style={styles.estimatedTime}>
                {isCancelled
                  ? 'This order was cancelled'
                  : isDelivered
                    ? 'Delivered'
                    : order?.deliveryType === 'express' && order?.promisedBy
                      ? `Express · arriving by ${new Date(order.promisedBy).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`
                      : order?.deliverySlot
                        ? `Delivery slot: ${order.deliverySlot}`
                        : orderStatusLabel(order?.orderStatus || order?.status)}
              </Text>
            </View>
            <Pressable style={styles.refreshBtn} onPress={() => fetchOrder()} accessibilityRole="button" accessibilityLabel="Refresh order status">
              <RefreshCw size={14} color={theme.colors.textSecondary} />
            </Pressable>
          </View>
        </View>

        {/* 4-DIGIT DELIVERY PIN CARD (not needed once delivered or cancelled) */}
        {!isCancelled && !isDelivered && !!deliveryPin && (
        <View style={styles.pinCard}>
          <View style={styles.pinTopRow}>
            <View style={styles.pinKeyCircle}>
              <KeyRound size={20} color="#ffffff" />
            </View>
            <View style={styles.pinMeta}>
              <Text style={styles.pinTitle}>COLD BOX HANDOVER PIN</Text>
              <Text style={styles.pinSubtitle}>Unique to this order & customer</Text>
            </View>
          </View>

          <View style={styles.pinDisplayBox}>
            {deliveryPin.split('').map((char: string, i: number) => (
              <View key={i} style={styles.pinDigitBox}>
                <Text style={styles.pinDigit}>{char}</Text>
              </View>
            ))}
          </View>

          <View style={styles.pinNotice}>
            <ShieldCheck size={14} color="#15803d" />
            <Text style={styles.pinNoticeText}>
              Share this PIN with your delivery partner only after you receive your order.
            </Text>
          </View>
        </View>
        )}

        {/* THINGS TO DO WITH THIS ORDER: invoice, move the delivery, rate it */}
        {!!order && !isCancelled && (
          <View style={styles.orderActions}>
            <Pressable style={styles.orderAction} onPress={() => setSheet('invoice')} accessibilityRole="button">
              <FileText size={16} color="#0f172a" />
              <Text style={styles.orderActionText}>Invoice</Text>
            </Pressable>
            {!isFinished && !!order?.customerPolicy?.canReschedule && (
              <Pressable style={styles.orderAction} onPress={() => setSheet('reschedule')} accessibilityRole="button">
                <CalendarClock size={16} color="#0f172a" />
                <Text style={styles.orderActionText}>Reschedule</Text>
              </Pressable>
            )}
            {canRate(order) && (
              <Pressable style={styles.orderAction} onPress={() => setSheet('rate')} accessibilityRole="button">
                <Star size={16} color="#F5A524" fill="#F5A524" />
                <Text style={styles.orderActionText}>Rate delivery</Text>
              </Pressable>
            )}
          </View>
        )}
        {sheet === 'invoice' && <InvoiceSheet order={order} onClose={() => setSheet(null)} />}
        {sheet === 'reschedule' && <RescheduleSheet order={order} onClose={() => setSheet(null)} onDone={(o) => { setOrder((prev: any) => ({ ...prev, ...o })); setSheet(null); }} />}
        {sheet === 'rate' && <RateDeliverySheet order={order} onClose={() => setSheet(null)} onDone={(o) => { setOrder((prev: any) => ({ ...prev, ...o })); setSheet(null); }} />}

        {/* DELIVERY PARTNER CARD */}
        {(() => {
          const riderPhone = order?.assignedRider?.maskedPhone;
          const callLabel = riderPhone ? 'Call Rider' : 'Call Support';
          return (
            <View style={styles.partnerCard}>
              <View style={styles.partnerInfo}>
                <View style={styles.riderAvatar}>
                  <Truck size={18} color="#ffffff" />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.riderName} numberOfLines={1}>{order?.assignedRider?.fullName || order?.riderFullName || (order?.deliveryExecutive ? order.deliveryExecutive.replace(/\s*\([^)]*\)/g, '').trim() : 'Assigning a rider…')}</Text>
                  <Text style={styles.riderRole}>BrisketBox delivery partner</Text>
                  <Text style={styles.riderVehicle}>{order?.assignedRider?.vehicle || order?.riderVehicle || ''}</Text>
                </View>
              </View>
              <Pressable
                style={styles.callBtn}
                onPress={() => Linking.openURL(`tel:${riderPhone || SUPPORT_PHONE}`).catch(() => {})}
                accessibilityRole="button"
                accessibilityLabel={riderPhone ? 'Call delivery partner' : 'Call customer support'}
              >
                <Phone size={16} color="#ffffff" />
                <Text style={styles.callBtnText}>{callLabel}</Text>
              </Pressable>
            </View>
          );
        })()}

        {/* LIVE RIDER TRACKING MAP */}
        {(isOutForDelivery || isPacked) && !!order?.deliveryAddress && (
          <RiderTrackingMap
            riderLocation={order?.assignedRider?.location ? {
              latitude: order.assignedRider.location.latitude,
              longitude: order.assignedRider.location.longitude,
            } : undefined}
            deliveryLocation={order?.deliveryLocation || { latitude: 12.9716, longitude: 77.5946 }} // Default to Bengaluru
            storeLocation={order?.storeLocation}
            orderStatus={order?.orderStatus || order?.status}
          />
        )}

        {/* 5-STAGE ORDER TIMELINE */}
        <View style={styles.timelineCard}>
          <Text style={styles.timelineTitle}>Delivery Progress</Text>
          {trackingSteps.map((step, idx) => (
            <View key={idx} style={styles.timelineStep}>
              <View style={styles.stepIndicator}>
                <View
                  style={[
                    styles.stepDot,
                    step.done ? styles.stepDotDone : styles.stepDotPending,
                  ]}
                >
                  {step.done ? (
                    <CheckCircle2 size={14} color="#ffffff" />
                  ) : (
                    <Clock size={12} color={theme.colors.textMuted} />
                  )}
                </View>
                {idx !== trackingSteps.length - 1 && (
                  <View
                    style={[
                      styles.stepLine,
                      step.done && styles.stepLineDone,
                    ]}
                  />
                )}
              </View>
              <View style={styles.stepContent}>
                <Text
                  style={[
                    styles.stepTitle,
                    step.done ? styles.stepTitleDone : styles.stepTitlePending,
                  ]}
                >
                  {step.title}
                </Text>
                <Text style={styles.stepDesc}>{step.desc}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* Freshness passport: where and when it was cut, its weight and cold chain */}
        {!!order?.passportToken && !!onOpenPassport && (
          <Pressable style={[styles.homeBtn, { backgroundColor: '#047857', marginBottom: 10 }]} onPress={() => onOpenPassport(order.passportToken)} accessibilityRole="button">
            <Text style={styles.homeBtnText}>Open the freshness passport</Text>
          </Pressable>
        )}

        {/* RETURN HOME BUTTON */}
        <Pressable style={styles.homeBtn} onPress={onBackToHome} accessibilityRole="button">
          <Text style={styles.homeBtnText}>Back to Fresh Cuts</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  orderActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  orderAction: { minHeight: 44, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#ffffff', flexDirection: 'row', alignItems: 'center', gap: 6 },
  orderActionText: { fontSize: 13, fontWeight: '600', color: '#0f172a' },
  container: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  scrollContent: {
    padding: theme.spacing.lg,
    paddingBottom: 40,
    gap: theme.spacing.md,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.xl,
    backgroundColor: theme.colors.bg,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
  headerCard: {
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.md,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadow.card,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
    marginRight: 8,
  },
  orderNumber: {
    fontSize: 14,
    color: theme.colors.textSecondary,
    fontWeight: theme.typography.weightSemi,
  },
  estimatedTime: {
    fontSize: 18,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
    marginTop: 2,
  },
  refreshBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    backgroundColor: theme.colors.surfaceSubtle,
    borderRadius: theme.radius.md,
  },
  pinCard: {
    backgroundColor: '#1e293b',
    borderRadius: theme.radius.xl,
    padding: theme.spacing.lg,
    ...theme.shadow.card,
  },
  pinTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  pinKeyCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinMeta: { flex: 1, minWidth: 0 },
  pinTitle: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: theme.typography.weightBold,
    letterSpacing: 1,
  },
  pinSubtitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: theme.typography.weightSemi,
  },
  pinDisplayBox: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 16,
  },
  pinDigitBox: {
    width: 54,
    height: 60,
    borderRadius: theme.radius.lg,
    backgroundColor: '#0f172a',
    borderWidth: 1.5,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinDigit: {
    fontSize: 28,
    fontWeight: theme.typography.weightBold,
    color: '#38bdf8',
    letterSpacing: 2,
  },
  pinNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#064e3b',
    padding: 10,
    borderRadius: theme.radius.md,
  },
  pinNoticeText: {
    color: '#a7f3d0',
    fontSize: 12,
    flex: 1,
    lineHeight: 16,
  },
  vaultCard: {
    backgroundColor: '#f0f9ff',
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: '#bae6fd',
    padding: theme.spacing.lg,
    ...theme.shadow.card,
  },
  vaultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  snowCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vaultHeaderContent: {
    flex: 1,
  },
  vaultTitle: {
    fontSize: 13,
    fontWeight: theme.typography.weightBold,
    color: '#0369a1',
  },
  vaultSub: {
    fontSize: 12,
    color: '#0284c7',
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: theme.radius.full,
    gap: 4,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16a34a',
  },
  liveText: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: theme.typography.weightBold,
    color: '#15803d',
  },
  tempGauge: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  tempLarge: {
    fontSize: 36,
    fontWeight: theme.typography.weightBold,
    color: '#0284c7',
  },
  tempStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#dcfce7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.full,
    marginTop: 4,
  },
  tempStatusText: {
    color: '#15803d',
    fontSize: 12,
    fontWeight: theme.typography.weightBold,
  },
  boxDepositInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#e0f2fe',
  },
  boxDepositInfoText: {
    fontSize: 12,
    color: '#0369a1',
    flex: 1,
    lineHeight: 16,
  },
  partnerCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...theme.shadow.card,
  },
  partnerInfo: {
    flex: 1,
    minWidth: 0,
    marginRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  riderAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  riderName: {
    fontSize: 14,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
  },
  riderRole: {
    fontSize: 12,
    color: theme.colors.textMuted,
  },
  riderVehicle: {
    fontSize: 12,
    lineHeight: 16,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  callBtn: {
    backgroundColor: theme.colors.emerald,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: theme.radius.md,
  },
  callBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: theme.typography.weightBold,
  },
  timelineCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadow.card,
  },
  timelineTitle: {
    fontSize: 14,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
    marginBottom: 16,
  },
  timelineStep: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  stepIndicator: {
    alignItems: 'center',
    width: 28,
  },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotDone: {
    backgroundColor: theme.colors.primary,
  },
  stepDotPending: {
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  stepLine: {
    width: 2,
    height: 36,
    backgroundColor: theme.colors.border,
    marginVertical: 2,
  },
  stepLineDone: {
    backgroundColor: theme.colors.primary,
  },
  stepContent: {
    flex: 1,
    marginLeft: 10,
    paddingBottom: 20,
  },
  stepTitle: {
    fontSize: 13,
    marginBottom: 2,
  },
  stepTitleDone: {
    color: theme.colors.navy,
    fontWeight: theme.typography.weightBold,
  },
  stepTitlePending: {
    color: theme.colors.textMuted,
    fontWeight: theme.typography.weightMedium,
  },
  stepDesc: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    lineHeight: 16,
  },
  homeBtn: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.lg,
    minHeight: 44,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeBtnText: {
    color: theme.colors.navy,
    fontSize: 13,
    fontWeight: theme.typography.weightBold,
  },
});
