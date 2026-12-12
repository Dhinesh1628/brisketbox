import React, { useEffect, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StyleSheet, View, Text, Pressable, Linking, Modal, BackHandler, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, ShoppingBag, Truck, Wallet as WalletIcon, MessageCircle } from 'lucide-react-native';

import { theme } from './src/theme';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { CartProvider, useCart } from './src/context/CartContext';
import { Header } from './src/components/Header';
import { HomeScreen } from './src/screens/HomeScreen';
import { CartScreen } from './src/screens/CartScreen';
import { OrderTrackingScreen } from './src/screens/OrderTrackingScreen';
import { WalletScreen } from './src/screens/WalletScreen';
import { AuthFlow } from './src/screens/AuthFlow';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { LocationScreen } from './src/screens/LocationScreen';
import { Splash } from './src/components/Splash';
import { ob } from './src/config/onboardingTheme';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold } from '@expo-google-fonts/inter';
import { ChatScreen } from './src/screens/ChatScreen';
import { GroupOrderScreen } from './src/screens/GroupOrderScreen';
import { AccountScreen } from './src/screens/AccountScreen';
import { api } from './src/services/api';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { MenuSheet } from './src/components/MenuSheet';
import { PassportScreen } from './src/screens/PassportScreen';
import { ProductDetailScreen } from './src/screens/ProductDetailScreen';
import type { Product } from '@brisketbox/shared';
import { QueryProvider } from './src/providers/QueryProvider';
import { registerForPushNotificationsAsync, setupNotificationListeners, setupNotificationCategories } from './src/services/notifications';

const ONBOARDED_KEY = 'brisketbox_onboarded';
const AUTH_PROMPTED_KEY = 'brisketbox_auth_prompted';
const LOCATION_PROMPTED_KEY = 'brisketbox_location_prompted';

type Tab = 'home' | 'cart' | 'track' | 'vault' | 'chat' | 'account' | 'profile' | 'group';

