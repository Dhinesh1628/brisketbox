import React, { useState, useEffect } from 'react';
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
} from 'lucide-react-native';
import { theme } from '../theme';
import { api } from '../services/api';
import { getOrderDeliveryPin } from '@brisketbox/shared';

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

  const fetchOrder = async () => {
    if (!orderId) {
      // If no specific order ID passed, load latest order
      try {
        const myOrders = await api.getMyOrders();
        if (myOrders && myOrders.length > 0) {
          setOrder(myOrders[0]);
        }
      } catch (err) {
        console.log('Error fetching orders:', err);
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      const data = await api.getOrderById(orderId);
      setOrder(data);
    } catch (err) {
      console.log('Error fetching order by ID:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrder();

    // Refresh the order status every 10 seconds
    const pollInterval = setInterval(() => {
      fetchOrder();
    }, 10000);

    return () => {
      clearInterval(pollInterval);
    };
  }, [orderId]);

  const deliveryPin = order?.deliveryPin || getOrderDeliveryPin(order);

  const isDelivered = order?.status === 'Delivered' || order?.orderStatus === 'DELIVERED';
  const isOutForDelivery = isDelivered || order?.status === 'Out for Delivery' || order?.orderStatus === 'OUT_FOR_DELIVERY';
  const isPacked = isOutForDelivery || order?.status === 'Cold Box Packed' || order?.status === 'Packed' || order?.orderStatus === 'PACKED' || order?.prepStage === 'ready_for_dispatch';

  const trackingSteps = [
    { title: 'Order Confirmed', desc: 'Received and sent to a partner shop', done: true },
    { title: 'Packed', desc: 'Your order is packed in a cold box', done: isPacked },
    { title: 'Rider assigned', desc: order?.deliveryExecutive || 'Assigned to a delivery rider', done: isOutForDelivery },
    { title: 'Out for Delivery', desc: isDelivered ? 'Arrived at your gate' : 'Rider is on the way with your order', done: isOutForDelivery },
    { title: 'Doorstep Handover', desc: isDelivered ? '✓ Handover verified with 4-digit PIN' : 'Give the 4-digit PIN to the rider at handover', done: isDelivered },
  ];

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={styles.loadingText}>Loading your order...</Text>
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
        <Pressable style={styles.refreshBtn} onPress={onBackToHome}>
          <Text style={styles.loadingText}>Back to Fresh Cuts</Text>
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
            <View>
              <Text style={styles.orderNumber}>
                Order #{order?.id || order?.orderNumber}
              </Text>
              <Text style={styles.estimatedTime}>Arriving in 12–15 Mins</Text>
            </View>
            <Pressable style={styles.refreshBtn} onPress={fetchOrder}>
              <RefreshCw size={14} color={theme.colors.textSecondary} />
            </Pressable>
          </View>
        </View>

        {/* 4-DIGIT DELIVERY PIN CARD */}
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

        {/* DELIVERY PARTNER CARD */}
        <View style={styles.partnerCard}>
          <View style={styles.partnerInfo}>
            <View style={styles.riderAvatar}>
              <Truck size={18} color="#ffffff" />
            </View>
            <View>
              <Text style={styles.riderName}>{order?.assignedRider?.fullName || order?.riderFullName || (order?.deliveryExecutive ? order.deliveryExecutive.replace(/\s*\([^)]*\)/g, '').trim() : 'Assigning a rider…')}</Text>
              <Text style={styles.riderRole}>BrisketBox delivery partner</Text>
              <Text style={styles.riderVehicle}>{order?.assignedRider?.vehicle || order?.riderVehicle || ''}</Text>
            </View>
          </View>
          <Pressable
            style={styles.callBtn}
            onPress={() => Linking.openURL('tel:+919741288301')}
          >
            <Phone size={16} color="#ffffff" />
            <Text style={styles.callBtnText}>Call</Text>
          </Pressable>
        </View>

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
          <Pressable style={[styles.homeBtn, { backgroundColor: '#047857', marginBottom: 10 }]} onPress={() => onOpenPassport(order.passportToken)}>
            <Text style={styles.homeBtnText}>Open the freshness passport</Text>
          </Pressable>
        )}

        {/* RETURN HOME BUTTON */}
        <Pressable style={styles.homeBtn} onPress={onBackToHome}>
          <Text style={styles.homeBtnText}>Back to Fresh Cuts</Text>
        </Pressable>
      </ScrollView>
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
  pinMeta: {},
  pinTitle: {
    color: '#94a3b8',
    fontSize: 11,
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
    fontSize: 11,
    flex: 1,
    lineHeight: 15,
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
    fontSize: 11,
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
    fontSize: 9,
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
    fontSize: 11,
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
    fontSize: 11,
    color: '#0369a1',
    flex: 1,
    lineHeight: 15,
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
    fontSize: 11,
    color: theme.colors.textMuted,
  },
  riderVehicle: {
    fontSize: 10,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  callBtn: {
    backgroundColor: theme.colors.emerald,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
    fontSize: 11,
    color: theme.colors.textSecondary,
    lineHeight: 15,
  },
  homeBtn: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.lg,
    paddingVertical: 12,
    alignItems: 'center',
  },
  homeBtnText: {
    color: theme.colors.navy,
    fontSize: 13,
    fontWeight: theme.typography.weightBold,
  },
});
