import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { ShoppingBag, ArrowRight } from 'lucide-react-native';
import { theme } from '../theme';
import { useCart } from '../context/CartContext';

interface FloatingCartBarProps {
  onPress: () => void;
}

export const FloatingCartBar: React.FC<FloatingCartBarProps> = ({ onPress }) => {
  const { totalItemCount, grandTotal } = useCart();

  if (totalItemCount === 0) return null;

  return (
    <View style={styles.floatingWrapper}>
      <Pressable style={styles.bar} onPress={onPress} hitSlop={8} accessibilityLabel={`View cart with ${totalItemCount} items`} accessibilityRole="button">
        <View style={styles.left}>
          <View style={styles.iconBadge}>
            <ShoppingBag size={20} color={theme.colors.textOnPrimary} strokeWidth={2.5} />
            <View style={styles.countBadge}>
              <Text style={styles.countText}>{totalItemCount > 99 ? '99+' : totalItemCount}</Text>
            </View>
          </View>
          <View style={styles.textContainer}>
            <Text style={styles.itemsLabel}>{totalItemCount} {totalItemCount === 1 ? 'Item' : 'Items'} added</Text>
            <Text style={styles.totalPrice}>₹{grandTotal}</Text>
          </View>
        </View>

        <View style={styles.right}>
          <Text style={styles.viewCartText}>View Cart</Text>
          <ArrowRight size={16} color={theme.colors.textOnPrimary} strokeWidth={2.5} />
        </View>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  floatingWrapper: {
    position: 'absolute',
    bottom: 90, // Above bottom tab bar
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
    ...theme.shadow.level4,
  },
  left: {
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
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: theme.colors.primary,
  },
  countText: {
    color: theme.colors.textOnPrimary,
    fontSize: 10,
    fontWeight: theme.typography.weight.bold,
  },
  textContainer: {},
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