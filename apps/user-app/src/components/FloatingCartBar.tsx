import React from 'react';
import { View, Text, StyleSheet, Pressable, Animated } from 'react-native';
import { useBump, useRiseIn } from './PremiumMotion';
import { ShoppingBag, ArrowRight } from 'lucide-react-native';
import { theme } from '../theme';
import { useCart } from '../context/CartContext';

interface FloatingCartBarProps {
  onPress: () => void;
}

export const FloatingCartBar: React.FC<FloatingCartBarProps> = ({ onPress }) => {
  const { totalItemCount, grandTotal } = useCart();
  const rise = useRiseIn(28);
  const bump = useBump(totalItemCount);

  if (totalItemCount === 0) return null;

  return (
    <Animated.View style={[styles.floatingWrapper, rise]}>
      <Pressable style={styles.bar} onPress={onPress} hitSlop={8} accessibilityLabel={`View cart with ${totalItemCount} items`} accessibilityRole="button">
        <View style={styles.left}>
          <View style={styles.iconBadge}>
            <ShoppingBag size={20} color={theme.colors.textOnPrimary} strokeWidth={2.5} />
            <Animated.View style={[styles.countBadge, bump]}>
              <Text style={styles.countText}>{totalItemCount > 99 ? '99+' : totalItemCount}</Text>
            </Animated.View>
          </View>
          <View style={styles.textContainer}>
            <Text style={styles.itemsLabel} numberOfLines={1}>{totalItemCount} {totalItemCount === 1 ? 'Item' : 'Items'} added</Text>
            <Text style={styles.totalPrice} numberOfLines={1}>₹{grandTotal}</Text>
          </View>
        </View>

        <View style={styles.right}>
          <Text style={styles.viewCartText}>View Cart</Text>
          <ArrowRight size={16} color={theme.colors.textOnPrimary} strokeWidth={2.5} />
        </View>
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  floatingWrapper: {
    position: 'absolute',
    bottom: 12,
    left: 16,
    right: 16,
    zIndex: 999,
    pointerEvents: 'box-none',
  },
  bar: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.lg,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    ...theme.shadow.level4,
  },
  left: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBadge: {
    position: 'relative',
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: theme.colors.success,
    borderRadius: 11,
    minWidth: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: theme.colors.primary,
  },
  countText: {
    color: theme.colors.textOnPrimary,
    fontSize: 12,
    lineHeight: 14,
    fontWeight: theme.typography.weight.bold,
  },
  textContainer: {
    flexShrink: 1,
  },
  itemsLabel: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 12,
    fontWeight: theme.typography.weight.medium,
  },
  totalPrice: {
    color: theme.colors.textOnPrimary,
    fontSize: 17,
    fontWeight: theme.typography.weight.extraBold,
    letterSpacing: -0.2,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: theme.radius.md,
  },
  viewCartText: {
    color: theme.colors.textOnPrimary,
    fontSize: 13,
    fontWeight: theme.typography.weight.semiBold,
  },
});