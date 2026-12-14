import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CheckCircle2 } from 'lucide-react-native';
import { BottomSheet } from './BottomSheet';
import { Banner, Button, Field } from './account/ui';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { haptics } from '../hooks/useHaptics';
import { ob, font } from '../config/onboardingTheme';

const TOPICS = ['Order problem', 'Delivery', 'Payment or refund', 'Cold box return', 'Something else'];

/** Raise a support ticket, about one order when `orderNumber` is given. */
export function TicketSheet({ orderNumber, onClose }: { orderNumber?: string; onClose: () => void }) {
  const { user } = useAuth();
  const [topic, setTopic] = useState(orderNumber ? TOPICS[0] : TOPICS[TOPICS.length - 1]);
  const [phone, setPhone] = useState(user?.phone || '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ticketId, setTicketId] = useState<string | null>(null);

  const send = async () => {
    if (!/^[6-9][0-9]{9}$/.test(phone.replace(/\D/g, '').slice(-10))) return setError('Enter a 10-digit mobile number so we can reach you.');
    if (message.trim().length < 10) return setError('Tell us a little more about the problem.');
    setBusy(true);
    setError(null);
    try {
      const res = await api.createTicket({ name: user?.name || 'Customer', email: user?.email, phone: phone.trim(), category: topic, orderId: orderNumber, message: message.trim() });
      if (!res?.ticketId) throw new Error('Your ticket could not be saved. Please try again.');
      haptics.paymentSuccess();
      setTicketId(res.ticketId);
    } catch (e: any) {
      setError(e?.message || 'Could not send. Please try again, or call support.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet title={ticketId ? 'Ticket raised' : 'Raise a ticket'} onClose={onClose}>
      {ticketId ? (
        <View style={styles.done} accessibilityLiveRegion="polite">
          <CheckCircle2 size={48} color={ob.ok} />
          <Text style={styles.label}>Your ticket number</Text>
          <Text style={styles.number} selectable>{ticketId}</Text>
          <Text style={styles.text}>Keep this number. Our team will get back to you within 4 hours.</Text>
          <Button label="Done" onPress={onClose} style={{ alignSelf: 'stretch' }} />
        </View>
      ) : (
        <>
          {!!orderNumber && <Text style={styles.order}>About order #{orderNumber}</Text>}
          <View style={styles.topics}>
            {TOPICS.map((t) => (
              <Pressable key={t} onPress={() => setTopic(t)} style={[styles.chip, topic === t && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: topic === t }}>
                <Text style={[styles.chipText, topic === t && { color: '#ffffff' }]}>{t}</Text>
              </Pressable>
            ))}
          </View>
          <Field label="Mobile number" value={phone} onChangeText={(v) => { setPhone(v); setError(null); }} keyboardType="phone-pad" placeholder="10-digit mobile number" />
          <Field label="What happened?" value={message} onChangeText={(v) => { setMessage(v); setError(null); }} multiline maxLength={2000} placeholder="Describe the problem" />
          {!!error && <Banner tone="error" text={error} />}
          <Button label="Submit ticket" onPress={send} busy={busy} />
        </>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  order: { fontSize: 13, fontFamily: font.semibold, color: ob.muted },
  topics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, backgroundColor: ob.surface, justifyContent: 'center' },
  chipOn: { backgroundColor: ob.red },
  chipText: { fontSize: 13, fontFamily: font.semibold, color: ob.text },
  done: { alignItems: 'center', gap: 8 },
  label: { fontSize: 13, fontFamily: font.regular, color: ob.muted },
  number: { fontSize: 22, lineHeight: 30, fontFamily: font.extrabold, color: ob.text, letterSpacing: 1 },
  text: { fontSize: 13, lineHeight: 19, fontFamily: font.regular, color: ob.muted, textAlign: 'center', marginBottom: 8 },
});
