import React, { useEffect, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Animated, StyleSheet, View, Text, Pressable, Linking, Modal, BackHandler, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, ShoppingBag, Truck, Package, User, MessageCircle, Headphones, HelpCircle } from 'lucide-react-native';

import { theme } from './src/theme';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { CartProvider, useCart } from './src/context/CartContext';
import { Header } from './src/components/Header';
import { HomeScreen } from './src/screens/HomeScreen';
import { CartScreen } from './src/screens/CartScreen';
import { FlyToCart, rememberTouch } from './src/components/cart/FlyToCart';
import { OrderTrackingScreen } from './src/screens/OrderTrackingScreen';
import { WalletScreen } from './src/screens/WalletScreen';
import { AuthFlow } from './src/screens/AuthFlow';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { LocationScreen } from './src/screens/LocationScreen';
import { Splash } from './src/components/Splash';
import { IntroGate } from './src/components/intro/IntroGate';
import { SCENE_COLOR } from './src/components/intro/colors';
import { ob } from './src/config/onboardingTheme';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_600SemiBold_Italic, Inter_700Bold, Inter_800ExtraBold } from '@expo-google-fonts/inter';
import { ChatScreen } from './src/screens/ChatScreen';
import { GroupOrderScreen } from './src/screens/GroupOrderScreen';
import { AccountScreen } from './src/screens/AccountScreen';
import { SupportScreen } from './src/screens/SupportScreen';
import { api } from './src/services/api';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { MenuSheet } from './src/components/MenuSheet';
import { PassportScreen } from './src/screens/PassportScreen';
import { MembershipScreen } from './src/screens/MembershipScreen';
import { SiteScreen, type SiteKind } from './src/screens/SiteScreen';
import { FeedbackSheet } from './src/components/FeedbackSheet';
import { screenView, track } from './src/services/analytics';
import { ProductDetailScreen } from './src/screens/ProductDetailScreen';
import type { Product } from '@brisketbox/shared';
import { OrderPlacedCelebration } from './src/components/PremiumMotion';
import { QueryProvider } from './src/providers/QueryProvider';
import { registerForPushNotificationsAsync, setupNotificationListeners, setupNotificationCategories } from './src/services/notifications';

const ONBOARDED_KEY = 'brisketbox_onboarded';
const AUTH_PROMPTED_KEY = 'brisketbox_auth_prompted';
const LOCATION_PROMPTED_KEY = 'brisketbox_location_prompted';
const INTRO_SEEN_KEY = 'brisketbox_intro_seen_v2';
// The 3D opening plays once per install, and never twice in one session (for example after signing out).
let introPlayedThisSession = false;

// New tab structure: Home, Cart, Orders, Account, Support
type Tab = 'home' | 'cart' | 'orders' | 'account' | 'support' | 'profile' | 'track' | 'group' | 'chat' | 'vault' | 'membership' | 'site';

