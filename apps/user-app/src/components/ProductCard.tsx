import React, { useState } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { PressScale } from './PremiumMotion';
import { Image } from 'expo-image';
import { Minus, Plus, Snowflake } from 'lucide-react-native';
import type { Product } from '@brisketbox/shared';
import { assetUrl } from '../config';
import { discountPercent, inCategory } from '../config/catalog';
import { font, ob } from '../config/onboardingTheme';
import { useCart } from '../context/CartContext';
import { haptics } from '../hooks';
import { rupees } from './cart/ui';

interface ProductCardProps {
  product: Product;
  /** Opens the product page */
  onOpen?: (product: Product) => void;
  style?: StyleProp<ViewStyle>;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onOpen, style }) => {
  const { items, addItem, updateQuantity, maxQuantity } = useCart();
  const packs = product.weightOptions?.length ? product.weightOptions : null;
  const [picked, setPicked] = useState<string | null>(null);
  const option = packs?.find((o) => o.weight === picked) || packs?.[0];
  const weight = option?.weight || product.unit || '500g';
  const price = option?.price ?? product.price;
  const mrp = option?.mrp ?? product.mrp;
  const off = discountPercent(price, mrp);
  const quantity = items.find((i) => i.product.id === product.id && i.selectedWeight === weight)?.quantity || 0;
  const soldOut = product.inStock === false || (product.stock ?? 1) <= 0;
  const atLimit = quantity > 0 && quantity >= maxQuantity(product.id, weight);
  const serves = product.serves ? (/^serves/i.test(product.serves) ? product.serves : `Serves ${product.serves}`) : null;

  const change = (delta: number) => { haptics.buttonPress(); updateQuantity(product.id, weight, delta); };

  return (
    <View style={[styles.card, style]}>
      {/* The picture and details open the product; the buttons sit outside, so a tap never does both. */}
      <Pressable onPress={() => onOpen?.(product)} accessibilityRole="button" accessibilityLabel={`Open ${product.name}`} style={({ pressed }) => pressed && styles.pressed}>
        <View style={styles.imageBox}>
          <Image source={assetUrl(product.imageUrl || product.image)} style={styles.image} contentFit="cover" transition={200} recyclingKey={product.id} />
          {off > 0 && (
            <View style={styles.off}><Text style={styles.offText}>{off}% OFF</Text></View>
          )}
          {!inCategory(product, 'Eggs') && (
            <View style={styles.chilled}>
              <Snowflake size={10} color={ob.text} />
              <Text style={styles.chilledText}>Chilled</Text>
            </View>
          )}
        </View>
        <View style={styles.info}>
          <Text style={styles.category} numberOfLines={1}>{product.category.toUpperCase()}</Text>
          <Text style={styles.name} numberOfLines={2}>{product.name}</Text>
          <Text style={styles.meta} numberOfLines={1}>{[weight, serves].filter(Boolean).join(' · ')}</Text>
          <View style={styles.priceRow}>
            <Text style={styles.price}>{rupees(price)}</Text>
            {off > 0 && <Text style={styles.mrp} accessibilityLabel={`MRP ${rupees(mrp!)}`}>{rupees(mrp!)}</Text>}
          </View>
        </View>
      </Pressable>

      <View style={styles.actions}>
        {packs && packs.length > 1 && (
          <View style={styles.packs}>
            {packs.map((o) => (
              <Pressable
                key={o.weight}
                onPress={() => setPicked(o.weight)}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                style={[styles.pack, o.weight === weight && styles.packOn]}
                accessibilityRole="button"
                accessibilityLabel={`${o.weight} pack`}
                accessibilityState={{ selected: o.weight === weight }}
              >
                <Text style={[styles.packText, o.weight === weight && styles.packTextOn]}>{o.weight}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {soldOut ? (
          <View style={[styles.add, styles.soldOut]}><Text style={styles.soldOutText}>Sold out</Text></View>
        ) : quantity === 0 ? (
          <PressScale
            onPress={() => { haptics.addToCart(); addItem(product, weight, product.cutStyle, 1, price, mrp); }}
            style={styles.add}
            accessibilityRole="button"
            accessibilityLabel={`Add ${product.name}, ${weight}, to cart`}
          >
            <Plus size={15} color="#FFFFFF" strokeWidth={2.8} />
            <Text style={styles.addText}>Add</Text>
          </PressScale>
        ) : (
          <View style={styles.stepper}>
            <Pressable onPress={() => change(-1)} style={styles.step} accessibilityRole="button" accessibilityLabel={`Decrease quantity of ${product.name}`}>
              <Minus size={16} color={ob.redText} strokeWidth={2.5} />
            </Pressable>
            <Text style={styles.qty} accessibilityLiveRegion="polite">{quantity}</Text>
            <Pressable onPress={() => change(1)} disabled={atLimit} style={[styles.step, atLimit && { opacity: 0.3 }]} accessibilityRole="button" accessibilityLabel={`Increase quantity of ${product.name}`} accessibilityState={{ disabled: atLimit }}>
              <Plus size={16} color={ob.redText} strokeWidth={2.5} />
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: { backgroundColor: ob.bg, borderRadius: 16, borderWidth: 1, borderColor: ob.border, overflow: 'hidden', justifyContent: 'space-between' },
  pressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },
  imageBox: { width: '100%', aspectRatio: 4 / 3, backgroundColor: ob.surface },
  image: { position: 'absolute', width: '100%', height: '100%' },
  off: { position: 'absolute', top: 8, left: 8, backgroundColor: ob.ok, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3 },
  offText: { fontFamily: font.bold, fontSize: 12, color: '#FFFFFF' },
  chilled: { position: 'absolute', bottom: 6, right: 6, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  chilledText: { fontFamily: font.semibold, fontSize: 12, color: ob.text },
  info: { paddingHorizontal: 10, paddingTop: 8, gap: 2 },
  category: { fontFamily: font.semibold, fontSize: 12, letterSpacing: 0.6, color: ob.muted },
  name: { fontFamily: font.bold, fontSize: 14, lineHeight: 18, minHeight: 36, color: ob.text },
  meta: { fontFamily: font.regular, fontSize: 12, color: ob.muted },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 6, marginTop: 2 },
  price: { fontFamily: font.extrabold, fontSize: 17, color: ob.text },
  mrp: { fontFamily: font.regular, fontSize: 12, color: ob.muted, textDecorationLine: 'line-through' },
  actions: { padding: 10, paddingTop: 8, gap: 6 },
  packs: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  pack: { minHeight: 28, justifyContent: 'center', paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, borderColor: ob.border },
  packOn: { borderColor: ob.red },
  packText: { fontFamily: font.medium, fontSize: 12, color: ob.muted },
  packTextOn: { color: ob.redText },
  add: { minHeight: 44, borderRadius: 10, backgroundColor: ob.red, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  addPressed: { backgroundColor: ob.redText, transform: [{ scale: 0.96 }] },
  addText: { fontFamily: font.bold, fontSize: 13, color: '#FFFFFF' },
  soldOut: { backgroundColor: ob.surface },
  soldOutText: { fontFamily: font.bold, fontSize: 12, color: ob.muted },
  stepper: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 10, borderWidth: 1, borderColor: ob.red },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  qty: { fontFamily: font.bold, fontSize: 14, color: ob.text },
});
