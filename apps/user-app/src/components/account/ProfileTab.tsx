import React, { useRef, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { BadgeCheck, MapPin, Package, Pencil, Wallet, type LucideIcon } from 'lucide-react-native';
import type { User } from '@brisketbox/shared';
import { Reveal } from '../Motion';
import { SavedAddresses } from '../SavedAddresses';
import { EditProfileSheet, type ProfileField } from './EditProfileSheet';
import { Banner, Button, Group, press, ui } from './ui';
import { useAuth } from '../../context/AuthContext';
import { ob, font } from '../../config/onboardingTheme';

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || '?';

function ActionCard({ label, icon: Icon, onPress }: { label: string; icon: LucideIcon; onPress: () => void }) {
  return (
    <Pressable style={(s) => [styles.action, press(s)]} onPress={onPress} accessibilityRole="button">
      <Icon size={22} color={ob.red} strokeWidth={1.8} />
      <Text style={styles.actionText} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}

interface Props {
  user: User;
  onOrders: () => void;
  onWallet: () => void;
  onLogout: () => void;
  /** Open already scrolled to the saved addresses. */
  showAddresses?: boolean;
}

export function ProfileTab({ user, onOrders, onWallet, onLogout, showAddresses }: Props) {
  const { refreshUser } = useAuth();
  const [editing, setEditing] = useState<ProfileField | null>(null);
  const [saved, setSaved] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const addressY = useRef(0);

  // Only what the account really says: the Google wording needs both a Google sign-in and a verified email.
  const verified = user.emailVerified ? (user.authProvider === 'google' ? 'Verified with Google' : 'Email verified') : null;

  const rows: { key: ProfileField | 'email'; label: string; value?: string; add?: string }[] = [
    { key: 'name', label: 'Full name', value: user.name, add: 'Add your name' },
    { key: 'email', label: 'Email address', value: user.email },
    { key: 'phone', label: 'Mobile number', value: user.phone, add: 'Add mobile number' },
    { key: 'city', label: 'City', value: user.city, add: 'Add city' },
    { key: 'address', label: 'Address', value: user.address, add: 'Add address' },
  ];

  return (
    <ScrollView
      ref={scroll}
      contentContainerStyle={styles.scroll}
      refreshControl={<RefreshControl refreshing={refreshing} colors={[ob.red]} onRefresh={async () => { setRefreshing(true); await refreshUser(); setRefreshing(false); }} />}
    >
      {saved && <Banner tone="ok" text="Your profile has been updated." />}

      <Reveal delay={0} duration={200}>
        <View style={styles.summary}>
          {user.avatar ? (
            <Image source={{ uri: user.avatar }} style={styles.avatar} />
          ) : (
            <View style={styles.avatar}><Text style={styles.initials}>{initials(user.name || '')}</Text></View>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.name} numberOfLines={1}>{user.name}</Text>
            <Text style={styles.email} numberOfLines={1}>{user.email}</Text>
            {!!verified && (
              <View style={styles.verified}>
                <BadgeCheck size={14} color={ob.ok} />
                <Text style={styles.verifiedText}>{verified}</Text>
              </View>
            )}
          </View>
          <Pressable style={(s) => [styles.edit, press(s)]} onPress={() => { setSaved(false); setEditing('name'); }} accessibilityRole="button" accessibilityLabel="Edit profile">
            <Pencil size={18} color={ob.redText} />
          </Pressable>
        </View>
      </Reveal>

      <View style={styles.actions}>
        <ActionCard label="My Orders" icon={Package} onPress={onOrders} />
        <ActionCard label="My Wallet" icon={Wallet} onPress={onWallet} />
        <ActionCard label="Saved Addresses" icon={MapPin} onPress={() => scroll.current?.scrollTo({ y: addressY.current, animated: true })} />
      </View>

      <Group title="Personal information">
        {rows.map((r, i) => {
          const key = r.key;
          const edit = key === 'email' ? undefined : () => { setSaved(false); setEditing(key); };
          return (
            <Pressable key={key} style={[styles.info, i < rows.length - 1 && ui.divider]} onPress={edit} disabled={!edit} accessibilityRole={edit ? 'button' : undefined}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.infoLabel}>{r.label}</Text>
                <Text style={[styles.infoValue, !r.value && { color: ob.redText }]}>{r.value || r.add}</Text>
              </View>
              {key === 'email' && !!verified && <BadgeCheck size={18} color={ob.ok} accessibilityLabel={verified} />}
              {!!edit && <Pencil size={16} color={ob.muted} />}
            </Pressable>
          );
        })}
      </Group>

      <View onLayout={(e) => {
        addressY.current = e.nativeEvent.layout.y;
        if (showAddresses) scroll.current?.scrollTo({ y: e.nativeEvent.layout.y, animated: false });
      }}>
        <SavedAddresses />
      </View>

      <Button label="Log out" kind="ghost" onPress={onLogout} />
      <Text style={styles.slogan}>Freshness Sealed with Flavour.</Text>

      {editing && <EditProfileSheet user={user} focus={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setSaved(true); scroll.current?.scrollTo({ y: 0, animated: false }); }} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 16, paddingBottom: 96, width: '100%', maxWidth: ob.maxWidth, alignSelf: 'center' },
  summary: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, backgroundColor: ob.bg, borderRadius: 18, borderWidth: 1, borderColor: ob.border,
    boxShadow: '0px 2px 8px rgba(23,25,35,0.06)',
  },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: ob.red, alignItems: 'center', justifyContent: 'center' },
  initials: { fontSize: 20, fontFamily: font.bold, color: '#ffffff' },
  name: { fontSize: 17, lineHeight: 24, fontFamily: font.bold, color: ob.text },
  email: { fontSize: 13, lineHeight: 18, fontFamily: font.regular, color: ob.muted },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  verifiedText: { fontSize: 12, lineHeight: 16, fontFamily: font.semibold, color: ob.ok },
  edit: { width: 44, height: 44, borderRadius: 12, backgroundColor: ob.surface, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, height: 88, borderRadius: 14, backgroundColor: ob.surface, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 4 },
  actionText: { fontSize: 12, lineHeight: 16, fontFamily: font.semibold, color: ob.text, textAlign: 'center' },
  info: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8 },
  infoLabel: { fontSize: 12, lineHeight: 16, fontFamily: font.regular, color: ob.muted },
  infoValue: { fontSize: 14, lineHeight: 20, fontFamily: font.medium, color: ob.text },
  slogan: { textAlign: 'center', fontSize: 12, lineHeight: 16, fontFamily: font.semiboldItalic, color: ob.muted },
});
