import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { BottomSheet } from './BottomSheet';
import { StarRow } from './StarRow';
import { Banner, Button, Field } from './account/ui';
import { api } from '../services/api';
import { ob, font } from '../config/onboardingTheme';

/** General feedback about BrisketBox. It reaches the same list as the website's "Give feedback". */
export function FeedbackSheet({ onClose }: { onClose: () => void }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (!rating) return setError('Choose a rating from 1 to 5.');
    setBusy(true);
    setError('');
    try {
      await api.sendFeedback(rating, comment.trim(), '/app');
      setSent(true);
    } catch (err: any) {
      setError(err.message || 'Could not send your feedback. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet title="Give feedback" onClose={onClose}>
      {sent ? (
        <>
          <Text style={styles.thanks}>Thank you</Text>
          <Text style={styles.sub}>Your feedback has reached our team.</Text>
          <Button label="Close" onPress={onClose} />
        </>
      ) : (
        <>
          <Text style={styles.sub}>How is your experience with BrisketBox? For a problem with an order, use Help on the order instead.</Text>
          <StarRow label="Your rating" value={rating} onChange={setRating} />
          <Field label="Comment (optional)" value={comment} onChangeText={setComment} maxLength={1000} multiline />
          {!!error && <Banner tone="error" text={error} />}
          <Button label="Send feedback" onPress={submit} busy={busy} />
        </>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  thanks: { fontSize: 16, fontFamily: font.bold, color: ob.text },
  sub: { fontSize: 13, lineHeight: 19, fontFamily: font.regular, color: ob.muted },
});
