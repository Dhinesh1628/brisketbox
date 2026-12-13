import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Modal, ScrollView, Linking, Animated, Easing, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, User as UserIcon, ShoppingBag, Wallet, Users, Truck, MessageCircle, Phone, LogIn, LogOut, ChevronRight } from 'lucide-react-native';
import { theme } from '../theme';
import Logo from './Logo';
import { ConfirmDialog } from './ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { PAGES, SITE_URL, SUPPORT_PHONE, SUPPORT_PHONE_DISPLAY, LEGAL_NAME, GSTIN } from '../config/support';

export type MenuTarget = 'home' | 'cart' | 'track' | 'vault' | 'chat' | 'account' | 'profile' | 'group';

interface Props {
  visible: boolean;
  onClose: () => void;
  onGo: (target: MenuTarget) => void;
  onCategory: (name: string) => void;
  onLogin: () => void;
}

// Menu label -> catalogue category (same six as the website's category bar)
const CATEGORIES: [string, string, string][] = [
  ['🍗', 'Chicken', 'Chicken'],
  ['🍖', 'Mutton', 'Mutton'],
  ['🐟', 'Seafood', 'Seafood'],
  ['🥚', 'Eggs', 'Eggs'],
  ['🧺', 'Ready to Cook', 'Ready to Cook'],
  ['🎁', 'Combos', 'Combos'],
];

const web = (path: string) => Linking.openURL(`${SITE_URL}${path}`).catch(() => {});

const Row = ({ icon, label, hint, onPress }: { icon: React.ReactNode; label: string; hint?: string; onPress: () => void }) => (
  <Pressable style={styles.row} onPress={onPress} accessibilityRole="button">
    <View style={styles.rowIcon}>{icon}</View>
    <View style={{ flex: 1 }}>
      <Text style={styles.rowLabel}>{label}</Text>
      {!!hint && <Text style={styles.rowHint}>{hint}</Text>}
    </View>
    <ChevronRight size={16} color={theme.colors.textMuted} />
  </Pressable>
);

