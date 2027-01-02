import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Truck, Power, Star, LogOut } from 'lucide-react-native';
import { theme } from '../theme';
import { useRider } from '../context/RiderContext';

export const RiderHeader: React.FC = () => {
  const { isOnline, toggleDuty, profile, logout } = useRider();

  return (
    <View style={styles.header}>
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <View style={styles.logoBadge}>
            <Truck size={18} color="#ffffff" />
          </View>
          <View>
            <Text style={styles.brandTitle}>
              Brisket<Text style={styles.brandAccent}>Box</Text> Fleet
            </Text>
            <Text style={styles.hubLocation}>{profile?.name || ''}</Text>
          </View>
        </View>

        <Pressable
          style={[styles.dutyToggle, isOnline ? styles.dutyOnline : styles.dutyOffline]}
          onPress={toggleDuty}
        >
          <Power size={14} color="#ffffff" />
          <Text style={styles.dutyText}>{isOnline ? 'ON DUTY' : 'OFF DUTY'}</Text>
        </Pressable>

        <Pressable onPress={logout} hitSlop={12} accessibilityLabel="Sign out">
          <LogOut size={18} color={theme.colors.textMuted} />
        </Pressable>
      </View>

      {/* Metrics Bar */}
      <View style={styles.metricsBar}>
        <View style={styles.metricItem}>
          <Text style={styles.metricValue}>{profile?.deliveriesToday ?? '—'}</Text>
          <Text style={styles.metricLabel}>Drops today</Text>
        </View>
        <View style={styles.metricDivider} />
        <View style={styles.metricItem}>
          <Text style={styles.metricValue}>{profile ? `₹${profile.earningsToday ?? 0}` : '—'}</Text>
          <Text style={styles.metricLabel}>Earned today</Text>
        </View>
        <View style={styles.metricDivider} />
        <View style={styles.metricItem}>
          <View style={styles.ratingRow}>
            <Star size={12} color="#f59e0b" fill="#f59e0b" />
            <Text style={styles.metricValue}>{profile?.rating ?? 'New'}</Text>
          </View>
          <Text style={styles.metricLabel}>Rating</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    backgroundColor: theme.colors.fleetCard,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.fleetBorder,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.md,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: theme.typography.weightBold,
    color: '#ffffff',
  },
  brandAccent: {
    color: theme.colors.primary,
  },
  hubLocation: {
    fontSize: 11,
    color: theme.colors.textMuted,
  },
  dutyToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
  },
  dutyOnline: {
    backgroundColor: theme.colors.emerald,
  },
  dutyOffline: {
    backgroundColor: theme.colors.surfaceSubtle,
  },
  dutyText: {
    fontSize: 11,
    fontWeight: theme.typography.weightBold,
    color: '#ffffff',
    letterSpacing: 0.5,
  },
  metricsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.fleetDark,
    borderRadius: theme.radius.md,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  metricItem: {
    alignItems: 'center',
    flex: 1,
  },
  metricValue: {
    fontSize: 15,
    fontWeight: theme.typography.weightBold,
    color: '#ffffff',
  },
  metricLabel: {
    fontSize: 10,
    color: theme.colors.textMuted,
    marginTop: 1,
  },
  metricDivider: {
    width: 1,
    height: 24,
    backgroundColor: theme.colors.fleetBorder,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
});