function MainApp() {
  const [activeTab, setTab] = useState<Tab>('home');
  const [activeOrderId, setActiveOrderId] = useState<string | undefined>(undefined);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [passportToken, setPassportToken] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [siteKind, setSiteKind] = useState<SiteKind>('blog');
  
  // Choosing a tab leaves the product page and the passport
  const [categoryRequest, setCategoryRequest] = useState<{ name: string; ts: number } | null>(null);
  const [homeCategory, setHomeCategory] = useState('All');
  const [addressRequest, setAddressRequest] = useState(0);
  const setActiveTab = (t: Tab) => {
    setTab(t); setDetailProduct(null); setPassportToken(null); setChatOpen(false); setAddressRequest(0);
    // A category chosen from the menu applies once; leaving Home forgets it.
    if (t !== 'home') { setCategoryRequest(null); setHomeCategory('All'); }
  };
  const { totalItemCount } = useCart();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  // Initialize push notifications
  useEffect(() => {
    const initNotifications = async () => {
      await setupNotificationCategories();
      const token = await registerForPushNotificationsAsync();
      if (token && __DEV__) {
        console.log('Push token registered:', token);
      }
    };
    
    if (user) {
      initNotifications();
      
      // Set up listeners
      const cleanup = setupNotificationListeners(
        (notification) => {
          if (__DEV__) console.log('Notification received:', notification);
        },
        (response) => {
          if (__DEV__) console.log('Notification response:', response);
        }
      );
      
      return cleanup;
    }
  }, [user]);

  // Deep links: brisketbox://product/<id>, passport/<token>, cart, wallet, orders, profile, track/<orderId>, group, help, support
  useEffect(() => {
    const open = (url?: string | null) => {
      if (!url || !url.startsWith('brisketbox://') || /id_token|error=/.test(url)) return;
      const [kind, id] = url.replace('brisketbox://', '').split('?')[0].replace(/\/+$/, '').split('/');
      switch (kind) {
        case 'product':
          if (id) api.getProduct(id).then((p) => { setActiveTab('home'); setDetailProduct(p); }).catch(() => {});
          break;
        case 'cart': setActiveTab('cart'); break;
        case 'wallet': setActiveTab('vault'); break;
        case 'orders': setActiveTab('orders'); break;
        case 'profile': setActiveTab('profile'); break;
        case 'group': setActiveTab('group'); break;
        case 'help': setChatOpen(true); break;
        case 'support': setActiveTab('support'); break;
        case 'membership': setActiveTab('membership'); break;
        case 'passport': if (id) setPassportToken(id); break;
        case 'track': setActiveOrderId(id || undefined); setActiveTab('track'); break;
        default: break;
      }
    };
    Linking.getInitialURL().then(open).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => open(e.url));
    return () => sub.remove();
  }, []);

  // Home drifts left and fades while the sign-in screen slides in over it (and back again).
  const [authPresence] = useState(() => new Animated.Value(0));
  const behindAuth = {
    opacity: authPresence.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55] }),
    transform: [{ translateX: authPresence.interpolate({ inputRange: [0, 1], outputRange: [0, -72] }) }],
  };

  // Android hardware Back button: close overlays/details or return to Home before exiting
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (chatOpen) { setChatOpen(false); return true; }
      if (menuOpen) { setMenuOpen(false); return true; }
      if (isLocationModalOpen) { setIsLocationModalOpen(false); return true; }
      if (isLoginModalOpen) return false; // the sign-in screen handles Back itself
      if (passportToken) { setPassportToken(null); return true; }
      if (detailProduct) { setDetailProduct(null); return true; }
      if (activeTab !== 'home') { setActiveTab('home'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [menuOpen, isLocationModalOpen, isLoginModalOpen, passportToken, detailProduct, activeTab, chatOpen]);

  // one anonymous count for each screen opened, under the website's address for the same page
  useEffect(() => {
    const path = detailProduct ? `/product/${detailProduct.id}`
      : passportToken ? '/passport'
      : ({ home: '/', cart: '/cart', orders: '/dashboard', account: '/dashboard', profile: '/dashboard', vault: '/dashboard', track: '/tracking', group: '/group', support: '/contact', membership: '/membership', chat: '/', site: `/${siteKind}` } as Record<string, string>)[activeTab];
    if (path) screenView(path);
  }, [activeTab, detailProduct, passportToken, siteKind]);

  const tabStyle = ({ pressed }: { pressed: boolean }) => [styles.tabBtn, pressed && styles.tabPressed];

  const [celebrating, setCelebrating] = useState(false);
  const handleOrderPlaced = (orderId: string) => {
    track('purchase');
    setActiveOrderId(orderId);
    setActiveTab('track');
    setCelebrating(true);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']} onStartShouldSetResponderCapture={rememberTouch}>
      <StatusBar style="dark" />
      <Animated.View style={[{ flex: 1 }, behindAuth]}>

      {/* Top Header */}
      {!detailProduct && !passportToken && <Header
        onOpenLogin={() => setIsLoginModalOpen(true)}
        onOpenAccount={() => setActiveTab('account')}
        onOpenMenu={() => setMenuOpen(true)}
        onOpenLocation={() => setIsLocationModalOpen(true)}
      />}

      {/* Screen Container */}
      <View style={styles.screenContainer}>
        <ErrorBoundary key={activeTab}>
        {activeTab === 'home' && (
          <HomeScreen 
            onNavigateToCart={() => setActiveTab('cart')} 
            onOpenProduct={setDetailProduct} 
            categoryRequest={categoryRequest} 
            onCategoryChange={setHomeCategory}
            onOpenGroups={() => setActiveTab('group')} 
            onOpenChat={() => setChatOpen(true)}
          />
        )}
        {activeTab === 'cart' && (
          <CartScreen
            onOrderPlaced={handleOrderPlaced}
            onContinueShopping={() => setActiveTab('home')}
            onRequireLogin={() => setIsLoginModalOpen(true)}
          />
        )}
        {activeTab === 'track' && (
          <OrderTrackingScreen
            orderId={activeOrderId}
            onBackToHome={() => setActiveTab('home')}
            onOpenPassport={setPassportToken}
          />
        )}
        {activeTab === 'orders' && (
          <AccountScreen
            section="orders"
            onBrowse={() => setActiveTab('home')}
            onTrackOrder={(id) => { setActiveOrderId(id); setActiveTab('track'); }}
            onOpenWallet={() => setActiveTab('vault')}
            onOpenCart={() => setActiveTab('cart')}
            onRequireLogin={() => setIsLoginModalOpen(true)}
            onOpenGroups={() => setActiveTab('group')}
          />
        )}
        {activeTab === 'vault' && <WalletScreen onShop={() => setActiveTab('home')} onRequireLogin={() => setIsLoginModalOpen(true)} />}
        {(activeTab === 'account' || activeTab === 'profile') && (
          <AccountScreen
            key={addressRequest}
            startAtAddresses={addressRequest > 0}
            section="profile"
            onBrowse={() => setActiveTab('home')}
            onTrackOrder={(id) => { setActiveOrderId(id); setActiveTab('track'); }}
            onOpenWallet={() => setActiveTab('vault')}
            onOpenCart={() => setActiveTab('cart')}
            onRequireLogin={() => setIsLoginModalOpen(true)}
            onOpenGroups={() => setActiveTab('group')}
            onOpenChat={() => setChatOpen(true)}
            onOpenSupport={() => setActiveTab('support')}
          />
        )}
        {activeTab === 'membership' && <MembershipScreen onRequireLogin={() => setIsLoginModalOpen(true)} />}
        {activeTab === 'site' && <SiteScreen kind={siteKind} />}
        {activeTab === 'group' && (
          <GroupOrderScreen onBrowse={() => setActiveTab('home')} onRequireLogin={() => setIsLoginModalOpen(true)} />
        )}
        {activeTab === 'support' && (
          <SupportScreen
            onOpenCart={() => setActiveTab('cart')}
            onOpenChat={() => setChatOpen(true)}
            onRequireLogin={() => setIsLoginModalOpen(true)}
          />
        )}
        {detailProduct && (
        <View style={StyleSheet.absoluteFill}>
          <ProductDetailScreen
            product={detailProduct}
            onBack={() => setDetailProduct(null)}
            onOpenCart={() => { setDetailProduct(null); setActiveTab('cart'); }}
          />
        </View>
      )}
        {passportToken && (
          <View style={StyleSheet.absoluteFill}>
            <PassportScreen token={passportToken} onBack={() => setPassportToken(null)} />
          </View>
        )}
        </ErrorBoundary>
      </View>

      <MenuSheet
        visible={menuOpen}
        current={activeTab}
        currentCategory={homeCategory}
        onClose={() => setMenuOpen(false)}
        onGo={(t) => {
          if (t === 'chat') {
            setChatOpen(true);
            return;
          }
          if (t === 'feedback') {
            setFeedbackOpen(true);
            return;
          }
          if (t === 'blog' || t === 'careers' || t === 'partners' || t === 'testimonials') {
            setSiteKind(t);
            setActiveTab('site');
            return;
          }
          if (t === 'addresses') {
            setActiveTab('profile');
            setAddressRequest(Date.now());
            return;
          }
          setActiveTab(t);
        }}
        onCategory={(name) => { setActiveTab('home'); setCategoryRequest({ name, ts: Date.now() }); }}
        onLogin={() => setIsLoginModalOpen(true)}
      />

      {feedbackOpen && <FeedbackSheet onClose={() => setFeedbackOpen(false)} />}

      {/* Ask Assistant Modal */}
      {chatOpen && (
        <Modal
          visible={chatOpen}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setChatOpen(false)}
        >
          <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: theme.colors.border, backgroundColor: theme.colors.surface }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: theme.colors.textPrimary }}>BrisketBox Assistant</Text>
              <Pressable onPress={() => setChatOpen(false)} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: theme.colors.surfaceSubtle }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: theme.colors.textPrimary }}>Close</Text>
              </Pressable>
            </View>
            <ChatScreen 
              onOpenCart={() => { setChatOpen(false); setActiveTab('cart'); }} 
            />
          </View>
        </Modal>
      )}

      <FlyToCart />

      {/* Bottom Tab Bar */}
      <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {/* Home */}
        <Pressable style={tabStyle} accessibilityRole="tab" onPress={() => setActiveTab('home')}>
          <Home
            size={24}
            color={activeTab === 'home' ? theme.colors.primary : theme.colors.textTertiary}
            strokeWidth={activeTab === 'home' ? 2.5 : 2}
          />
          <Text style={[styles.tabLabel, activeTab === 'home' && styles.tabLabelActive]}>Home</Text>
        </Pressable>

        {/* Cart */}
        <Pressable style={tabStyle} accessibilityRole="tab" onPress={() => setActiveTab('cart')}>
          <View style={styles.cartIconWrapper}>
            <ShoppingBag
              size={24}
              color={activeTab === 'cart' ? theme.colors.primary : theme.colors.textTertiary}
              strokeWidth={activeTab === 'cart' ? 2.5 : 2}
            />
            {totalItemCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{totalItemCount > 99 ? '99+' : totalItemCount}</Text>
              </View>
            )}
          </View>
          <Text style={[styles.tabLabel, activeTab === 'cart' && styles.tabLabelActive]}>Cart</Text>
        </Pressable>

        {/* Orders */}
        <Pressable style={tabStyle} accessibilityRole="tab" onPress={() => setActiveTab('orders')}>
          <Package
            size={24}
            color={activeTab === 'orders' ? theme.colors.primary : theme.colors.textTertiary}
            strokeWidth={activeTab === 'orders' ? 2.5 : 2}
          />
          <Text style={[styles.tabLabel, activeTab === 'orders' && styles.tabLabelActive]}>Orders</Text>
        </Pressable>

        {/* Account */}
        <Pressable style={tabStyle} accessibilityRole="tab" onPress={() => setActiveTab('account')}>
          <User
            size={24}
            color={activeTab === 'account' ? theme.colors.primary : theme.colors.textTertiary}
            strokeWidth={activeTab === 'account' ? 2.5 : 2}
          />
          <Text style={[styles.tabLabel, activeTab === 'account' && styles.tabLabelActive]}>Account</Text>
        </Pressable>

        {/* Support */}
        <Pressable style={tabStyle} accessibilityRole="tab" onPress={() => setActiveTab('support')}>
          <HelpCircle
            size={24}
            color={activeTab === 'support' ? theme.colors.primary : theme.colors.textTertiary}
            strokeWidth={activeTab === 'support' ? 2.5 : 2}
          />
          <Text style={[styles.tabLabel, activeTab === 'support' && styles.tabLabelActive]}>Support</Text>
        </Pressable>
      </View>

      </Animated.View>

      {/* Delivery location picker, opened from the header location pill */}
      <Modal
        visible={isLocationModalOpen}
        animationType="slide"
        onRequestClose={() => setIsLocationModalOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
          <LocationScreen onDone={() => setIsLocationModalOpen(false)} />
        </View>
      </Modal>
    </SafeAreaView>
    {celebrating && <OrderPlacedCelebration onDone={() => setCelebrating(false)} />}

      {/* Login / sign up, opened from the header or when an order needs an account */}
      {isLoginModalOpen && (
        <AuthFlow initial="login" presence={authPresence} onDone={() => setIsLoginModalOpen(false)} />
      )}
    </View>
  );
}

