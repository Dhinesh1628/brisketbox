import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CheckCircle2, ChevronDown, ChevronUp, Tag } from 'lucide-react-native';
import { font, ob } from '../../config/onboardingTheme';
import { useCart } from '../../context/CartContext';
import { haptics } from '../../hooks';
import { Reveal } from '../Motion';
import { Card, rupees } from './ui';

/** `discount` and `serverError` come from the server's check of this cart. */
export function CouponCard({ discount, serverError }: { discount: number; serverError: string | null }) {
  const { coupons, appliedCoupon, applyCoupon, removeCoupon, subtotal } = useCart();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const apply = (raw: string) => {
    const clean = raw.trim().toUpperCase();
    if (!clean) return setError('Enter a code first.');
    const coupon = coupons.find((c) => c.code === clean);
    if (!coupon) return setError(coupons.length ? `"${clean}" isn't a valid code.` : 'Offers could not be loaded. Try again shortly.');
    if (!applyCoupon(clean)) return setError(`Add ${rupees(coupon.minOrderValue - subtotal)} more to use ${clean}.`);
    haptics.buttonPress();
    setError(null);
    setCode('');
  };

  const applied = coupons.find((c) => c.code === appliedCoupon);
  const shortBy = applied ? applied.minOrderValue - subtotal : 0;
  const problem = shortBy > 0 ? `Add ${rupees(shortBy)} more to use this code.` : serverError;
  const remove = () => { removeCoupon(); setError(null); };

  return (
    <Card>
      <Pressable style={styles.header} onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityLabel="Have a promo code?" accessibilityState={{ expanded: open }}>
        <Tag size={18} color={ob.redText} />
        <Text style={styles.title}>Have a promo code?</Text>
        {open ? <ChevronUp size={18} color={ob.muted} /> : <ChevronDown size={18} color={ob.muted} />}
      </Pressable>

      {!!appliedCoupon && (
        <Reveal key={appliedCoupon} delay={0} fromScale={0.92}>
          <View style={[styles.applied, !!problem && styles.appliedBad]} accessibilityLiveRegion="polite">
            {!problem && <CheckCircle2 size={18} color={ob.ok} />}
            <View style={{ flex: 1 }}>
              <Text style={styles.code}>{appliedCoupon}</Text>
              <Text style={[styles.sub, !!problem && styles.error]}>{problem || (discount > 0 ? `You save ${rupees(discount)}` : 'Applied')}</Text>
            </View>
            <Pressable onPress={remove} style={styles.textBtn} accessibilityRole="button" accessibilityLabel={`Remove code ${appliedCoupon}`}>
              <Text style={styles.textBtnText}>Remove</Text>
            </Pressable>
          </View>
        </Reveal>
      )}

      {open && (
        <>
          <View style={styles.row}>
            <TextInput
              style={styles.input}
              value={code}
              onChangeText={(v) => { setCode(v); setError(null); }}
              onSubmitEditing={() => apply(code)}
              placeholder="Enter coupon code"
              placeholderTextColor={ob.muted}
              autoCapitalize="characters"
              autoCorrect={false}
              accessibilityLabel="Coupon code"
              maxLength={20}
            />
            <Pressable onPress={() => apply(code)} style={styles.apply} accessibilityRole="button" accessibilityLabel="Apply coupon code">
              <Text style={styles.applyText}>Apply</Text>
            </Pressable>
          </View>
          {!!error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
          {coupons.filter((c) => c.code !== appliedCoupon).map((c) => (
            <Pressable key={c.code} style={styles.offer} onPress={() => apply(c.code)} accessibilityRole="button" accessibilityLabel={`Apply ${c.code}. ${c.description}`}>
              <View style={{ flex: 1 }}>
                <Text style={styles.code}>{c.code}</Text>
                <Text style={styles.sub}>{c.description}</Text>
                {subtotal < c.minOrderValue && <Text style={styles.sub}>Add {rupees(c.minOrderValue - subtotal)} more to unlock.</Text>}
              </View>
              <Text style={[styles.textBtnText, subtotal < c.minOrderValue && { color: ob.muted }]}>Apply</Text>
            </Pressable>
          ))}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  title: { flex: 1, fontFamily: font.bold, fontSize: 15, color: ob.text },
  applied: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, padding: 10, backgroundColor: '#EAF6F0' },
  appliedBad: { backgroundColor: '#FDECEE' },
  row: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, minWidth: 0, minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: ob.border, paddingHorizontal: 12, fontFamily: font.medium, fontSize: 16, color: ob.text },
  apply: { minHeight: 46, paddingHorizontal: 18, borderRadius: 12, backgroundColor: ob.text, justifyContent: 'center' },
  applyText: { fontFamily: font.bold, fontSize: 13, color: '#FFFFFF' },
  offer: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, borderWidth: 1, borderStyle: 'dashed', borderColor: ob.border, borderRadius: 12, padding: 10 },
  code: { fontFamily: font.bold, fontSize: 13, color: ob.text },
  sub: { fontFamily: font.regular, fontSize: 12, color: ob.muted },
  error: { fontFamily: font.medium, fontSize: 12, color: ob.error },
  textBtn: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  textBtnText: { fontFamily: font.bold, fontSize: 13, color: ob.redText },
});
