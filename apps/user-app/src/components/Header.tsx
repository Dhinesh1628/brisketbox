import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, useWindowDimensions, Animated } from 'react-native';
import { nativeDriver, useReducedMotion } from './Motion';
import { MapPin, User as UserIcon, Menu, Clock, ChevronDown } from 'lucide-react-native';
import { theme } from '../theme';
import Logo from './Logo';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { getDeliveryLocation, subscribeDeliveryLocation } from '../services/deliveryLocation';
import { SERVICE_CITIES } from '../config/support';

interface HeaderProps {
  onOpenLogin?: () => void;
  onOpenAccount?: () => void;
  onOpenMenu?: () => void;
  onOpenLocation?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenLogin, onOpenAccount, onOpenMenu, onOpenLocation }) => {
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const [nextSlot, setNextSlot] = useState<string | null>(null);
  const [savedCity, setSavedCity] = useState<string | null>(null);
  useEffect(() => {
    api.getDeliverySlots().then((d) => setNextSlot(d?.nextAvailableSlot?.label || null)).catch(() => {});
  }, []);
  useEffect(() => {
    let live = true;
    getDeliveryLocation().then((loc) => {
      if (live && loc?.serviceable && loc.city) setSavedCity(loc.city);
    });
    const unsub = subscribeDeliveryLocation((loc) => {
      setSavedCity(loc.serviceable && loc.city ? loc.city : null);
    });
    return () => { live = false; unsub(); };
  }, []);
  const displayCity = savedCity || user?.city || SERVICE_CITIES.split(',')[0];

  const still = useReducedMotion();
  const [loginScale] = useState(() => new Animated.Value(1));
  const pressLogin = (to: number) => {
    if (still) return;
    Animated.timing(loginScale, { toValue: to, duration: 90, useNativeDriver: nativeDriver }).start();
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
          <Logo width={width < 380 ? 140 : width < 420 ? 162 : 235} />
        </View>

        {/* Right Actions */}
        <View style={styles.actionsContainer}>
          {user ? (
            // One profile action; logging out lives on the Account screen and in the menu, with a confirmation.
            <Pressable style={styles.profileBtn} onPress={onOpenAccount} accessibilityRole="button" accessibilityLabel="Open your account">
              <View style={styles.userAvatar}>
                <Text style={styles.avatarText}>{user.name ? user.name[0].toUpperCase() : 'U'}</Text>
              </View>
            </Pressable>
          ) : (
            <Pressable
              onPress={onOpenLogin}
              onPressIn={() => pressLogin(0.97)}
              onPressOut={() => pressLogin(1)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Login"
            >
              {({ pressed }) => (
                <Animated.View style={[styles.loginBtn, pressed && { opacity: 0.85 }, { transform: [{ scale: loginScale }] }]}>
                  <UserIcon size={16} color={theme.colors.textOnPrimary} strokeWidth={2.5} />
                  <Text style={styles.loginBtnText}>Login</Text>
                </Animated.View>
              )}
            </Pressable>
          )}
        </View>
      </View>

      {/* Split Location + Delivery Slot Row */}
      <View style={styles.metaRow}>
        <Pressable
          style={styles.locationBtn}
          onPress={onOpenLocation}
          accessibilityRole="button"
          accessibilityLabel="Change delivery location"
          hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
        >
          <MapPin size={14} color={theme.colors.primary} strokeWidth={2.2} />
          <Text style={styles.locationText} numberOfLines={1}>
            {`Delivering to ${displayCity}`}
          </Text>
          <ChevronDown size={14} color={theme.colors.textSecondary} />
        </Pressable>
        {!!nextSlot && (
          <Pressable
            style={styles.slotBadge}
            onPress={onOpenLocation}
            hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={`Next delivery slot ${nextSlot.replace(/:00/g, '')}`}
          >
            <Clock size={12} color={theme.colors.primary} />
            <Text style={styles.slotBadgeText} numberOfLines={1}>{nextSlot.replace(/:00/g, '')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  headerContainer: {
    backgroundColor: theme.colors.surface,
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  topRow: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    marginBottom: 2,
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
  profileBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  userAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: theme.colors.textOnPrimary,
    fontSize: 12,
    fontWeight: theme.typography.weight.bold,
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
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  locationBtn: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
  },
  locationText: {
    fontSize: 12,
    fontWeight: theme.typography.weight.semiBold,
    color: theme.colors.textPrimary,
    flexShrink: 1,
  },
  slotBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.primaryLight,
    borderWidth: 1,
    borderColor: '#fbd5d9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    maxWidth: '52%',
  },
  slotBadgeText: {
    fontSize: 12,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.primary,
  },
});