import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { CheckCircle2, ImagePlus, X } from 'lucide-react-native';
import { BottomSheet } from './BottomSheet';
import { Banner, Button, Field } from './account/ui';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { haptics } from '../hooks/useHaptics';
import { track } from '../services/analytics';
import { ob, font } from '../config/onboardingTheme';

const CATEGORIES = ['Order issue', 'Delivery issue', 'Product quality', 'Payment issue', 'Wallet issue', 'Other'];
const CONTACT: (readonly [string, string])[] = [['phone', 'Phone call'], ['whatsapp', 'WhatsApp'], ['email', 'Email']];
const MAX_SOURCE_BYTES = 15 * 1024 * 1024;
const MAX_DATA_URI = 900_000; // the server's limit

function Chips({ options, value, onChange }: { options: (readonly [string, string])[]; value: string; onChange: (v: string) => void }) {
  return (
    <View style={styles.chips}>
      {options.map(([id, label]) => (
        <Pressable key={id} onPress={() => onChange(id)} style={[styles.chip, value === id && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: value === id }}>
          <Text style={[styles.chipText, value === id && { color: '#ffffff' }]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

interface Props {
  /** Pre-selects the order the customer asked for help with. */
  orderNumber?: string;
  /** The customer's recent orders, to choose a related one from. */
  orders?: any[];
  onClose: () => void;
  onCreated?: () => void;
}

export function TicketSheet({ orderNumber, orders = [], onClose, onCreated }: Props) {
  const { user } = useAuth();
  const [category, setCategory] = useState(orderNumber ? CATEGORIES[0] : '');
  const [order, setOrder] = useState(orderNumber || '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [photo, setPhoto] = useState<{ uri: string; data: string } | null>(null);
  const [preferred, setPreferred] = useState('phone');
  const [phone, setPhone] = useState(user?.phone || '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attaching, setAttaching] = useState(false);
  const [ticketId, setTicketId] = useState<string | null>(null);

  const numbers = Array.from(new Set([orderNumber, ...orders.map((o) => o.orderNumber || o.id)].filter(Boolean) as string[])).slice(0, 6);
  const orderOptions: (readonly [string, string])[] = [['', 'None'], ...numbers.map((n) => [n, `#${n}`] as const)];

  const addPhoto = async () => {
    setError(null);
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (picked.canceled) return;
      const asset = picked.assets[0];
      if (asset.mimeType && !/^image\//.test(asset.mimeType)) return setError('Choose a photo (JPEG, PNG or HEIC).');
      if (asset.fileSize && asset.fileSize > MAX_SOURCE_BYTES) return setError('That photo is over 15 MB. Choose a smaller one.');
      setAttaching(true);
      // Resized and saved as JPEG, so large phone photos upload quickly.
      const context = ImageManipulator.manipulate(asset.uri);
      if (asset.width > 1280) context.resize({ width: 1280 });
      const saved = await (await context.renderAsync()).saveAsync({ base64: true, compress: 0.6, format: SaveFormat.JPEG });
      const data = `data:image/jpeg;base64,${saved.base64}`;
      if (!saved.base64 || data.length > MAX_DATA_URI) return setError('That photo is too large. Choose a smaller one.');
      setPhoto({ uri: saved.uri, data });
    } catch {
      setError('Could not read that photo. Try another one.');
    } finally {
      setAttaching(false);
    }
  };

  const send = async () => {
    if (!category) return setError('Choose an issue category.');
    if (subject.trim().length < 3) return setError('Add a short subject.');
    if (message.trim().length < 10) return setError('Tell us a little more about the problem.');
    if (!/^[6-9][0-9]{9}$/.test(phone.replace(/\D/g, '').slice(-10))) return setError('Enter a 10-digit mobile number so we can reach you.');
    if (preferred === 'email' && !user?.email) return setError('Your account has no email. Choose phone or WhatsApp.');
    setBusy(true);
    setError(null);
    try {
      const res = await api.createTicket({
        name: user?.name || 'Customer', email: user?.email, phone: phone.trim(), category, subject: subject.trim(),
        message: message.trim(), orderId: order || undefined, preferredContact: preferred, image: photo?.data,
      });
      if (!res?.ticketId) throw new Error('Your ticket could not be saved. Please try again.');
      haptics.paymentSuccess();
      track('contact');
      setTicketId(res.ticketId);
      onCreated?.();
    } catch (e: any) {
      setError(e?.message || 'Could not send. Please try again, or call support.');
    } finally {
      setBusy(false);
    }
  };

  const clear = (set: (v: string) => void) => (v: string) => { set(v); setError(null); };

  return (
    <BottomSheet title={ticketId ? 'Ticket raised' : 'Raise a ticket'} onClose={onClose}>
      {ticketId ? (
        <View style={styles.done} accessibilityLiveRegion="polite">
          <CheckCircle2 size={48} color={ob.ok} />
          <Text style={styles.hint}>Your ticket number</Text>
          <Text style={styles.number} selectable>{ticketId}</Text>
          <Text style={[styles.hint, { textAlign: 'center' }]}>Status: Open. Our team will get back to you within 4 hours.</Text>
          <Button label="Done" onPress={onClose} style={{ alignSelf: 'stretch' }} />
        </View>
      ) : (
        <>
          <Text style={styles.label}>Issue category</Text>
          <Chips options={CATEGORIES.map((c) => [c, c] as const)} value={category} onChange={clear(setCategory)} />
          {orderOptions.length > 1 && (
            <>
              <Text style={styles.label}>Related order (optional)</Text>
              <Chips options={orderOptions} value={order} onChange={setOrder} />
            </>
          )}
          <Field label="Subject" value={subject} onChangeText={clear(setSubject)} maxLength={120} placeholder="For example: wrong cut delivered" />
          <Field label="Describe your issue" value={message} onChangeText={clear(setMessage)} multiline maxLength={2000} placeholder="What happened?" />
          {photo ? (
            <View style={styles.photoRow}>
              <Image source={{ uri: photo.uri }} style={styles.thumb} accessibilityLabel="Attached photo" />
              <Text style={[styles.hint, { flex: 1 }]}>Photo attached</Text>
              <Pressable onPress={() => setPhoto(null)} style={styles.remove} accessibilityRole="button" accessibilityLabel="Remove photo">
                <X size={18} color={ob.text} />
              </Pressable>
            </View>
          ) : (
            <Pressable onPress={addPhoto} disabled={attaching} style={styles.attach} accessibilityRole="button">
              <ImagePlus size={18} color={ob.text} />
              <Text style={styles.chipText}>{attaching ? 'Adding photo…' : 'Add a photo (optional)'}</Text>
            </Pressable>
          )}
          <Text style={styles.label}>How should we reply?</Text>
          <Chips options={CONTACT} value={preferred} onChange={clear(setPreferred)} />
          <Field label="Mobile number" value={phone} onChangeText={clear(setPhone)} keyboardType="phone-pad" placeholder="10-digit mobile number" />
          {!!error && <Banner tone="error" text={error} />}
          <Button label="Submit ticket" onPress={send} busy={busy} />
        </>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontFamily: font.semibold, color: ob.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 12, backgroundColor: ob.surface, justifyContent: 'center' },
  chipOn: { backgroundColor: ob.red },
  chipText: { fontSize: 13, fontFamily: font.semibold, color: ob.text },
  attach: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: ob.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 56, height: 56, borderRadius: 12, backgroundColor: ob.surface },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  done: { alignItems: 'center', gap: 8 },
  hint: { fontSize: 13, lineHeight: 19, fontFamily: font.regular, color: ob.muted },
  number: { fontSize: 22, lineHeight: 30, fontFamily: font.extrabold, color: ob.text, letterSpacing: 1 },
});
