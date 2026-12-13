import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, useWindowDimensions } from 'react-native';
import { MapPin, User as UserIcon, Menu, LogOut } from 'lucide-react-native';
import { theme } from '../theme';
import Logo from './Logo';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { SERVICE_CITIES } from '../config/support';

interface HeaderProps {
  onOpenLogin?: () => void;
  onOpenAccount?: () => void;
  onOpenMenu?: () => void;
  onOpenLocation?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenLogin, onOpenAccount, onOpenMenu, onOpenLocation }) => {
  const { width } = useWindowDimensions();
  const { user, logout } = useAuth();
  const [nextSlot, setNextSlot] = useState<string | null>(null);
  useEffect(() => {
    api.getDeliverySlots().then((d) => setNextSlot(d?.nextAvailableSlot?.label || null)).catch(() => {});
  }, []);

  const handleLogout = () => {
    logout();
    onOpenLogin?.();
  };

  return (
    <View style={styles.headerContainer}>
      <View style={styles.topRow}>
        {/* Hamburger Menu */}
        {!!onOpenMenu && (
          <Pressable
            onPress={onOpenMenu}
            style={styles.menuBtn}
            hitSlop={12}
            accessibilityLabel="Open menu"
            accessibilityRole="button"
          >
            <Menu size={24} color={theme.colors.textPrimary} strokeWidth={2.5} />
          </Pressable>
        )}

        {/* Logo */}
        <View style={styles.brandContainer} pointerEvents="none">
          <Logo width={width < 420 ? 136 : 185} />
        </View>

        {/* Right Actions */}
        <View style={styles.actionsContainer}>
          {user ? (
            <View style={styles.userSection}>
              {/* Profile Button */}
              <Pressable style={styles.userBadge} onPress={onOpenAccount} hitSlop={8}>
                <View style={styles.userAvatar}>
                  <Text style={styles.avatarText}>{user.name ? user.name[0].toUpperCase() : 'U'}</Text>
                </View>
                <Text style={styles.userName} numberOfLines={1}>
                  {user.name.split(' ')[0]}
                </Text>
              </Pressable>

              {/* Logout */}
              <Pressable style={styles.iconBtn} onPress={handleLogout} hitSlop={12} accessibilityLabel="Logout">
                <LogOut size={20} color={theme.colors.textSecondary} strokeWidth={2} />
              </Pressable>
            </View>
          ) : (
            <Pressable style={styles.loginBtn} onPress={onOpenLogin} hitSlop={8}>
              <UserIcon size={16} color={theme.colors.textOnPrimary} strokeWidth={2.5} />
              <Text style={styles.loginBtnText}>Login</Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Location / Delivery Slot Pill */}
      <Pressable
        style={styles.locationPill}
        onPress={onOpenLocation}
        accessibilityRole="button"
        accessibilityLabel="Change delivery location"
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <MapPin size={14} color={theme.colors.primary} strokeWidth={2} />
        <Text style={styles.locationText} numberOfLines={1}>
          {nextSlot ? `Next slot: ${nextSlot}` : `We deliver in ${SERVICE_CITIES}`}
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  headerContainer: {
    backgroundColor: theme.colors.surface,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  topRow: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 42,
    marginBottom: 8,
  },
  menuBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  brandContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    zIndex: 1,
  },
  userSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  userBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceSubtle,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 20,
    gap: 8,
  },
  userAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: theme.colors.textOnPrimary,
    fontSize: 12,
    fontWeight: theme.typography.weight.bold,
  },
  userName: {
    fontSize: 13,
    fontWeight: theme.typography.weight.semiBold,
    color: theme.colors.textPrimary,
    maxWidth: 90,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    gap: 6,
  },
  loginBtnText: {
    color: theme.colors.textOnPrimary,
    fontSize: 13,
    fontWeight: theme.typography.weight.semiBold,
  },
  locationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.bgElevated,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  locationText: {
    fontSize: 12,
    fontWeight: theme.typography.weight.medium,
    color: theme.colors.textSecondary,
    flex: 1,
  },
});