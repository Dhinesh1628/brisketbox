import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Image } from 'expo-image';
import { ChevronLeft, ChevronRight, Snowflake, Plus, Minus, Sparkles } from 'lucide-react-native';
import { getProductWeightOptions } from '@brisketbox/shared';
import type { Product } from '@brisketbox/shared';
import { theme } from '../theme';
import { assetUrl } from '../config';
import { useCart } from '../context/CartContext';
import { haptics } from '../hooks';

interface Props {
  products: Product[];
  onOpenProduct?: (product: Product) => void;
}

export const ChefSpotlightCarousel: React.FC<Props> = ({ products, onOpenProduct }) => {
  const { items, addItem, updateQuantity } = useCart();
  const [index, setIndex] = useState(0);
  const [selectedWeights, setSelectedWeights] = useState<Record<string, string>>({});

  const featured = useMemo(() => {
    const ready = products.filter(
      (p) => (p.category === 'Ready to Cook' || p.category === 'Combos' || p.featured) && (p.stock ?? 1) > 0
    );
    const pool = ready.length >= 2 ? ready : products.filter((p) => (p.stock ?? 1) > 0);
    return pool.slice(0, 5);
  }, [products]);

  if (featured.length === 0) return null;

  const safeIndex = index % featured.length;
  const product = featured[safeIndex];
  const options = getProductWeightOptions(product);
  const currentWeight = selectedWeights[product.id] || options[0]?.weight || product.unit || '500g';
  const activeOpt = options.find((o) => o.weight === currentWeight) || options[0];
  const price = activeOpt?.price ?? product.price;
  const mrp = activeOpt?.mrp ?? product.mrp ?? price;
  const off = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;

  const inCart = items.find((i) => i.product.id === product.id && i.selectedWeight === (activeOpt?.weight || currentWeight));
  const qty = inCart?.quantity || 0;
  const imgUri = assetUrl(product.image || product.imageUrl || `/images/products/${product.id}.webp`);

  const step = (dir: number) => {
    haptics.buttonPress();
    setIndex((prev) => (prev + dir + featured.length) % featured.length);
  };

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.kicker}>
          <Sparkles size={13} color={theme.colors.primary} />
          <Text style={styles.kickerText}>Chef&apos;s Spotlight</Text>
        </View>
        <View style={styles.coldPill}>
          <Snowflake size={12} color="#0284c7" />
          <Text style={styles.coldText}>0–4°C Chilled</Text>
        </View>
      </View>

      <View style={styles.stage}>
        <Pressable
          onPress={() => step(-1)}
          style={styles.arrowBtn}
          hitSlop={8}
          accessibilityLabel="Previous featured cut"
          accessibilityRole="button"
        >
          <ChevronLeft size={18} color={theme.colors.textPrimary} />
        </Pressable>

        <Pressable onPress={() => onOpenProduct?.(product)} style={styles.platterWrap} accessibilityRole="button" accessibilityLabel={`View ${product.name}`}>
          <View style={styles.platterRing}>
            <Image source={{ uri: imgUri }} style={styles.platterImg} contentFit="cover" transition={200} />
          </View>
          {off > 0 && (
            <View style={styles.offPill}>
              <Text style={styles.offText}>{off}% OFF</Text>
            </View>
          )}
        </Pressable>

        <Pressable
          onPress={() => step(1)}
          style={styles.arrowBtn}
          hitSlop={8}
          accessibilityLabel="Next featured cut"
          accessibilityRole="button"
        >
          <ChevronRight size={18} color={theme.colors.textPrimary} />
        </Pressable>
      </View>

      <View style={styles.dotsRow}>
        {featured.map((item, i) => (
          <Pressable
            key={item.id}
            onPress={() => setIndex(i)}
            style={styles.dotBtn}
            hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel={`Show featured item ${i + 1} of ${featured.length}`}
            accessibilityState={{ selected: i === safeIndex }}
          >
            <View style={[styles.dot, i === safeIndex && styles.dotActive]} />
          </Pressable>
        ))}
      </View>

      <Pressable onPress={() => onOpenProduct?.(product)} style={styles.infoBlock} accessibilityRole="button" accessibilityLabel={`View ${product.name}`}>
        <Text style={styles.catLabel}>{product.category.toUpperCase()}</Text>
        <Text style={styles.title} numberOfLines={1}>{product.name}</Text>
        <Text style={styles.meta} numberOfLines={1}>
          {activeOpt?.netWeight || currentWeight}
          {product.serves ? ` · ${/^serves/i.test(product.serves) ? product.serves : `Serves ${product.serves}`}` : ''}
          {product.cutStyle ? ` · ${product.cutStyle}` : ''}
        </Text>
      </Pressable>

      {options.length > 1 && (
        <View style={styles.weightRow}>
          {options.slice(0, 3).map((o) => {
            const active = o.weight === (activeOpt?.weight || currentWeight);
            return (
              <Pressable
                key={o.weight}
                style={[styles.weightPill, active && styles.weightPillActive]}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                accessibilityRole="button"
                accessibilityLabel={`Select ${o.weight} pack`}
                accessibilityState={{ selected: active }}
                onPress={() => {
                  haptics.buttonPress();
                  setSelectedWeights((prev) => ({ ...prev, [product.id]: o.weight }));
                }}
              >
                <Text style={[styles.weightText, active && styles.weightTextActive]}>{o.weight}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <View style={styles.ctaBar}>
        <View style={styles.ctaInfo}>
          <Text style={styles.ctaSub}>Cold Box Included</Text>
          <View style={styles.priceLine}>
            <Text style={styles.ctaPrice}>₹{price}</Text>
            {mrp > price && <Text style={styles.ctaMrp}>₹{mrp}</Text>}
          </View>
        </View>

        {qty === 0 ? (
          <Pressable
            style={styles.addBtn}
            accessibilityRole="button"
            accessibilityLabel={`Add ${product.name} to box`}
            onPress={() => {
              haptics.addToCart();
              addItem(product, activeOpt?.weight || currentWeight, product.cutStyle, 1, price, mrp);
            }}
          >
            <Plus size={15} color="#ffffff" strokeWidth={2.5} />
            <Text style={styles.addBtnText}>Add to Box</Text>
          </Pressable>
        ) : (
          <View style={styles.stepper}>
            <Pressable
              style={styles.stepBtn}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Decrease quantity of ${product.name}`}
              onPress={() => {
                haptics.buttonPress();
                updateQuantity(product.id, activeOpt?.weight || currentWeight, -1);
              }}
            >
              <Minus size={14} color="#ffffff" />
            </Pressable>
            <Text style={styles.stepQty}>{qty}</Text>
            <Pressable
              style={styles.stepBtn}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Increase quantity of ${product.name}`}
              onPress={() => {
                haptics.buttonPress();
                updateQuantity(product.id, activeOpt?.weight || currentWeight, 1);
              }}
            >
              <Plus size={14} color="#ffffff" />
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 14,
    padding: 16,
    borderRadius: 22,
    backgroundColor: '#FAF8F5',
    borderWidth: 1,
    borderColor: theme.colors.borderStrong,
    gap: 10,
    ...theme.shadow.card,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  kicker: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  kickerText: { fontSize: 12, lineHeight: 16, fontWeight: '800', color: theme.colors.primary, textTransform: 'uppercase', letterSpacing: 0.6 },
  coldPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#e0f2fe', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  coldText: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: '#0369a1' },
  stage: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  arrowBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#ffffff', borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
  platterWrap: { alignItems: 'center', justifyContent: 'center', position: 'relative' },
  platterRing: { width: 118, height: 118, borderRadius: 59, padding: 4, backgroundColor: '#ffffff', borderWidth: 2, borderColor: '#fde8ea', ...theme.shadow.card },
  platterImg: { width: '100%', height: '100%', borderRadius: 55 },
  offPill: { position: 'absolute', bottom: -6, backgroundColor: theme.colors.primary, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  offText: { color: '#ffffff', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  dotsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, marginTop: 2 },
  dotBtn: { minHeight: 28, justifyContent: 'center', paddingHorizontal: 3 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(15, 23, 42, 0.18)' },
  dotActive: { width: 18, backgroundColor: theme.colors.primary },
  infoBlock: { alignItems: 'center', gap: 2 },
  catLabel: { fontSize: 12, lineHeight: 16, fontWeight: '800', color: theme.colors.primary, letterSpacing: 0.6 },
  title: { fontSize: 17, lineHeight: 22, fontWeight: '900', color: theme.colors.textPrimary, textAlign: 'center' },
  meta: { fontSize: 12, lineHeight: 16, color: theme.colors.textSecondary, textAlign: 'center' },
  weightRow: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  weightPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#ffffff', borderWidth: 1, borderColor: theme.colors.border },
  weightPillActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  weightText: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: theme.colors.textSecondary },
  weightTextActive: { color: '#ffffff' },
  ctaBar: {
    marginTop: 4,
    backgroundColor: '#141312',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  ctaInfo: { flex: 1, minWidth: 0 },
  ctaSub: { fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.72)', fontWeight: '600' },
  priceLine: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  ctaPrice: { fontSize: 18, lineHeight: 22, fontWeight: '900', color: '#ffffff' },
  ctaMrp: { fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.55)', textDecorationLine: 'line-through' },
  addBtn: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: theme.colors.primary, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999 },
  addBtnText: { fontSize: 13, lineHeight: 17, fontWeight: '800', color: '#ffffff' },
  stepper: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.colors.primary, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  stepBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stepQty: { fontSize: 14, lineHeight: 18, fontWeight: '900', color: '#ffffff', minWidth: 16, textAlign: 'center' },
});
