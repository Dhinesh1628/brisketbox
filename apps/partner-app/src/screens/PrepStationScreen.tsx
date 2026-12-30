import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  TextInput,
  RefreshControl,
  Alert,
} from 'react-native';
import {
  Scissors,
  PackageCheck,
  Box,
  Truck,
  CheckCircle2,
  Snowflake,
  AlertTriangle,
  RefreshCw,
  KeyRound,
} from 'lucide-react-native';
import { theme } from '../theme';
import { usePartner } from '../context/PartnerContext';

export const PrepStationScreen: React.FC = () => {
  const { orders, advanceOrderStage, loading, error, fetchOrders } = usePartner();
  const [coolerInputMap, setCoolerInputMap] = useState<Record<string, string>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchOrders();
    setRefreshing(false);
  };

  const getCoolerInput = (orderId: string) => {
    return coolerInputMap[orderId] ?? `CLR-EPP-${String(orderId).slice(-3) || '104'}`;
  };

  const setCoolerInput = (orderId: string, val: string) => {
    setCoolerInputMap((prev) => ({ ...prev, [orderId]: val }));
  };

  const handleAdvanceStage = (
    orderId: string,
    nextStage: string,
    coolerId: string,
    confirmTitle: string,
    confirmMessage: string
  ) => {
    if (updatingOrderId) return;
    if (!coolerId.trim()) {
      Alert.alert('Missing EPP Box', 'Please assign a valid EPP cooler box ID first.');
      return;
    }

    Alert.alert(confirmTitle, confirmMessage, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Confirm',
        onPress: async () => {
          setUpdatingOrderId(orderId);
          try {
            await advanceOrderStage(orderId, nextStage, coolerId.trim());
          } catch (err: any) {
            Alert.alert('Stage Update Failed', err?.message || 'Could not update order stage.');
          } finally {
            setUpdatingOrderId(null);
          }
        },
      },
    ]);
  };

  const activePrepOrders = orders;

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Cold Prep & Packaging KDS Board</Text>
          <Text style={styles.sectionSub}>{activePrepOrders.length} Orders in Queue</Text>
        </View>

        {!!error && (
          <View style={styles.errorBanner}>
            <AlertTriangle size={16} color="#b91c1c" />
            <Text style={styles.errorText}>{error}</Text>
            <Pressable style={styles.retryBtn} onPress={fetchOrders}>
              <RefreshCw size={13} color="#ffffff" />
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        )}

        {loading && !refreshing && activePrepOrders.length === 0 ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={theme.colors.primary} />
            <Text style={styles.emptyText}>Loading prep queue...</Text>
          </View>
        ) : activePrepOrders.length === 0 ? (
          <View style={styles.centerState}>
            <Text style={styles.emptyTitle}>No orders in prep queue</Text>
            <Text style={styles.emptyText}>Pull down to refresh when new orders arrive.</Text>
          </View>
        ) : (
          activePrepOrders.map((order, idx) => {
            const orderId = order.id || order.orderNumber;
            const stage = order.prepStage || 'received';
            const coolerId = order.coolerId || getCoolerInput(orderId);
            const isUpdating = updatingOrderId === orderId;

            return (
              <View key={orderId || idx} style={styles.orderCard}>
                {/* Order Header */}
                <View style={styles.cardHeader}>
                  <View>
                    <Text style={styles.orderNumber}>#{orderId}</Text>
                    <Text style={styles.customerName}>{order.customerName || 'Customer'}</Text>
                  </View>

                  {/* Stage Badge */}
                  <View
                    style={[
                      styles.stageBadge,
                      stage === 'received' && styles.stageBadgeAmber,
                      stage === 'butchering' && styles.stageBadgeTeal,
                      stage === 'vacuum_packed' && styles.stageBadgeBlue,
                      (stage === 'ready_for_dispatch' || stage === 'OUT_FOR_DELIVERY') && styles.stageBadgeEmerald,
                    ]}
                  >
                    <Text style={styles.stageBadgeText}>
                      {stage === 'received' && '1. Order Received'}
                      {stage === 'butchering' && '2. Butchering Cut'}
                      {stage === 'vacuum_packed' && '3. Vacuum Sealed'}
                      {stage === 'ready_for_dispatch' && '4. Ready for Fleet'}
                      {stage === 'OUT_FOR_DELIVERY' && '5. Handed to Rider'}
                    </Text>
                  </View>
                </View>

                {/* Items List with Cut Styles */}
                <View style={styles.itemsList}>
                  {order.items?.map((item: any, iIdx: number) => (
                    <View key={iIdx} style={styles.itemRow}>
                      <View style={styles.itemBullet} />
                      <View style={styles.itemTextCol}>
                        <Text style={styles.itemName}>
                          {item.quantity}x {item.name} ({item.unit})
                        </Text>
                        <Text style={styles.cutStyleText}>
                          Cut Style: <Text style={styles.cutStyleBold}>{item.cutStyle || 'Standard Curry Cut'}</Text>
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>

                {/* Cooler Box Assignment Input */}
                <View style={styles.coolerAssignRow}>
                  <Box size={16} color={theme.colors.sky} />
                  <Text style={styles.coolerAssignLabel}>Assigned Wholesale EPP Box:</Text>
                  <TextInput
                    style={styles.coolerInput}
                    value={coolerId}
                    onChangeText={(val) => setCoolerInput(orderId, val)}
                    placeholder="CLR-EPP-104"
                    editable={!isUpdating}
                  />
                </View>

                {/* Action Buttons based on Stage */}
                <View style={styles.actionRow}>
                  {stage === 'received' && (
                    <Pressable
                      style={[styles.actionBtn, styles.actionBtnAmber, isUpdating && styles.actionBtnDisabled]}
                      disabled={updatingOrderId !== null}
                      onPress={() =>
                        handleAdvanceStage(
                          orderId,
                          'butchering',
                          coolerId,
                          'Start Butchering',
                          `Begin butchering cut for order #${orderId}?`
                        )
                      }
                    >
                      {isUpdating ? <ActivityIndicator size="small" color="#ffffff" /> : <Scissors size={16} color="#ffffff" />}
                      <Text style={styles.actionBtnText}>{isUpdating ? 'Updating...' : 'Start Butchering Cut'}</Text>
                    </Pressable>
                  )}

                  {stage === 'butchering' && (
                    <Pressable
                      style={[styles.actionBtn, styles.actionBtnTeal, isUpdating && styles.actionBtnDisabled]}
                      disabled={updatingOrderId !== null}
                      onPress={() =>
                        handleAdvanceStage(
                          orderId,
                          'vacuum_packed',
                          coolerId,
                          'Confirm Vacuum Seal',
                          `Mark order #${orderId} as vacuum sealed & weighed?`
                        )
                      }
                    >
                      {isUpdating ? <ActivityIndicator size="small" color="#ffffff" /> : <PackageCheck size={16} color="#ffffff" />}
                      <Text style={styles.actionBtnText}>{isUpdating ? 'Updating...' : 'Vacuum Seal & Weigh'}</Text>
                    </Pressable>
                  )}

                  {stage === 'vacuum_packed' && (
                    <Pressable
                      style={[styles.actionBtn, styles.actionBtnSky, isUpdating && styles.actionBtnDisabled]}
                      disabled={updatingOrderId !== null}
                      onPress={() =>
                        handleAdvanceStage(
                          orderId,
                          'ready_for_dispatch',
                          coolerId,
                          'Pack in EPP Box',
                          `Seal order #${orderId} in ${coolerId} with -18°C gel bricks?`
                        )
                      }
                    >
                      {isUpdating ? <ActivityIndicator size="small" color="#ffffff" /> : <Snowflake size={16} color="#ffffff" />}
                      <Text style={styles.actionBtnText}>{isUpdating ? 'Updating...' : 'Pack in EPP Box (-18°C Gels)'}</Text>
                    </Pressable>
                  )}

                  {stage === 'ready_for_dispatch' && (
                    <View style={styles.handoverBlock}>
                      <View style={styles.readyPill}>
                        <CheckCircle2 size={16} color="#15803d" />
                        <Text style={styles.readyPillText}>Packed & Sealed (Ready for Rider Handover)</Text>
                      </View>
                      <View style={styles.pickupCodeBox}>
                        <KeyRound size={15} color={theme.colors.navy} />
                        <Text style={styles.pickupCodeLabel}>Rider Pickup Code:</Text>
                        <Text style={styles.pickupCodeValue}>{order.pickupCode || 'Pending'}</Text>
                      </View>
                      <Pressable
                        style={[styles.actionBtn, styles.actionBtnEmerald, isUpdating && styles.actionBtnDisabled]}
                        disabled={updatingOrderId !== null}
                        onPress={() =>
                          handleAdvanceStage(
                            orderId,
                            'OUT_FOR_DELIVERY',
                            coolerId,
                            'Confirm Rider Handover',
                            order.pickupCode
                              ? `Verify rider gave pickup code ${order.pickupCode} and hand over order #${orderId}?`
                              : `Hand over order #${orderId} in ${coolerId} to the rider?`
                          )
                        }
                      >
                        {isUpdating ? <ActivityIndicator size="small" color="#ffffff" /> : <Truck size={16} color="#ffffff" />}
                        <Text style={styles.actionBtnText}>{isUpdating ? 'Handing over...' : 'Hand Over to Rider'}</Text>
                      </Pressable>
                    </View>
                  )}

                  {stage === 'OUT_FOR_DELIVERY' && (
                    <View style={styles.readyPill}>
                      <Truck size={16} color="#15803d" />
                      <Text style={styles.readyPillText}>Out for Delivery with Rider</Text>
                    </View>
                  )}
                </View>
              </View>
            );
          })
        )}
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
  sectionHeader: {
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
  },
  sectionSub: {
    fontSize: 12,
    color: theme.colors.textMuted,
  },
  orderCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadow.card,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    marginBottom: 10,
  },
  orderNumber: {
    fontSize: 14,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
  },
  customerName: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    marginTop: 1,
  },
  stageBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.radius.sm,
  },
  stageBadgeAmber: {
    backgroundColor: '#fef3c7',
  },
  stageBadgeTeal: {
    backgroundColor: '#ccfbf1',
  },
  stageBadgeBlue: {
    backgroundColor: '#e0f2fe',
  },
  stageBadgeEmerald: {
    backgroundColor: '#dcfce7',
  },
  stageBadgeText: {
    fontSize: 11,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
  },
  itemsList: {
    gap: 8,
    marginBottom: 12,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  itemBullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.colors.primary,
    marginTop: 6,
  },
  itemTextCol: {
    flex: 1,
  },
  itemName: {
    fontSize: 13,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
  },
  cutStyleText: {
    fontSize: 11,
    color: theme.colors.textMuted,
    marginTop: 1,
  },
  cutStyleBold: {
    color: theme.colors.teal,
    fontWeight: theme.typography.weightSemi,
  },
  coolerAssignRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.surfaceSubtle,
    padding: 8,
    borderRadius: theme.radius.md,
    marginBottom: 12,
  },
  coolerAssignLabel: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    fontWeight: theme.typography.weightMedium,
  },
  coolerInput: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontSize: 12,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
  },
  actionRow: {},
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: theme.radius.md,
  },
  actionBtnAmber: {
    backgroundColor: '#d97706',
  },
  actionBtnTeal: {
    backgroundColor: theme.colors.teal,
  },
  actionBtnSky: {
    backgroundColor: theme.colors.sky,
  },
  actionBtnEmerald: {
    backgroundColor: theme.colors.emerald,
  },
  actionBtnDisabled: {
    opacity: 0.65,
  },
  actionBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: theme.typography.weightBold,
  },
  handoverBlock: {
    gap: 8,
  },
  pickupCodeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.surfaceSubtle,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.borderStrong,
  },
  pickupCodeLabel: {
    fontSize: 12,
    color: theme.colors.textSecondary,
  },
  pickupCodeValue: {
    fontSize: 14,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
    marginLeft: 'auto',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fee2e2',
    borderColor: '#fca5a5',
    borderWidth: 1,
    borderRadius: theme.radius.md,
    padding: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: '#b91c1c',
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#b91c1c',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
  },
  retryBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: theme.typography.weightBold,
  },
  centerState: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
  },
  emptyText: {
    fontSize: 12,
    color: theme.colors.textMuted,
    textAlign: 'center',
  },
  readyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#dcfce7',
    paddingVertical: 8,
    borderRadius: theme.radius.md,
  },
  readyPillText: {
    color: '#15803d',
    fontSize: 12,
    fontWeight: theme.typography.weightBold,
  },
});
