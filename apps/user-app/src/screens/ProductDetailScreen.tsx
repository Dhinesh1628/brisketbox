import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, BackHandler } from 'react-native';
import { ArrowLeft, Plus, Minus, Check, Truck, Snowflake } from 'lucide-react-native';
import { getProductWeightOptions } from '@brisketbox/shared';
import type { Product } from '@brisketbox/shared';
import { theme } from '../theme';
import { config } from '../config';
import { api } from '../services/api';
import { useCart } from '../context/CartContext';
import { CookingGuideCard } from '../components/CookingGuideCard';
import { RecipePlanner } from '../components/RecipePlanner';
import { ImageCarousel } from '../components/ImageCarousel';
import { productPhotos } from '../config/productPhotos';
import { haptics } from '../hooks';

interface Props {
  product: Product;
  onBack: () => void;
  onOpenCart: () => void;
}

// The website's product page, for the phone: photo, price, pack sizes, add to cart, delivery and storage.
export const ProductDetailScreen: React.FC<Props> = ({ product: initial, onBack, onOpenCart }) => {
  const { items, addItem, updateQuantity } = useCart();
  const [product, setProduct] = useState<Product>(initial);
  const options = getProductWeightOptions(product);
  const [weight, setWeight] = useState(options[0]?.weight || product.unit || '500g');
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const [nextSlot, setNextSlot] = useState<string | null>(null);

  // Fresh details (price, stock) from the server, like the website
  useEffect(() => {
    api.getProduct(initial.id).then((p) => p && setProduct(p)).catch(() => {});
    api.getDeliverySlots().then((d) => setNextSlot(d?.nextAvailableSlot?.label || null)).catch(() => {});
  }, [initial.id]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onBack(); return true; });
    return () => sub.remove();
  }, [onBack]);

  const option = options.find((o) => o.weight === weight) || options[0];
  const price = option?.price ?? product.price;
  const mrp = option?.mrp ?? product.mrp ?? price;
  const off = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
  const inCart = items.find((i) => i.product.id === product.id && i.selectedWeight === (option?.weight || weight));
  const inCartQty = inCart?.quantity || 0;
  const soldOut = product.inStock === false || (typeof product.stock === 'number' && product.stock <= 0);
  const isEggs = (product.category || '').toLowerCase() === 'eggs';
  const photos = productPhotos(product.id, product.image || product.imageUrl || `/images/products/${product.id}.webp`);

  const facts = ([
    ['Cut type', product.cutStyle],
    ['Net weight', option?.netWeight],
    ['Gross weight', option?.grossWeight],
    ['Pieces', option?.pieces],
    ['Serves', option?.serves?.replace(/^serves\s*/i, '')],
  ] as [string, string | undefined][]).filter(([, v]) => !!v);

  const add = () => {
    addItem(product, option?.weight || weight, product.cutStyle, quantity, price, mrp);
    setQuantity(1);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 2000);
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={onBack} style={styles.back} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back">
          <ArrowLeft size={20} color={theme.colors.navy} />
        </Pressable>
        <Text style={styles.topTitle} numberOfLines={1}>{product.name}</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        <ImageCarousel photos={photos} />

        <View style={styles.body}>
          <View style={styles.badgeStrip}>
            <Text style={styles.category}>{product.category}</Text>
            <View style={styles.chilledPill}>
              <Snowflake size={12} color="#0284c7" />
              <Text style={styles.chilledText}>
                0–4°C Chilled{option?.serves ? ` · ${/^serves/i.test(option.serves) ? option.serves : `Serves ${option.serves}`}` : ''}
              </Text>
            </View>
          </View>
          <Text style={styles.name}>{product.name}</Text>
          <View style={styles.priceRow}>
            <Text style={styles.price}>₹{price}</Text>
            {off > 0 && (
              <>
                <Text style={styles.mrp}>₹{mrp}</Text>
                <Text style={styles.off}>{off}% OFF</Text>
              </>
            )}
            {!!option?.netWeight && <Text style={styles.net}>{option.netWeight}</Text>}
          </View>
          {!!product.description && <Text style={styles.desc}>{product.description}</Text>}

          {options.length > 1 && (
            <View style={{ marginTop: 18 }}>
              <Text style={styles.sectionTitle}>Pack size</Text>
              <View style={styles.packGrid}>
                {options.map((o) => {
                  const active = o.weight === (option?.weight || weight);
                  return (
                    <Pressable
                      key={o.weight}
                      style={[styles.pack, active && styles.packActive]}
                      onPress={() => { setWeight(o.weight); haptics.buttonPress(); }}
                      accessibilityRole="button"
                      accessibilityLabel={`${o.weight}, ₹${o.price}`}
                      accessibilityState={{ selected: active }}
                    >
                      <Text style={styles.packWeight}>{o.weight}</Text>
                      <Text style={styles.packSub}>₹{o.price}{o.netWeight ? ` · ${o.netWeight}` : ''}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          <View style={styles.infoBox}>
            <View style={styles.infoRow}>
              <Truck size={20} color={theme.colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.infoTitle}>Delivery</Text>
                <Text style={styles.infoText}>{nextSlot ? `Next slot: ${nextSlot}.` : 'Choose your delivery slot at checkout.'}</Text>
                <Text style={styles.infoText}>Free delivery on orders of ₹{config.freeDeliveryThreshold} or more, otherwise ₹{config.standardDeliveryFee}.</Text>
              </View>
            </View>
            <View style={[styles.infoRow, styles.infoDivider]}>
              <Snowflake size={20} color={theme.colors.sky} />
              <View style={{ flex: 1 }}>
                <Text style={styles.infoTitle}>Storage and preparation</Text>
                <Text style={styles.infoText}>{isEggs ? 'Keep eggs refrigerated and cook thoroughly.' : 'Keep refrigerated, cook within 2 days and cook thoroughly before eating.'}</Text>
              </View>
            </View>
          </View>

          {facts.length > 0 && (
            <View style={styles.facts}>
              {facts.map(([k, v]) => (
                <View key={k} style={styles.fact}>
                  <Text style={styles.factKey}>{k}</Text>
                  <Text style={styles.factVal}>{v}</Text>
                </View>
              ))}
            </View>
          )}

          {product.stock > 0 && <RecipePlanner product={product} />}
          <CookingGuideCard product={product} />
        </View>
      </ScrollView>

      <View style={styles.buyBar}>
        {soldOut ? (
          <View style={[styles.addBtn, { backgroundColor: theme.colors.surfaceSubtle }]}>
            <Text style={[styles.addText, { color: theme.colors.textSecondary }]}>Out of stock</Text>
          </View>
        ) : inCartQty > 0 ? (
          <>
            <View style={styles.stepper}>
              <Pressable
                style={styles.stepBtn}
                onPress={() => { updateQuantity(product.id, option?.weight || weight, -1); haptics.buttonPress(); }}
                accessibilityRole="button"
                accessibilityLabel={`Decrease quantity of ${product.name}`}
              >
                <Minus size={16} color="#ffffff" />
              </Pressable>
              <Text style={styles.stepQty} accessibilityLiveRegion="polite">{inCartQty}</Text>
              <Pressable
                style={styles.stepBtn}
                onPress={() => { updateQuantity(product.id, option?.weight || weight, 1); haptics.buttonPress(); }}
                accessibilityRole="button"
                accessibilityLabel={`Increase quantity of ${product.name}`}
              >
                <Plus size={16} color="#ffffff" />
              </Pressable>
            </View>
            <Pressable
              style={[styles.addBtn, { backgroundColor: theme.colors.primary }]}
              onPress={() => { haptics.buttonPress(); onOpenCart(); }}
              accessibilityRole="button"
              accessibilityLabel="View cart"
            >
              <Text style={styles.addText}>View cart</Text>
            </Pressable>
          </>
        ) : soldOut ? (
          <View style={[styles.addBtn, { backgroundColor: theme.colors.border }]}>
            <Text style={[styles.addText, { color: theme.colors.textSecondary }]}>Sold out right now</Text>
          </View>
        ) : (
          <>
            <View style={styles.stepper}>
              <Pressable
                style={styles.stepBtn}
                onPress={() => { setQuantity((q) => Math.max(1, q - 1)); haptics.buttonPress(); }}
                accessibilityRole="button"
                accessibilityLabel="Decrease quantity"
              >
                <Minus size={16} color="#ffffff" />
              </Pressable>
              <Text style={styles.stepQty} accessibilityLiveRegion="polite">{quantity}</Text>
              <Pressable
                style={styles.stepBtn}
                onPress={() => { setQuantity((q) => Math.min(20, q + 1)); haptics.buttonPress(); }}
                accessibilityRole="button"
                accessibilityLabel="Increase quantity"
              >
                <Plus size={16} color="#ffffff" />
              </Pressable>
            </View>
            <Pressable
              style={styles.addBtn}
              onPress={() => { haptics.addToCart(); add(); }}
              accessibilityRole="button"
              accessibilityLabel={justAdded ? 'Added to cart' : `Add to cart for ₹${price * quantity}`}
            >
              {justAdded ? <Check size={18} color="#ffffff" /> : <Plus size={18} color="#ffffff" />}
              <Text style={styles.addText}>{justAdded ? 'Added' : `Add to Cart · ₹${price * quantity}`}</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, height: 52, backgroundColor: theme.colors.surface, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.surfaceSubtle, alignItems: 'center', justifyContent: 'center' },
  topTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: theme.colors.navy },
  body: { padding: 16 },
  badgeStrip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 2 },
  chilledPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#e0f2fe', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  chilledText: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: '#0369a1' },
  category: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', color: theme.colors.primary },
  name: { fontSize: 26, fontWeight: '900', color: theme.colors.navy, marginTop: 4, lineHeight: 31 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  price: { fontSize: 30, fontWeight: '900', color: theme.colors.navy },
  mrp: { fontSize: 14, color: theme.colors.textSecondary, textDecorationLine: 'line-through' },
  off: { fontSize: 12, fontWeight: '800', color: theme.colors.emerald },
  net: { fontSize: 14, fontWeight: '600', color: theme.colors.navyMuted },
  desc: { fontSize: 14, lineHeight: 21, color: theme.colors.navyMuted, marginTop: 10 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: theme.colors.navy, marginBottom: 8 },
  packGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pack: { flex: 1, minWidth: '45%', minHeight: 52, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
  packActive: { borderColor: theme.colors.navy, borderWidth: 2 },
  packWeight: { fontSize: 14, fontWeight: '800', color: theme.colors.navy },
  packSub: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 2 },
  infoBox: { marginTop: 18, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
  infoRow: { flexDirection: 'row', gap: 12, padding: 12 },
  infoDivider: { borderTopWidth: 1, borderTopColor: theme.colors.border },
  infoTitle: { fontSize: 13, fontWeight: '800', color: theme.colors.navy },
  infoText: { fontSize: 13, color: theme.colors.navyMuted, marginTop: 2 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 14 },
  fact: { width: '50%', paddingVertical: 8, paddingRight: 8, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  factKey: { fontSize: 12, color: theme.colors.textSecondary },
  factVal: { fontSize: 14, fontWeight: '800', color: theme.colors.navy },
  buyBar: { position: 'absolute', left: 12, right: 12, bottom: 12, borderRadius: 18, flexDirection: 'row', gap: 10, padding: 10, backgroundColor: '#141312', ...theme.shadow.level4 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', backgroundColor: 'rgba(255,255,255,0.08)' },
  stepBtn: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  stepQty: { minWidth: 24, textAlign: 'center', fontSize: 15, fontWeight: '800', color: '#ffffff' },
  addBtn: { flex: 1, minHeight: 48, borderRadius: 12, backgroundColor: theme.colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  addText: { color: '#ffffff', fontSize: 14, fontWeight: '800' },
});