// First launch: splash, the three welcome screens, sign-in (with "Explore as guest"), then the delivery
// location. Each shows once, and a signed-in person never sees the welcome screens or sign-in.
function Root() {
  const { user, isLoading } = useAuth();
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [authPrompted, setAuthPrompted] = useState<boolean | null>(null);
  const [locationPrompted, setLocationPrompted] = useState<boolean | null>(null);
  const [minSplash, setMinSplash] = useState(false);
  const [fontWait, setFontWait] = useState(false);
  const [authShown, setAuthShown] = useState(false);
  const [introSeen, setIntroSeen] = useState<boolean | null>(null);
  const [intro, setIntro] = useState<'off' | 'playing' | 'handoff'>('off');
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_600SemiBold_Italic, Inter_700Bold, Inter_800ExtraBold });

  useEffect(() => {
    AsyncStorage.getItem(ONBOARDED_KEY).then((v) => setOnboarded(v === 'true')).catch(() => setOnboarded(true));
    AsyncStorage.getItem(AUTH_PROMPTED_KEY).then((v) => setAuthPrompted(v === 'true')).catch(() => setAuthPrompted(true));
    AsyncStorage.getItem(LOCATION_PROMPTED_KEY).then((v) => setLocationPrompted(v === 'true')).catch(() => setLocationPrompted(true));
    AsyncStorage.getItem(INTRO_SEEN_KEY).then((v) => setIntroSeen(v === 'true')).catch(() => setIntroSeen(true));
    // The logo shows for at least a moment; the app never waits more than a few seconds for the font.
    const t1 = setTimeout(() => setMinSplash(true), 1200);
    const t2 = setTimeout(() => setFontWait(true), 4000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  const finish = (key: string, set: (v: boolean) => void) => {
    set(true);
    AsyncStorage.setItem(key, 'true').catch(() => {});
  };

  const ready = onboarded !== null && authPrompted !== null && locationPrompted !== null && introSeen !== null && !isLoading
    && minSplash && (fontsLoaded || !!fontError || fontWait);
  if (!ready) return <Splash />;

  // First launch after installing: play the opening once, and remember it straight away so a crash can never trap anyone in it.
  if (!introSeen && !introPlayedThisSession) {
    introPlayedThisSession = true;
    setIntro('playing');
    setIntroSeen(true);
    AsyncStorage.setItem(INTRO_SEEN_KEY, 'true').catch(() => {});
  }

  const screens = (() => {
    if (!user && !onboarded) {
      return (
        <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
          <StatusBar style="dark" />
          <OnboardingScreen onDone={() => finish(ONBOARDED_KEY, setOnboarded)} />
        </View>
      );
    }
    // Once the first-launch sign-in is up it stays until it says it is done, so signing in can finish its
    // animation instead of the screen vanishing as soon as the account loads.
    if (!user && !authPrompted && !authShown) setAuthShown(true);
    if (!authPrompted && (!user || authShown)) {
      return (
        <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
          <StatusBar style="dark" />
          <AuthFlow initial="login" allowGuest onDone={() => finish(AUTH_PROMPTED_KEY, setAuthPrompted)} />
        </View>
      );
    }
    if (!locationPrompted) {
      return (
        <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
          <StatusBar style="dark" />
          <LocationScreen onDone={() => finish(LOCATION_PROMPTED_KEY, setLocationPrompted)} />
        </View>
      );
    }
    return <MainApp />;
  })();

  // The app is built under the opening only once it is about to fade away, so its own entrance animations are seen.
  return (
    // dark behind the opening, so the fade-out never passes over a white window
    <View style={{ flex: 1, backgroundColor: intro === 'off' ? undefined : SCENE_COLOR }}>
      {intro !== 'playing' && screens}
      {intro !== 'off' && <IntroGate onHandoff={() => setIntro('handoff')} onDone={() => setIntro('off')} />}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <QueryProvider>
        <AuthProvider>
          <CartProvider>
            <Root />
          </CartProvider>
        </AuthProvider>
      </QueryProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  screenContainer: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  tabPressed: { opacity: 0.6, transform: [{ scale: 0.94 }] },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingVertical: 8,
    ...theme.shadow.level3,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  cartIconWrapper: {
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -8,
    backgroundColor: theme.colors.primary,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: theme.colors.surface,
  },
  badgeText: {
    color: theme.colors.textOnPrimary,
    fontSize: 12,
    fontWeight: theme.typography.weight.bold,
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: theme.typography.weight.medium,
    color: theme.colors.textTertiary,
  },
  tabLabelActive: {
    color: theme.colors.primary,
    fontWeight: theme.typography.weight.semiBold,
  },
});