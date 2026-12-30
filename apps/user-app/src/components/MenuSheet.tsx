import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Image, StyleSheet, Pressable, Modal, ScrollView, Linking, Animated, Easing, useWindowDimensions, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import {
  X, User as UserIcon, ShoppingBag, ShoppingCart, Wallet, Users, Truck, MapPin, MessageCircle, Phone, LogIn, LogOut,
  ChevronRight, ChevronDown, BadgeCheck, LayoutGrid, Drumstick, Beef, Fish, Egg, CookingPot, Gift, Info, ArrowRight,
  Crown, MessageSquareHeart,
} from 'lucide-react-native';
import Logo from './Logo';
import { ConfirmDialog } from './ConfirmDialog';
import { Reveal, nativeDriver, useReducedMotion } from './Motion';
import { press } from './account/ui';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { api } from '../services/api';
import { PAGES, SITE_URL, SUPPORT_PHONE, SUPPORT_PHONE_DISPLAY, LEGAL_NAME, GSTIN } from '../config/support';
import { ob, font } from '../config/onboardingTheme';

export type MenuTarget = 'home' | 'cart' | 'orders' | 'track' | 'vault' | 'chat' | 'profile' | 'addresses' | 'group'
  | 'membership' | 'feedback' | 'blog' | 'careers' | 'partners' | 'testimonials';

interface Props {
  visible: boolean;
  /** The screen behind the menu, to highlight where the customer is. */
  current: string;
  /** Category selected on Home, or 'All'. */
  currentCategory: string;
  onClose: () => void;
  onGo: (target: MenuTarget) => void;
  onCategory: (name: string) => void;
  onLogin: () => void;
}

// The same six categories as the website's category bar.
const CATEGORIES = [
  { name: 'Chicken', icon: Drumstick },
  { name: 'Mutton', icon: Beef },
  { name: 'Seafood', icon: Fish },
  { name: 'Eggs', icon: Egg },
  { name: 'Ready to Cook', icon: CookingPot },
  { name: 'Combos', icon: Gift },
];

// Pages the team writes in the admin site editor, read inside the app.
const MORE: [string, MenuTarget][] = [
  ['Blog & Insights', 'blog'],
  ['Careers', 'careers'],
  ['Clients & Partners', 'partners'],
  ['Customer Reviews', 'testimonials'],
];

const ABOUT: [string, string][] = [
  ['About Us', PAGES.about],
  ['Contact', PAGES.contact],
  ['Delivery Information', PAGES.delivery],
  ['Refunds & Cancellation', PAGES.refund],
  ['Terms & Conditions', PAGES.terms],
  ['Privacy Policy', PAGES.privacy],
  ['Ride With Us', PAGES.rider],
  ['Butcher Partners', PAGES.partner],
];

const open = (url: string) => Linking.openURL(url).catch(() => {});

function Row({ icon: Icon, label, hint, active, indent, right, onPress, expanded }: {
  icon?: any; label: string; hint?: string; active?: boolean; indent?: boolean; right?: React.ReactNode; onPress: () => void; expanded?: boolean;
}) {
  const Chevron = expanded === undefined ? ChevronRight : ChevronDown;
  return (
    <Pressable
      style={(s) => [styles.row, indent && styles.indent, active && styles.rowActive, press(s)]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active, ...(expanded === undefined ? {} : { expanded }) }}
    >
      {active && <View style={styles.activeBar} />}
      {!!Icon && <Icon size={19} color={active ? ob.red : ob.text} strokeWidth={1.8} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.rowLabel, active && { color: '#BD1038' }]}>{label}</Text>
        {!!hint && <Text style={styles.small}>{hint}</Text>}
      </View>
      {right}
      <View style={expanded ? { transform: [{ rotate: '180deg' }] } : undefined}>
        <Chevron size={16} color={ob.muted} />
      </View>
    </Pressable>
  );
}

