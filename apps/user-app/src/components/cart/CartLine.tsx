import React, { useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Minus, Plus, Trash2 } from 'lucide-react-native';
import type { CartItem } from '@brisketbox/shared';
import { assetUrl } from '../../config';
import { font, ob } from '../../config/onboardingTheme';
import { haptics } from '../../hooks';
import { nativeDriver, useReducedMotion } from '../Motion';
import { Pulse, rupees } from './ui';

export function CartLine({ item, max, onChange, onRemove }: {
  item: CartItem; max: number; onChange: (delta: number) => void; onRemove: () => void;
}) {
  const still = useReducedMotion();
  const [presence] = useState(() => new Animated.Value(1));
  const price = item.unitPrice || item.product.price;
  const name = item.product.name;
  const soldOut = item.product.inStock === false || max <= 0;
  const tooMany = !soldOut && item.quantity > max;

  const remove = () => {
    haptics.buttonPress();
    if (still) return onRemove();
    Animated.timing(presence, { toValue: 0, duration: 180, useNativeDriver: nativeDriver }).start(onRemove);
  };

  return (
    <Animated.View style={[styles.line, { opacity: presence, transform: [{ translateX: presence.interpolate({ inputRange: [0, 1], outputRange: [-40, 0] }) }] }]}>
      <Image source={{ uri: assetUrl(item.product.imageUrl || item.product.image) }} style={styles.image} resizeMode="cover" accessible={false} />
      <View style={styles.body}>
        <View style={styles.top}>
          <Text style={styles.name} numberOfLines={2}>{name}</Text>
          <Pressable onPress={remove} style={styles.remove} accessibilityRole="button" accessibilityLabel={`Remove ${name}`}>
            <Trash2 size={17} color={ob.muted} />
          </Pressable>
        </View>
        <Text style={styles.meta} numberOfLines={2}>{[item.selectedWeight, item.selectedCutStyle].filter(Boolean).join(' · ')}</Text>
        <View style={styles.bottom}>
          <View>
            <Pulse style={styles.price}>{rupees(price * item.quantity)}</Pulse>
            {item.quantity > 1 && <Text style={styles.each}>{rupees(price)} each</Text>}
          </View>
          <View style={styles.stepper}>
            <Pressable
              onPress={() => { if (item.quantity === 1) remove(); else { haptics.buttonPress(); onChange(-1); } }}
              style={({ pressed }) => [styles.step, pressed && styles.stepPressed]}
              accessibilityRole="button"
              accessibilityLabel={`Decrease quantity of ${name}`}
            >
              <Minus size={16} color={ob.redText} strokeWidth={2.5} />
            </Pressable>
            <Text style={styles.qty} accessibilityLiveRegion="polite" accessibilityLabel={`Quantity ${item.quantity}`}>{item.quantity}</Text>
            <Pressable
              onPress={() => { haptics.buttonPress(); onChange(1); }}
              disabled={item.quantity >= max}
              style={({ pressed }) => [styles.step, pressed && styles.stepPressed, item.quantity >= max && styles.stepOff]}
              accessibilityRole="button"
              accessibilityLabel={`Increase quantity of ${name}`}
              accessibilityState={{ disabled: item.quantity >= max }}
            >
              <Plus size={16} color={ob.redText} strokeWidth={2.5} />
            </Pressable>
          </View>
        </View>
        {soldOut && <Text style={styles.warn}>Sold out. Remove it to check out.</Text>}
        {tooMany && <Text style={styles.warn}>Only {max} left. Lower the quantity to check out.</Text>}
        {!soldOut && !tooMany && item.quantity >= max && <Text style={styles.note}>That&apos;s the most you can order.</Text>}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', gap: 12, backgroundColor: ob.bg, borderRadius: 16, borderWidth: 1, borderColor: ob.border, padding: 12 },
  image: { width: 76, height: 76, borderRadius: 12, backgroundColor: ob.surface },
  body: { flex: 1, minWidth: 0, gap: 4 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  name: { flex: 1, fontFamily: font.bold, fontSize: 14, lineHeight: 19, color: ob.text },
  remove: { width: 44, height: 36, marginTop: -8, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  meta: { fontFamily: font.regular, fontSize: 12, color: ob.muted },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  price: { fontFamily: font.extrabold, fontSize: 16, color: ob.text },
  each: { fontFamily: font.regular, fontSize: 11, color: ob.muted },
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: ob.border, borderRadius: 12 },
  step: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  stepPressed: { backgroundColor: '#FDECF0', borderRadius: 11, transform: [{ scale: 0.9 }] },
  stepOff: { opacity: 0.3 },
  qty: { minWidth: 26, textAlign: 'center', fontFamily: font.bold, fontSize: 14, color: ob.text },
  warn: { fontFamily: font.semibold, fontSize: 12, color: ob.error },
  note: { fontFamily: font.regular, fontSize: 11, color: ob.muted },
});