// The app's menu: account details, shortcuts, categories, support and policies, like the website's header menu and footer.
export const MenuSheet: React.FC<Props> = ({ visible, onClose, onGo, onCategory, onLogin }) => {
  const { user, logout } = useAuth();
  const { totalItemCount } = useCart();
  const go = (t: MenuTarget) => { onClose(); onGo(t); };
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  // The menu slides in from the left edge and back out to the left, with the dimmed backdrop fading.
  const { width } = useWindowDimensions();
  const panelWidth = Math.min(width * 0.84, 360);
  const [progress] = useState(() => new Animated.Value(0));
  // Stay on screen while the closing slide plays, then unmount.
  const [prevVisible, setPrevVisible] = useState(visible);
  const [closing, setClosing] = useState(false);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    setClosing(!visible);
  }
  useEffect(() => {
    Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: visible ? 260 : 200,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !visible) setClosing(false);
    });
  }, [visible, progress]);
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [-panelWidth, 0] });

  return (
    <Modal visible={visible || closing} animationType="none" transparent onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.dim, { opacity: progress }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close menu" />
        </Animated.View>
        <Animated.View style={{ width: panelWidth, height: '100%', transform: [{ translateX }] }}>
        <SafeAreaView style={styles.sheet} edges={['top', 'bottom', 'left']}>
          <View style={styles.top}>
            <Logo width={160} />
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close menu"><X size={22} color={theme.colors.navy} /></Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
            {user ? (
              <View style={styles.account}>
                <View style={styles.avatar}><Text style={styles.avatarText}>{(user.name || 'U')[0].toUpperCase()}</Text></View>
                <Text style={styles.name} numberOfLines={1}>{user.name}</Text>
                <Text style={styles.email} numberOfLines={1}>{user.email}</Text>
                <View style={styles.badges}>
                  {user.authProvider === 'google' && <Text style={styles.verified}>✓ Verified with Google</Text>}
                  <Text style={styles.role}>Role: {user.role}</Text>
                </View>
                <Pressable style={styles.walletChip} onPress={() => go('vault')}>
                  <Wallet size={16} color="#047857" />
                  <Text style={styles.walletText}>BrisketBox Wallet: ₹{Number(user.walletBalance || 0)}</Text>
                  <Text style={styles.walletSub}>Store Credit</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.account}>
                <Text style={styles.name}>Welcome to BrisketBox</Text>
                <Text style={styles.email}>Login to order, pay and track your deliveries.</Text>
                <Pressable style={styles.loginBtn} onPress={() => { onClose(); onLogin(); }}>
                  <LogIn size={16} color="#ffffff" /><Text style={styles.loginText}>Login or sign up</Text>
                </Pressable>
              </View>
            )}

            <Text style={styles.section}>Your account</Text>
            <Row icon={<UserIcon size={18} color={theme.colors.navy} />} label="Profile" hint="Your name, mobile, city and address" onPress={() => go('profile')} />
            <Row icon={<ShoppingBag size={18} color={theme.colors.navy} />} label="Your orders" hint="Past and current orders" onPress={() => go('account')} />
            <Row icon={<Truck size={18} color={theme.colors.navy} />} label="Order & temperature status" hint="Track your delivery" onPress={() => go('track')} />
            <Row icon={<Wallet size={18} color={theme.colors.navy} />} label="BrisketBox Vault Wallet" onPress={() => go('vault')} />
            <Row icon={<Users size={18} color={theme.colors.navy} />} label="Order with your building" hint="Group order: one rider, lower fee" onPress={() => go('group')} />
            <Row icon={<ShoppingBag size={18} color={theme.colors.primary} />} label={`Cart${totalItemCount ? ` (${totalItemCount})` : ''}`} onPress={() => go('cart')} />

            <Text style={styles.section}>Categories</Text>
            <View style={styles.cats}>
              {CATEGORIES.map(([, label, cat]) => (
                <Pressable key={label} style={styles.cat} onPress={() => { onClose(); onCategory(cat); }}>
                  <Text style={styles.catLabel}>{label}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.section}>Help</Text>
            <Row icon={<Phone size={18} color={theme.colors.navy} />} label={`Support: ${SUPPORT_PHONE_DISPLAY}`} onPress={() => Linking.openURL(`tel:${SUPPORT_PHONE}`)} />
            <Row icon={<MessageCircle size={18} color={theme.colors.navy} />} label="Chat & Support" hint="Ask about your order or the menu" onPress={() => go('chat')} />

            <Text style={styles.section}>BrisketBox</Text>
            <Text style={styles.link} onPress={() => web(PAGES.about)}>About us</Text>
            <Text style={styles.link} onPress={() => web(PAGES.contact)}>Contact</Text>
            <Text style={styles.section}>Policies</Text>
            <Text style={styles.link} onPress={() => web(PAGES.delivery)}>Delivery information</Text>
            <Text style={styles.link} onPress={() => web(PAGES.refund)}>Refunds and cancellation</Text>
            <Text style={styles.link} onPress={() => web(PAGES.terms)}>Terms and conditions</Text>
            <Text style={styles.link} onPress={() => web(PAGES.privacy)}>Privacy policy</Text>
            <Text style={styles.link} onPress={() => web(PAGES.rider)}>Ride with us</Text>
            <Text style={styles.link} onPress={() => web(PAGES.partner)}>Butcher partners</Text>

            {user && (
              <Pressable style={styles.signOut} onPress={() => setConfirmSignOut(true)}>
                <LogOut size={16} color="#b91c1c" /><Text style={styles.signOutText}>Sign Out</Text>
              </Pressable>
            )}
            <Text style={styles.legal}>© 2026 BrisketBox. Operated by {LEGAL_NAME}. · GSTIN: {GSTIN}</Text>
          </ScrollView>
        </SafeAreaView>
        </Animated.View>
      </View>
      <ConfirmDialog
        visible={confirmSignOut}
        title="Sign out?"
        message="You will need to log in again to order, track deliveries or use your wallet."
        confirmLabel="Sign out"
        destructive
        onCancel={() => setConfirmSignOut(false)}
        onConfirm={() => { setConfirmSignOut(false); onClose(); logout(); }}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, flexDirection: 'row' },
  dim: { backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { flex: 1, backgroundColor: theme.colors.surface },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 52, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  account: { margin: 16, padding: 16, borderRadius: 16, backgroundColor: theme.colors.surfaceSubtle, gap: 4 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  avatarText: { color: '#ffffff', fontSize: 20, fontWeight: '900' },
  name: { fontSize: 17, fontWeight: '900', color: theme.colors.navy },
  email: { fontSize: 12, color: theme.colors.textSecondary },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  verified: { fontSize: 11, fontWeight: '800', color: theme.colors.emerald, backgroundColor: theme.colors.emeraldLight, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  role: { fontSize: 11, fontWeight: '700', color: theme.colors.navyMuted, backgroundColor: theme.colors.surface, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden', textTransform: 'capitalize' },
  walletChip: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.colors.emeraldLight, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(13, 148, 136, 0.25)' },
  walletText: { flex: 1, fontSize: 13, fontWeight: '800', color: theme.colors.emerald },
  walletSub: { fontSize: 11, color: theme.colors.textSecondary },
  loginBtn: { marginTop: 10, height: 46, borderRadius: 12, backgroundColor: theme.colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  loginText: { color: '#ffffff', fontWeight: '800', fontSize: 14 },
  section: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', color: theme.colors.textSecondary, paddingHorizontal: 16, marginTop: 16, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 52 },
  rowIcon: { width: 32, height: 32, borderRadius: 8, backgroundColor: theme.colors.surfaceSubtle, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { fontSize: 14, fontWeight: '700', color: theme.colors.navy },
  rowHint: { fontSize: 11, color: theme.colors.textSecondary, marginTop: 1 },
  cats: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, gap: 8 },
  cat: { width: '30%', flexGrow: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, gap: 4 },
  catEmoji: { fontSize: 22 },
  catLabel: { fontSize: 12, fontWeight: '700', color: theme.colors.navy, textAlign: 'center' },
  link: { fontSize: 14, color: theme.colors.navyMuted, paddingHorizontal: 16, paddingVertical: 10 },
  signOut: { margin: 16, height: 46, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  signOutText: { color: '#b91c1c', fontWeight: '800', fontSize: 14 },
  legal: { fontSize: 10, color: theme.colors.textMuted, paddingHorizontal: 16, lineHeight: 15 },
});
