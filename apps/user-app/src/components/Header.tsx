import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { MapPin, User as UserIcon, Menu } from 'lucide-react-native';
import { theme } from '../theme';
import Logo from './Logo';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { SERVICE_CITIES } from '../config/support';

interface HeaderProps {
  onOpenLogin?: () => void;
  onOpenWallet?: () => void;
  onOpenAccount?: () => void;
  onOpenMenu?: () => void;
  onOpenLocation?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenLogin, onOpenAccount, onOpenMenu, onOpenLocation }) => {
  const { user } = useAuth();
  const [nextSlot, setNextSlot] = useState<string | null>(null);
  useEffect(() => {
    api.getDeliverySlots().then((d) => setNextSlot(d?.nextAvailableSlot?.label || null)).catch(() => {});
  }, []);

  return (
    <View style={styles.headerContainer}>
      <View style={styles.topRow}>
        {!!onOpenMenu && (
          <Pressable onPress={onOpenMenu} style={styles.menuBtn} hitSlop={8} accessibilityLabel="Open menu" accessibilityRole="button">
            <Menu size={22} color={theme.colors.navy} />
          </Pressable>
        )}
        <View style={styles.brandContainer}>
          <Logo width={170} onDark />
        </View>

        <View style={styles.actionsContainer}>
          {user ? (
            <View style={styles.userSection}>
              <Pressable style={styles.userBadge} onPress={onOpenAccount}>
                <View style={styles.userAvatar}>
                  <Text style={styles.avatarText}>{user.name ? user.name[0].toUpperCase() : 'U'}</Text>
                </View>
                <Text style={styles.userName} numberOfLines={1}>
                  {user.name.split(' ')[0]}
                </Text>
              </Pressable>
            </View>
          ) : (
            <Pressable style={styles.loginBtn} onPress={onOpenLogin}>
              <UserIcon size={14} color="#ffffff" />
              <Text style={styles.loginBtnText}>Login</Text>
            </Pressable>
          )}
        </View>
      </View>

      <Pressable
        style={styles.locationPill}
        onPress={onOpenLocation}
        accessibilityRole="button"
        accessibilityLabel="Change delivery location"
      >
        <MapPin size={14} color={theme.colors.primary} />
        <Text style={styles.locationAddress} numberOfLines={1}>
          {nextSlot ? `Next slot: ${nextSlot}` : `We deliver in ${SERVICE_CITIES}`}
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  headerContainer: {
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.sm,
  },
  menuBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.surfaceSubtle, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  brandContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  userSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  userBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceSubtle,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: theme.radius.full,
    gap: 6,
  },
  userAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: theme.typography.weightBold,
  },
  userName: {
    fontSize: 12,
    fontWeight: theme.typography.weightSemi,
    color: theme.colors.navy,
    maxWidth: 80,
  },
  loginBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: theme.radius.full,
    gap: 6,
  },
  loginBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: theme.typography.weightBold,
  },
  locationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceSubtle,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.radius.md,
    gap: 4,
  },
  locationCity: {
    fontSize: 12,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
  },
  locationAddress: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    flex: 1,
  },
});
