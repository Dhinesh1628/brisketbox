import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Plus } from 'lucide-react-native';
import { getProductWeightOptions, type Product } from '@brisketbox/shared';
import { assetUrl } from '../../config';
import { font, ob } from '../../config/onboardingTheme';
import { useCart } from '../../context/CartContext';
import { haptics } from '../../hooks';
import { api } from '../../services/api';
import { rupees } from './ui';

/** In-stock products from the catalogue that are not in the cart yet. Shows nothing if it can't load. */
export function Recommended() {
  const { items, addItem } = useCart();
  const [products, setProducts] = useState<Product[]>([]);
  useEffect(() => {
    let live = true;
    api.getProducts()
      .then((list: Product[]) => { if (live && Array.isArray(list)) setProducts(list); })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  const inCart = new Set(items.map((i) => i.product.id));
  const picks = products.filter((p) => p.inStock !== false && p.stock !== 0 && !inCart.has(p.id)).slice(0, 8);
  if (!picks.length) return null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading} accessibilityRole="header">YOU MAY ALSO LIKE</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {picks.map((p) => {
          const pack = getProductWeightOptions(p)[0];
          return (
            <View key={p.id} style={styles.card}>
              <Image source={{ uri: assetUrl(p.imageUrl || p.image) }} style={styles.image} resizeMode="cover" accessible={false} />
              <Text style={styles.name} numberOfLines={2}>{p.name}</Text>
              <Text style={styles.weight}>{pack.weight}</Text>
              <View style={styles.bottom}>
                <Text style={styles.price}>{rupees(pack.price)}</Text>
                <Pressable
                  onPress={() => { haptics.buttonPress(); addItem(p, pack.weight, undefined, 1, pack.price, pack.mrp); }}
                  style={({ pressed }) => [styles.add, pressed && { transform: [{ scale: 0.9 }] }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${p.name}, ${pack.weight}`}
                >
                  <Plus size={18} color="#FFFFFF" strokeWidth={2.5} />
                </Pressable>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  heading: { fontFamily: font.bold, fontSize: 12, letterSpacing: 1.4, color: ob.muted },
  row: { gap: 10, paddingRight: 4 },
  card: { width: 148, borderRadius: 16, borderWidth: 1, borderColor: ob.border, backgroundColor: ob.bg, padding: 8, gap: 4 },
  image: { width: '100%', height: 100, borderRadius: 10, backgroundColor: ob.surface },
  name: { fontFamily: font.semibold, fontSize: 13, lineHeight: 17, minHeight: 34, color: ob.text },
  weight: { fontFamily: font.regular, fontSize: 11, color: ob.muted },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  price: { fontFamily: font.extrabold, fontSize: 14, color: ob.text },
  add: { width: 40, height: 40, borderRadius: 12, backgroundColor: ob.red, alignItems: 'center', justifyContent: 'center' },
});
