import React, { useState } from 'react';
import { Text, StyleSheet } from 'react-native';
import { BottomSheet } from './BottomSheet';
import { StarRow } from './StarRow';
import { Banner, Button, Field } from './account/ui';
import { api } from '../services/api';
import { ob, font } from '../config/onboardingTheme';

/** Whether this order can still be rated: delivered, someone delivered it, and not rated yet. */
export const canRate = (o: any) =>
  ['DELIVERED', 'COMPLETED', 'COOLER_RETURNED'].includes(String(o?.lifecycleStatus || o?.orderStatus || '').toUpperCase()) &&
  !o?.customerRating && Boolean(o?.riderId || o?.partnerId);

/** After delivery: stars for the rider and the shop, and an optional note. Same rules as the website. */
export function RateDeliverySheet({ order, onClose, onDone }: { order: any; onClose: () => void; onDone: (order: any) => void }) {
  const [rider, setRider] = useState(0);
  const [shop, setShop] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (!rider && !shop) return setError('Tap the stars to rate.');
    setBusy(true);
    setError('');
    try {
      const res = await api.rateOrder(order.id, {
        ...(rider ? { riderRating: rider } : {}),
        ...(shop ? { shopRating: shop } : {}),
        ...(comment.trim() ? { comment: comment.trim() } : {}),
      });
      onDone(res.order);
    } catch (err: any) {
      setError(err.message || 'Could not save your rating.');
      setBusy(false);
    }
  };

  return (
    <BottomSheet title="Rate your delivery" onClose={onClose}>
      <Text style={styles.sub}>Your rating helps riders and butchers improve.</Text>
      {!!order.riderId && <StarRow label={`Rider${order.riderFullName ? ` (${order.riderFullName})` : ''}`} value={rider} onChange={setRider} />}
      {!!order.partnerId && <StarRow label={`Butcher shop${order.partnerName ? ` (${order.partnerName})` : ''}`} value={shop} onChange={setShop} />}
      <Field label="Anything we should know? (optional)" value={comment} onChangeText={setComment} maxLength={500} multiline />
      {!!error && <Banner tone="error" text={error} />}
      <Button label="Submit rating" onPress={submit} busy={busy} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sub: { fontSize: 13, lineHeight: 19, fontFamily: font.regular, color: ob.muted },
});