/** The app's side menu: who is signed in, their wallet, shortcuts, shopping, help and company pages. */
export const MenuSheet: React.FC<Props> = ({ visible, current, currentCategory, onClose, onGo, onCategory, onLogin }) => {
  const { user, logout } = useAuth();
  const { totalItemCount } = useCart();
  const go = (t: MenuTarget) => { onClose(); onGo(t); };
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

  // Wallet balance, fetched each time the menu opens. The last figure stays up while it refreshes.
  const [wallet, setWallet] = useState<{ userId: string; balance: number | null; failed: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const userId = user?.id;
  useEffect(() => {
    if (!visible || !userId) return;
    let alive = true;
    api.getWallet()
      .then((w) => {
        if (typeof w?.balance !== 'number') throw new Error('no balance');
        if (alive) setWallet({ userId, balance: w.balance, failed: false });
      })
      .catch(() => { if (alive) setWallet((old) => ({ userId, balance: old?.userId === userId ? old.balance : null, failed: true })); });
    return () => { alive = false; };
  }, [visible, userId, attempt]);
  const balance = wallet && wallet.userId === userId ? wallet.balance : null;
  const walletFailed = balance === null && !!wallet?.failed && wallet.userId === userId;

  // The menu slides in from the left edge and back out to the left, with the dimmed backdrop fading.
  const { width } = useWindowDimensions();
  const panelWidth = Math.min(width * 0.86, 380);
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));
  // Stay on screen while the closing slide plays, then unmount.
  const wasVisible = useRef(visible);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (wasVisible.current && !visible) setClosing(true);
    else if (visible) setClosing(false);
    wasVisible.current = visible;
    Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: reduced ? 0 : visible ? 260 : 200,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: nativeDriver,
    }).start(({ finished }) => {
      if (finished && !visible) setClosing(false);
    });
  }, [visible, progress, reduced]);
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [-panelWidth, 0] });

  const onHome = current === 'home';

  return (
    <Modal visible={visible || closing} animationType="none" transparent onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.dim, { opacity: progress }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close menu backdrop" />
        </Animated.View>
        <Animated.View style={[styles.panel, { width: panelWidth, transform: [{ translateX }] }]} accessibilityViewIsModal>
          <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom', 'left']}>
            <View style={styles.top}>
              <Logo width={164} />
              <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close menu">
                <X size={22} color={ob.text} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
              {user ? (
                <>
                  <Reveal delay={0} duration={200} rise={0}>
                    <Pressable style={(s) => [styles.profile, press(s)]} onPress={() => go('profile')} accessibilityRole="button" accessibilityLabel="View profile">
                      {user.avatar ? (
                        <Image source={{ uri: user.avatar }} style={styles.avatar} />
                      ) : (
                        <View style={styles.avatar}><Text style={styles.initials}>{(user.name || 'U').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</Text></View>
                      )}
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.name} numberOfLines={1}>{user.name}</Text>
                        <Text style={styles.small} numberOfLines={1}>{user.email}</Text>
                        {user.emailVerified && user.authProvider === 'google' && (
                          <View style={styles.verified}>
                            <BadgeCheck size={13} color={ob.ok} />
                            <Text style={styles.verifiedText}>Verified with Google</Text>
                          </View>
                        )}
                        <Text style={styles.viewProfile}>View Profile</Text>
                      </View>
                    </Pressable>
                  </Reveal>

                  <Reveal delay={60} duration={220} rise={10}>
                    <Pressable
                      style={(s) => [styles.vault, press(s)]}
                      onPress={() => (walletFailed ? setAttempt((n) => n + 1) : go('vault'))}
                      accessibilityRole="button"
                      accessibilityLabel={walletFailed ? 'Retry loading wallet balance' : 'View Wallet'}
                    >
                      <View style={styles.vaultTop}>
                        <Text style={styles.vaultName}>BRISKETBOX VAULT</Text>
                        <Wallet size={18} color={ob.red} />
                      </View>
                      <Text style={styles.vaultLabel}>Available Balance</Text>
                      {walletFailed ? (
                        <Text style={styles.vaultError}>Could not load. Tap to retry.</Text>
                      ) : balance === null ? (
                        <View style={styles.skeleton} accessibilityLabel="Loading balance" />
                      ) : (
                        <Text style={styles.balance}>₹{balance.toLocaleString('en-IN')}</Text>
                      )}
                      <View style={styles.vaultBottom}>
                        <Text style={styles.vaultLabel}>Store Credit</Text>
                        <View style={styles.vaultLink}>
                          <Text style={styles.vaultLinkText}>View Wallet</Text>
                          <ArrowRight size={14} color="#ffffff" />
                        </View>
                      </View>
                    </Pressable>
                  </Reveal>
                </>
              ) : (
                <View style={[styles.profile, { flexDirection: 'column', alignItems: 'stretch' }]}>
                  <Text style={styles.name}>Welcome to BrisketBox</Text>
                  <Text style={styles.small}>Sign in to order, pay and track your deliveries.</Text>
                  <Pressable style={(s) => [styles.primary, press(s)]} onPress={() => { onClose(); onLogin(); }} accessibilityRole="button">
                    <LogIn size={16} color="#ffffff" />
                    <Text style={styles.primaryText}>Sign in or create account</Text>
                  </Pressable>
                </View>
              )}

              <Text style={styles.section}>YOUR ACCOUNT</Text>
              <Row icon={UserIcon} label="My Profile" active={current === 'profile' || current === 'account'} onPress={() => go('profile')} />
              <Row icon={ShoppingBag} label="My Orders" active={current === 'orders'} onPress={() => go('orders')} />
              <Row icon={Truck} label="Track Order" active={current === 'track'} onPress={() => go('track')} />
              <Row icon={Wallet} label="BrisketBox Vault" active={current === 'vault'} onPress={() => go('vault')} />
              <Row icon={Crown} label="Membership" active={current === 'membership'} onPress={() => go('membership')} />
              <Row icon={MapPin} label="Saved Addresses" onPress={() => go('addresses')} />

              <Text style={styles.section}>SHOP</Text>
              <Row icon={LayoutGrid} label="All Categories" expanded={shopOpen} active={onHome && currentCategory !== 'All' && !shopOpen} onPress={() => setShopOpen((v) => !v)} />
              {shopOpen && (
                <Reveal delay={0} duration={180} rise={-4}>
                  <Row indent label="All products" active={onHome && currentCategory === 'All'} onPress={() => { onClose(); onCategory('All'); }} />
                  {CATEGORIES.map((c) => (
                    <Row key={c.name} indent icon={c.icon} label={c.name} active={onHome && currentCategory === c.name} onPress={() => { onClose(); onCategory(c.name); }} />
                  ))}
                </Reveal>
              )}
              <Row
                icon={ShoppingCart}
                label="Cart"
                active={current === 'cart'}
                right={totalItemCount ? <View style={styles.count}><Text style={styles.countText}>{totalItemCount}</Text></View> : undefined}
                onPress={() => go('cart')}
              />

              <Reveal delay={100} duration={220} rise={8}>
                <View style={[styles.group, current === 'group' && { borderColor: ob.red }]}>
                  <View style={styles.groupTop}>
                    <View style={styles.groupIcon}><Users size={18} color={ob.red} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.groupTag}>GROUP ORDER</Text>
                      <Text style={styles.rowLabel}>Ordering with your building?</Text>
                      <Text style={styles.small}>One rider. Lower delivery fee.</Text>
                    </View>
                  </View>
                  <Pressable style={(s) => [styles.primary, press(s)]} onPress={() => go('group')} accessibilityRole="button">
                    <Text style={styles.primaryText}>Start Group Order</Text>
                  </Pressable>
                </View>
              </Reveal>

              <Text style={styles.section}>HELP & SUPPORT</Text>
              <Row icon={MessageCircle} label="Chat with BrisketBox" hint="Ask about orders or products" onPress={() => go('chat')} />
              <Row icon={Phone} label="Call Support" hint={SUPPORT_PHONE_DISPLAY} onPress={() => open(`tel:${SUPPORT_PHONE}`)} />
              <Row icon={MessageSquareHeart} label="Give feedback" hint="Tell us how we are doing" onPress={() => go('feedback')} />

              <View style={styles.divider} />
              <Row icon={Info} label="About BrisketBox" expanded={aboutOpen} onPress={() => setAboutOpen((v) => !v)} />
              {aboutOpen && (
                <Reveal delay={0} duration={180} rise={-4}>
                  {ABOUT.map(([label, path]) => (
                    <Row key={label} indent label={label} onPress={() => open(`${SITE_URL}${path}`)} />
                  ))}
                  {MORE.map(([label, target]) => (
                    <Row key={target} indent label={label} active={current === target} onPress={() => go(target)} />
                  ))}
                </Reveal>
              )}

              {!!user && (
                <>
                  <View style={styles.divider} />
                  <Pressable style={(s) => [styles.row, press(s)]} onPress={() => setConfirmSignOut(true)} accessibilityRole="button">
                    <LogOut size={19} color={ob.error} strokeWidth={1.8} />
                    <Text style={[styles.rowLabel, { color: ob.error }]}>Sign Out</Text>
                  </Pressable>
                </>
              )}

              <View style={styles.footer}>
                <Logo width={150} />
                <Text style={styles.legal}>App Version {Constants.expoConfig?.version || '1.0.0'}</Text>
                <Text style={styles.legal}>© 2026 BrisketBox. Operated by {LEGAL_NAME}.</Text>
                <Text style={styles.legal} selectable>GSTIN: {GSTIN}</Text>
                {__DEV__ && (
                  <Pressable
                    style={styles.debugBtn}
                    onPress={() => {
                      Alert.alert('Debug', 'Reset intro animation?', [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Reset Intro', onPress: async () => {
                            const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
                            await AsyncStorage.removeItem('brisketbox_intro_seen_v2');
                            Alert.alert('Done', 'Intro reset. Restart app to see it again.');
                          }
                        },
                      ]);
                    }}
                    onLongPress={() => {
                      Alert.alert('Debug', 'Force intro on next launch?', [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Enable', onPress: async () => {
                            const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
                            await AsyncStorage.removeItem('brisketbox_intro_seen_v2');
                            Alert.alert('Done', 'Intro will play on next launch.');
                          }
                        },
                      ]);
                    }}
                  >
                    <Text style={styles.debugBtnText}>🔧 Debug: Reset Intro (tap/hold)</Text>
                  </Pressable>
                )}
              </View>
            </ScrollView>
          </SafeAreaView>
        </Animated.View>
      </View>
      <ConfirmDialog
        visible={confirmSignOut}
        title="Sign out?"
        message="You will need to sign in again to order, track deliveries or use your wallet."
        confirmLabel="Sign Out"
        onCancel={() => setConfirmSignOut(false)}
        onConfirm={() => { setConfirmSignOut(false); onClose(); logout(); }}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, flexDirection: 'row' },
  dim: { backgroundColor: 'rgba(23,25,35,0.5)' },
  panel: { height: '100%', backgroundColor: ob.bg, borderTopRightRadius: 20, borderBottomRightRadius: 20, overflow: 'hidden', boxShadow: '4px 0px 24px rgba(23,25,35,0.18)' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16, paddingRight: 6, minHeight: 56, borderBottomWidth: 1, borderBottomColor: ob.border },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingTop: 12, paddingBottom: 24 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 12, padding: 12, borderRadius: 16, backgroundColor: ob.surface },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: ob.red, alignItems: 'center', justifyContent: 'center' },
  initials: { color: '#ffffff', fontSize: 18, fontFamily: font.bold },
  name: { fontSize: 16, lineHeight: 22, fontFamily: font.bold, color: ob.text },
  small: { fontSize: 12, lineHeight: 17, fontFamily: font.regular, color: ob.muted },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  verifiedText: { fontSize: 12, fontFamily: font.semibold, color: ob.ok },
  viewProfile: { fontSize: 12, fontFamily: font.semibold, color: ob.red, marginTop: 4 },
  vault: { marginHorizontal: 12, marginTop: 8, padding: 16, borderRadius: 16, backgroundColor: '#151515', borderLeftWidth: 3, borderLeftColor: ob.red },
  vaultTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  vaultName: { fontSize: 12, letterSpacing: 1.2, fontFamily: font.bold, color: '#ffffff' },
  vaultLabel: { fontSize: 12, lineHeight: 17, fontFamily: font.regular, color: '#A8ADBA' },
  balance: { fontSize: 26, lineHeight: 34, fontFamily: font.extrabold, color: '#ffffff' },
  skeleton: { width: 110, height: 26, borderRadius: 8, backgroundColor: '#2C2C2E', marginVertical: 4 },
  vaultError: { fontSize: 13, lineHeight: 34, fontFamily: font.medium, color: '#FFB4BC' },
  vaultBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  vaultLink: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  vaultLinkText: { fontSize: 12, fontFamily: font.semibold, color: '#ffffff' },
  section: { fontSize: 12, letterSpacing: 0.8, fontFamily: font.bold, color: ob.muted, paddingHorizontal: 20, marginTop: 20, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 8, paddingHorizontal: 12, minHeight: 46, paddingVertical: 4, borderRadius: 12 },
  indent: { paddingLeft: 36 },
  rowActive: { backgroundColor: '#FDEDF1' },
  activeBar: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderRadius: 2, backgroundColor: ob.red },
  rowLabel: { fontSize: 14, lineHeight: 20, fontFamily: font.semibold, color: ob.text },
  count: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: ob.red, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 12, fontFamily: font.bold, color: '#ffffff' },
  group: { marginHorizontal: 12, marginTop: 16, padding: 12, gap: 12, borderRadius: 16, backgroundColor: '#FDEDF1', borderWidth: 1, borderColor: '#F9D5DD' },
  groupTop: { flexDirection: 'row', gap: 12 },
  groupIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: ob.bg, alignItems: 'center', justifyContent: 'center' },
  groupTag: { fontSize: 12, letterSpacing: 0.8, fontFamily: font.bold, color: '#BD1038' },
  primary: { minHeight: 44, marginTop: 4, borderRadius: 12, backgroundColor: ob.red, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { fontSize: 13, fontFamily: font.semibold, color: '#ffffff' },
  divider: { height: 1, backgroundColor: ob.border, marginHorizontal: 20, marginVertical: 8 },
  footer: { alignItems: 'center', gap: 4, marginTop: 16, paddingHorizontal: 20 },
  legal: { fontSize: 12, lineHeight: 16, fontFamily: font.regular, color: ob.muted, textAlign: 'center' },
  debugBtn: { marginTop: 8, minHeight: 44, justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, backgroundColor: '#F5F5F5', borderWidth: 1, borderColor: '#E0E0E0' },
  debugBtnText: { fontSize: 12, fontFamily: font.medium, color: '#666', textAlign: 'center' },
});
