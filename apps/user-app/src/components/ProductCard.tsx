import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Image } from 'expo-image';
import { Plus, Minus, Snowflake, Sparkles, Tag } from 'lucide-react-native';
import { theme } from '../theme';
import { assetUrl } from '../config';
import { useCart } from '../context/CartContext';
import type { Product } from '@brisketbox/shared';

interface ProductCardProps {
  product: Product;
  /** Opens the product page */
  onOpen?: (product: Product) => void;
  inGrid?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onOpen, inGrid = false }) => {
  const { items, addItem, updateQuantity } = useCart();

  // If product has weight options, select the first one by default
  const availableWeights = product.weightOptions && product.weightOptions.length > 0
    ? product.weightOptions.map((o) => o.weight)
    : [product.unit || '500g'];

  const [selectedWeight, setSelectedWeight] = useState<string>(availableWeights[0]);

  // Find corresponding weight option
  const activeOption = product.weightOptions?.find((o) => o.weight === selectedWeight);
  const activePrice = activeOption ? activeOption.price : product.price;
  const activeMrp = activeOption ? activeOption.mrp : (product.mrp || Math.round(product.price * 1.25));
  const savings = activeMrp > activePrice ? activeMrp - activePrice : 0;
  const discountPct = activeMrp > activePrice ? Math.round(((activeMrp - activePrice) / activeMrp) * 100) : 0;

  // Find quantity for current selected weight
  const cartItem = items.find(
    (it) => it.product.id === product.id && it.selectedWeight === selectedWeight
  );
  const currentQuantity = cartItem?.quantity || 0;

  const handleAdd = () => {
    addItem(product, selectedWeight, product.cutStyle);
  };

  const handleIncrement = () => {
    updateQuantity(product.id, selectedWeight, 1);
  };

  const handleDecrement = () => {
    updateQuantity(product.id, selectedWeight, -1);
  };

  const imageUrl = assetUrl(product.imageUrl || product.image);

  const isOutOfStock = (product.stock ?? 1) <= 0;

  return (
    <Pressable
      style={[
        styles.card,
        inGrid && styles.cardInGrid,
      ]}
      onPress={() => onOpen?.(product)}
      accessibilityRole="button"
      accessibilityLabel={`Open ${product.name}`}
      hitSlop={inGrid ? { bottom: 40 } : undefined}
    >
      {/* Image Section */}
      <View style={styles.imageContainer}>
        <Image
          source={imageUrl}
          style={styles.image}
          contentFit="cover"
          transition={200}
          placeholder={theme.colors.surfaceSubtle}
        />

        {/* Discount Badge */}
        {discountPct > 0 && (
          <View style={styles.discountBadge}>
            <Sparkles size={10} color={theme.colors.textOnPrimary} />
            <Text style={styles.discountText}>{discountPct}% OFF</Text>
          </View>
        )}

        {/* Cold Chain Badge */}
        <View style={styles.coldBadge}>
          <Snowflake size={10} color={theme.colors.coldChain} />
          <Text style={styles.coldText}>Cold Box</Text>
        </View>

        {/* Featured Badge */}
        {product.featured && (
          <View style={styles.featuredBadge}>
            <Tag size={10} color={theme.colors.warning} />
            <Text style={styles.featuredText}>Featured</Text>
          </View>
        )}

        {/* Out of Stock Overlay */}
        {isOutOfStock && (
          <View style={styles.outOfStockOverlay}>
            <View style={styles.outOfStockBadge}>
              <Text style={styles.outOfStockText}>Out of Stock</Text>
            </View>
          </View>
        )}
      </View>

      {/* Content Section */}
      <View style={styles.details}>
        {/* Category & Origin */}
        <View style={styles.categoryRow}>
          <Text style={styles.categoryBadge}>{product.category.toUpperCase()}</Text>
          {!!product.origin && (
            <Text style={styles.originText} numberOfLines={1}>• {product.origin}</Text>
          )}
        </View>

        {/* Product Name */}
        <Text style={styles.productName} numberOfLines={2} onPress={() => onOpen?.(product)}>
          {product.name}
        </Text>

        {/* Weight / Serves / Pieces */}
        <Text style={styles.productMeta} numberOfLines={1}>
          {product.netWeight || selectedWeight}
          {product.serves ? ` • ${/^serves/i.test(product.serves) ? product.serves : `Serves ${product.serves}`}` : ''}
          {product.pieces ? ` • ${product.pieces}` : ''}
        </Text>

        {/* Weight Selector Pills */}
        {availableWeights.length > 1 && (
          <View style={styles.weightSelector}>
            {availableWeights.map((w) => {
              const isSelected = w === selectedWeight;
              return (
                <Pressable
                  key={w}
                  onPress={() => setSelectedWeight(w)}
                  style={[styles.weightPill, isSelected && styles.weightPillActive]}
                  hitSlop={4}
                >
                  <Text style={[styles.weightPillText, isSelected && styles.weightPillTextActive]}>
                    {w}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {/* Pricing and Stepper Row */}
        <View style={styles.bottomRow}>
          <View style={styles.priceContainer}>
            <View style={styles.priceRow}>
              <Text style={styles.currentPrice}>₹{activePrice}</Text>
              {activeMrp > activePrice && (
                <Text style={styles.mrpText}>₹{activeMrp}</Text>
              )}
            </View>
            {savings > 0 && (
              <Text style={styles.savingsText}>Save ₹{savings}</Text>
            )}
          </View>

          {isOutOfStock ? (
            <View style={[styles.addBtn, styles.addBtnDisabled]}>
              <Text style={[styles.addBtnText, styles.addBtnTextDisabled]}>Out of Stock</Text>
            </View>
          ) : currentQuantity === 0 ? (
            <Pressable style={styles.addBtn} onPress={handleAdd} hitSlop={8}>
              <Plus size={16} color={theme.colors.textOnPrimary} strokeWidth={2.5} />
            </Pressable>
          ) : (
            <View style={styles.stepperContainer}>
              <Pressable style={styles.stepperBtn} onPress={handleDecrement} hitSlop={8}>
                <Minus size={16} color={theme.colors.primary} strokeWidth={2.5} />
              </Pressable>
              <Text style={styles.stepperQuantity}>{currentQuantity}</Text>
              <Pressable style={styles.stepperBtn} onPress={handleIncrement} hitSlop={8}>
                <Plus size={16} color={theme.colors.primary} strokeWidth={2.5} />
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginHorizontal: 16,
    marginBottom: 16,
    overflow: 'hidden',
    ...theme.shadow.level2,
  },
  cardInGrid: {
    marginHorizontal: 0,
    marginBottom: 0,
    flex: 1,
    height: '100%',
  },
  imageContainer: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: theme.colors.surfaceSubtle,
    overflow: 'hidden',
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  discountBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: theme.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.radius.sm,
  },
  discountText: {
    color: theme.colors.textOnPrimary,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: theme.typography.weight.bold,
  },
  coldBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(23, 25, 35, 0.85)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.radius.sm,
  },
  coldText: {
    color: theme.colors.coldChain,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: theme.typography.weight.semiBold,
  },
  featuredBadge: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    backgroundColor: 'rgba(23, 25, 35, 0.85)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.radius.sm,
  },
  featuredText: {
    color: theme.colors.warning,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: theme.typography.weight.semiBold,
  },
  outOfStockOverlay: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  outOfStockBadge: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: theme.radius.md,
  },
  outOfStockText: {
    color: theme.colors.textOnPrimary,
    fontSize: 12,
    fontWeight: theme.typography.weight.semiBold,
  },
  details: {
    padding: 14,
    flex: 1,
    justifyContent: 'space-between',
    minHeight: 160,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  categoryBadge: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.primary,
    letterSpacing: 0.5,
    backgroundColor: theme.colors.primaryLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: theme.radius.sm,
  },
  originText: {
    fontSize: 11,
    color: theme.colors.textTertiary,
    flexShrink: 1,
  },
  productName: {
    fontSize: 15,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.textPrimary,
    lineHeight: 20,
    marginBottom: 4,
  },
  productMeta: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    marginBottom: 8,
  },
  weightSelector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  weightPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  weightPillActive: {
    backgroundColor: theme.colors.primaryLight,
    borderColor: theme.colors.primary,
  },
  weightPillText: {
    fontSize: 11,
    fontWeight: theme.typography.weight.medium,
    color: theme.colors.textSecondary,
  },
  weightPillTextActive: {
    color: theme.colors.primary,
    fontWeight: theme.typography.weight.bold,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  priceContainer: {
    flex: 1,
    minWidth: 0,
    marginRight: 8,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 6,
  },
  currentPrice: {
    fontSize: 18,
    fontWeight: theme.typography.weight.extraBold,
    color: theme.colors.textPrimary,
    letterSpacing: -0.2,
  },
  mrpText: {
    fontSize: 12,
    color: theme.colors.textTertiary,
    textDecorationLine: 'line-through',
  },
  savingsText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: theme.typography.weight.semiBold,
    color: theme.colors.success,
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...theme.shadow.primary,
  },
  addBtnDisabled: {
    width: 'auto',
    minWidth: 84,
    height: 34,
    paddingHorizontal: 10,
    backgroundColor: theme.colors.border,
  },
  addBtnText: {
    color: theme.colors.textOnPrimary,
    fontSize: 12,
    fontWeight: theme.typography.weight.bold,
  },
  addBtnTextDisabled: {
    color: theme.colors.textTertiary,
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primaryLight,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    paddingHorizontal: 6,
    paddingVertical: 4,
    minWidth: 100,
  },
  stepperBtn: {
    padding: 8,
  },
  stepperQuantity: {
    paddingHorizontal: 14,
    fontSize: 15,
    fontWeight: theme.typography.weight.extraBold,
    color: theme.colors.primary,
  },
});