function MainApp() {
  const [activeTab, setTab] = useState<Tab>('home');
  const [activeOrderId, setActiveOrderId] = useState<string | undefined>(undefined);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [passportToken, setPassportToken] = useState<string | null>(null);
  // Choosing a tab leaves the product page and the passport
  const setActiveTab = (t: Tab) => { setTab(t); setDetailProduct(null); setPassportToken(null); };
  const [categoryRequest, setCategoryRequest] = useState<{ name: string; ts: number } | null>(null);
  const { totalItemCount } = useCart();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  // Initialize push notifications
  useEffect(() => {
    const initNotifications = async () => {
      await setupNotificationCategories();
      const token = await registerForPushNotificationsAsync();
      if (token) {
        console.log('Push token registered:', token);
      }
    };
    
    if (user) {
      initNotifications();
      
      // Set up listeners
      const cleanup = setupNotificationListeners(
        (notification) => {
          console.log('Notification received:', notification);
          // Could update badge count or show in-app banner
        },
        (response) => {
          console.log('Notification response:', response);
          // Handle deep linking from notification
        }
      );
      
      return cleanup;
    }
  }, [user]);

  // Deep links: brisketbox://product/<id>, passport/<token>, cart, wallet, orders, profile, track/<orderId>, group, help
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
        case 'orders': setActiveTab('account'); break;
        case 'profile': setActiveTab('profile'); break;
        case 'group': setActiveTab('group'); break;
        case 'help': setActiveTab('chat'); break;
        case 'passport': if (id) setPassportToken(id); break;
        case 'track': setActiveOrderId(id || undefined); setActiveTab('track'); break;
        default: break;
      }
    };
    Linking.getInitialURL().then(open).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => open(e.url));
    return () => sub.remove();
  }, []);

  // Android hardware Back button: close overlays/details or return to Home before exiting
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (menuOpen) { setMenuOpen(false); return true; }
      if (isLocationModalOpen) { setIsLocationModalOpen(false); return true; }
      if (isLoginModalOpen) { setIsLoginModalOpen(false); return true; }
      if (passportToken) { setPassportToken(null); return true; }
      if (detailProduct) { setDetailProduct(null); return true; }
      if (activeTab !== 'home') { setActiveTab('home'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [menuOpen, isLocationModalOpen, isLoginModalOpen, passportToken, detailProduct, activeTab]);


  const handleOrderPlaced = (orderId: string) => {
    setActiveOrderId(orderId);
    setActiveTab('track');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      
      {/* Top Header */}
      {!detailProduct && <Header
        onOpenLogin={() => setIsLoginModalOpen(true)}
        onOpenAccount={() => setActiveTab('profile')}
        onOpenMenu={() => setMenuOpen(true)}
        onOpenLocation={() => setIsLocationModalOpen(true)}
      />}

      {/* Screen Container */}
      <View style={styles.screenContainer}>
        <ErrorBoundary key={activeTab}>
        {activeTab === 'home' && (
          <HomeScreen onNavigateToCart={() => setActiveTab('cart')} onOpenProduct={setDetailProduct} categoryRequest={categoryRequest} onOpenGroups={() => setActiveTab('group')} onOpenChat={() => setActiveTab('chat')} />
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
        {activeTab === 'vault' && <WalletScreen onShop={() => setActiveTab('home')} onRequireLogin={() => setIsLoginModalOpen(true)} />}
        {(activeTab === 'account' || activeTab === 'profile') && (
          <AccountScreen
            section={activeTab === 'profile' ? 'profile' : 'orders'}
            onBrowse={() => setActiveTab('home')}
            onTrackOrder={(id) => { setActiveOrderId(id); setActiveTab('track'); }}
            onOpenWallet={() => setActiveTab('vault')}
            onOpenCart={() => setActiveTab('cart')}
            onRequireLogin={() => setIsLoginModalOpen(true)}
            onOpenGroups={() => setActiveTab('group')}
          />
        )}
        {activeTab === 'group' && (
          <GroupOrderScreen onBrowse={() => setActiveTab('home')} onRequireLogin={() => setIsLoginModalOpen(true)} />
        )}
        {activeTab === 'chat' && <ChatScreen onOpenCart={() => setActiveTab('cart')} />}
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
        onClose={() => setMenuOpen(false)}
        onGo={(t) => setActiveTab(t)}
        onCategory={(name) => { setActiveTab('home'); setCategoryRequest({ name, ts: Date.now() }); }}
        onLogin={() => setIsLoginModalOpen(true)}
      />

      {/* Bottom Tab Bar */}
      <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        <Pressable
          style={styles.tabBtn}
          onPress={() => setActiveTab('home')}
        >
          <Home
            size={22}
            color={activeTab === 'home' ? theme.colors.primary : theme.colors.textMuted}
            strokeWidth={activeTab === 'home' ? 2.5 : 2}
          />
          <Text
            style={[
              styles.tabLabel,
              activeTab === 'home' && styles.tabLabelActive,
            ]}
          >
            Fresh Cuts
          </Text>
        </Pressable>

        <Pressable
          style={styles.tabBtn}
          onPress={() => setActiveTab('cart')}
        >
          <View style={styles.cartIconWrapper}>
            <ShoppingBag
              size={22}
              color={activeTab === 'cart' ? theme.colors.primary : theme.colors.textMuted}
              strokeWidth={activeTab === 'cart' ? 2.5 : 2}
            />
            {totalItemCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{totalItemCount}</Text>
              </View>
            )}
          </View>
          <Text
            style={[
              styles.tabLabel,
              activeTab === 'cart' && styles.tabLabelActive,
            ]}
          >
            Cart
          </Text>
        </Pressable>

        <Pressable
          style={styles.tabBtn}
          onPress={() => setActiveTab('track')}
        >
          <Truck
            size={22}
            color={activeTab === 'track' ? theme.colors.primary : theme.colors.textMuted}
            strokeWidth={activeTab === 'track' ? 2.5 : 2}
          />
          <Text
            style={[
              styles.tabLabel,
              activeTab === 'track' && styles.tabLabelActive,
            ]}
          >
            Track Order
          </Text>
        </Pressable>

        <Pressable
          style={styles.tabBtn}
          onPress={() => setActiveTab('chat')}
        >
          <MessageCircle
            size={22}
            color={activeTab === 'chat' ? theme.colors.primary : theme.colors.textMuted}
            strokeWidth={activeTab === 'chat' ? 2.5 : 2}
          />
          <Text style={[styles.tabLabel, activeTab === 'chat' && styles.tabLabelActive]}>Ask</Text>
        </Pressable>

        <Pressable
          style={styles.tabBtn}
          onPress={() => setActiveTab('vault')}
        >
          <WalletIcon
            size={22}
            color={activeTab === 'vault' ? theme.colors.primary : theme.colors.textMuted}
            strokeWidth={activeTab === 'vault' ? 2.5 : 2}
          />
          <Text
            style={[
              styles.tabLabel,
              activeTab === 'vault' && styles.tabLabelActive,
            ]}
          >
            Wallet
          </Text>
        </Pressable>
      </View>

      {/* Login / sign up, opened from the header or when an order needs an account */}
      {isLoginModalOpen && (
        <AuthFlow initial="login" onDone={() => setIsLoginModalOpen(false)} />
      )}

      {/* Delivery location picker, opened from the header location pill */}
      <Modal
        visible={isLocationModalOpen}
        animationType="slide"
        onRequestClose={() => setIsLocationModalOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: ob.bg }}>
          <LocationScreen onDone={() => setIsLocationModalOpen(false)} />
        </View>
      </Modal>
    </SafeAreaView>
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
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold });

  useEffect(() => {
    AsyncStorage.getItem(ONBOARDED_KEY).then((v) => setOnboarded(v === 'true')).catch(() => setOnboarded(true));
    AsyncStorage.getItem(AUTH_PROMPTED_KEY).then((v) => setAuthPrompted(v === 'true')).catch(() => setAuthPrompted(true));
    AsyncStorage.getItem(LOCATION_PROMPTED_KEY).then((v) => setLocationPrompted(v === 'true')).catch(() => setLocationPrompted(true));
    // The logo shows for at least a moment; the app never waits more than a few seconds for the font.
    const t1 = setTimeout(() => setMinSplash(true), 1200);
    const t2 = setTimeout(() => setFontWait(true), 4000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  const finish = (key: string, set: (v: boolean) => void) => {
    set(true);
    AsyncStorage.setItem(key, 'true').catch(() => {});
  };

  const ready = onboarded !== null && authPrompted !== null && locationPrompted !== null && !isLoading
    && minSplash && (fontsLoaded || !!fontError || fontWait);
  if (!ready) return <Splash />;

  if (!user && !onboarded) {
    return (
      <View style={{ flex: 1, backgroundColor: ob.bg }}>
        <StatusBar style="light" />
        <OnboardingScreen onDone={() => finish(ONBOARDED_KEY, setOnboarded)} />
      </View>
    );
  }
  if (!user && !authPrompted) {
    return (
      <View style={{ flex: 1, backgroundColor: ob.bg }}>
        <StatusBar style="light" />
        <AuthFlow initial="choice" allowGuest onDone={() => finish(AUTH_PROMPTED_KEY, setAuthPrompted)} />
      </View>
    );
  }
  if (!locationPrompted) {
    return (
      <View style={{ flex: 1, backgroundColor: ob.bg }}>
        <StatusBar style="light" />
        <LocationScreen onDone={() => finish(LOCATION_PROMPTED_KEY, setLocationPrompted)} />
      </View>
    );
  }
  return <MainApp />;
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
    backgroundColor: '#0D0E11',
  },
  screenContainer: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#111216',
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingVertical: 8,
    ...theme.shadow.card,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  cartIconWrapper: {
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    backgroundColor: theme.colors.primary,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: theme.typography.weightBold,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: theme.typography.weightMedium,
    color: theme.colors.textMuted,
  },
  tabLabelActive: {
    color: theme.colors.primary,
    fontWeight: theme.typography.weightBold,
  },
});
