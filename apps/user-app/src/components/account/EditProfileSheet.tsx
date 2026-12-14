import React, { useState } from 'react';
import { View } from 'react-native';
import type { User } from '@brisketbox/shared';
import { BottomSheet } from '../BottomSheet';
import { Banner, Button, Field } from './ui';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

export type ProfileField = 'name' | 'phone' | 'city' | 'address';

export function EditProfileSheet({ user, focus, onClose, onSaved }: { user: User; focus: ProfileField; onClose: () => void; onSaved: () => void }) {
  const { refreshUser } = useAuth();
  const [form, setForm] = useState({ name: user.name || '', phone: user.phone || '', city: user.city || '', address: user.address || '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: ProfileField) => (value: string) => { setForm((f) => ({ ...f, [key]: value })); setError(null); };

  const save = async () => {
    const next = { name: form.name.trim(), phone: form.phone.trim(), city: form.city.trim(), address: form.address.trim() };
    if (next.name.length < 2) return setError('Please enter your full name.');
    if (next.phone && next.phone !== (user.phone || '') && !/^[6-9][0-9]{9}$/.test(next.phone.replace(/\D/g, '').slice(-10))) {
      return setError('Enter a valid 10-digit Indian mobile number.');
    }
    // The server ignores empty values, so say so instead of reporting a change that did not happen.
    const cleared = (['phone', 'city', 'address'] as const).find((k) => user[k] && !next[k]);
    if (cleared) return setError(`Your ${cleared === 'phone' ? 'mobile number' : cleared} can be changed but not removed.`);
    setBusy(true);
    try {
      await api.updateProfile(next);
      await refreshUser();
      onSaved();
    } catch (e: any) {
      setError(e?.message || 'Could not save. Please try again.');
      setBusy(false);
    }
  };

  return (
    <BottomSheet title="Edit profile" onClose={onClose}>
      <Field label="Full name" value={form.name} onChangeText={set('name')} autoFocus={focus === 'name'} autoComplete="name" />
      <Field label="Email address" value={user.email} editable={false} note="Your email is your sign-in and cannot be changed here." />
      <Field label="Mobile number" value={form.phone} onChangeText={set('phone')} autoFocus={focus === 'phone'} keyboardType="phone-pad" placeholder="10-digit mobile number" />
      <Field label="City" value={form.city} onChangeText={set('city')} autoFocus={focus === 'city'} placeholder="Your city" />
      <Field label="Address" value={form.address} onChangeText={set('address')} autoFocus={focus === 'address'} multiline placeholder="Flat, building and street" />
      {!!error && <Banner tone="error" text={error} />}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button label="Cancel" kind="ghost" onPress={onClose} style={{ flex: 1 }} />
        <Button label="Save changes" onPress={save} busy={busy} style={{ flex: 2 }} />
      </View>
    </BottomSheet>
  );
}
