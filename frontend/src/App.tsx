import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SoundProvider } from './context/SoundContext';
import { ToastProvider } from './context/ToastContext';
import { CartProvider, useCart } from './context/CartContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { SoundControlButton } from './components/SoundControlButton';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CartDrawer } from './components/CartDrawer';
import { FloatingBottomCartBar } from './components/FloatingBottomCartBar';
import { CartConfirmation } from './components/CartConfirmation';
import { SiteFooter } from './components/SiteFooter';
import { ConsentBanner } from './components/ConsentBanner';
import { pageView, track } from './utils/analytics';
import type { SitePageKind } from './pages/SitePage';
import type { LegalType } from './components/LegalModals';
import { SEOHead } from './components/SEOHead';
import { SplashIntro } from './components/SplashIntro';
import { POLICY_PATHS, POLICY_TITLES, POLICY_DESCRIPTIONS, type PolicyKind } from './config/policyPages';
import type { Order, DeliveryAddress } from './types';
import { areaStatus } from './utils/serviceArea';
import NoDeliveryNotice from './components/NoDeliveryNotice';

// Lazy-load portal and admin dashboards - customers must NEVER download admin, rider, or partner code on initial visit
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage').then(m => ({ default: m.AdminDashboardPage })));
const RiderDeliveryPage = lazy(() => import('./pages/RiderDeliveryPage').then(m => ({ default: m.RiderDeliveryPage })));
const ButcherStationPage = lazy(() => import('./pages/ButcherStationPage').then(m => ({ default: m.ButcherStationPage })));
const CustomerDashboardPage = lazy(() => import('./pages/CustomerDashboardPage').then(m => ({ default: m.CustomerDashboardPage })));
const OrderTrackingPage = lazy(() => import('./pages/OrderTrackingPage').then(m => ({ default: m.OrderTrackingPage })));
const PassportPage = lazy(() => import('./pages/PassportPage').then(m => ({ default: m.PassportPage })));
const AdminSitePanel = lazy(() => import('./components/AdminSitePanel'));
const MembershipPage = lazy(() => import('./pages/MembershipPage'));
const SitePage = lazy(() => import('./pages/SitePage').then(m => ({ default: m.SitePage })));
const PolicyPage = lazy(() => import('./pages/PolicyPage').then(m => ({ default: m.PolicyPage })));
const GroupOrderPage = lazy(() => import('./pages/GroupOrderPage').then(m => ({ default: m.GroupOrderPage })));

// Lazy-load overlay modals
const CheckoutModal = lazy(() => import('./components/CheckoutModal').then(m => ({ default: m.CheckoutModal })));
const OrderConfirmationModal = lazy(() => import('./components/OrderConfirmationModal').then(m => ({ default: m.OrderConfirmationModal })));
const LegalModal = lazy(() => import('./components/LegalModals').then(m => ({ default: m.LegalModal })));
const ContactModal = lazy(() => import('./components/ContactModal').then(m => ({ default: m.ContactModal })));
const InstallAppBanner = lazy(() => import('./components/InstallAppBanner'));
const WhatsAppButton = lazy(() => import('./components/WhatsAppButton').then(m => ({ default: m.WhatsAppButton })));
const GlassmorphicLoginGate = lazy(() => import('./components/GlassmorphicLoginGate').then(m => ({ default: m.GlassmorphicLoginGate })));
const LocationSelectorModal = lazy(() => import('./components/LocationSelectorModal').then(m => ({ default: m.LocationSelectorModal })));

const PageLoadingSpinner = () => (
  <div className="flex flex-col items-center justify-center py-20 min-h-[280px] text-center">
    <div className="w-20 h-20 rounded-full overflow-hidden bg-[#fdf3ec] border border-[#d11243]/15 shadow-sm mb-3 flex items-center justify-center animate-pulse">
      <img
        src="/images/customer-waiting.webp"
        alt="Customer checking watch while waiting"
        width="80"
        height="80"
        className="w-full h-full object-contain scale-110 mix-blend-multiply"
      />
    </div>
    <span className="text-sm font-extrabold tracking-tight text-gray-900 dark:text-white">
      BRISKET <span className="text-[#d11243]">BOX</span>
    </span>
    <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 mt-1">Loading...</span>
  </div>
);

interface RouteState {
  page: 'home' | 'catalog' | 'tracking' | 'dashboard' | 'admin' | 'rider' | 'butcher' | 'product' | 'passport' | 'group' | 'policy' | 'site' | 'membership' | 'notfound';
  sitePage?: SitePageKind;
  slug?: string;
  category?: string;
  productId?: string;
  orderId?: string;
  token?: string;
  groupCode?: string;
  policy?: PolicyKind;
}

const parseCurrentRoute = (): RouteState => {
  if (typeof window === 'undefined') return { page: 'home' };
  const pathname = window.location.pathname.replace(/\/$/, '') || '/';
  const hash = window.location.hash.replace(/^#/, '').toLowerCase();

  // Backward compatibility for hash links
  if (hash === 'rider' || pathname === '/rider') return { page: 'rider' };
  if (['partner', 'butcher'].includes(hash) || ['/partner', '/butcher'].includes(pathname)) return { page: 'butcher' };
  if (hash === 'admin' || pathname === '/admin') return { page: 'admin' };
  if (hash === 'dashboard' || pathname === '/dashboard') return { page: 'dashboard' };

  if (pathname.startsWith('/tracking') || hash === 'tracking') {
    const parts = pathname.split('/');
    return { page: 'tracking', orderId: parts[2] || '' };
  }

  if (pathname.startsWith('/passport/')) {
    return { page: 'passport', token: decodeURIComponent(pathname.split('/')[2] || '') };
  }

  if (pathname === '/group' || pathname.startsWith('/group/')) {
    const code = decodeURIComponent(pathname.split('/')[2] || '');
    return { page: 'group', groupCode: code || undefined };
  }

  if (pathname.startsWith('/category/')) {
    const rawCat = pathname.replace('/category/', '');
    const decoded = decodeURIComponent(rawCat);
    const matched = ['Chicken', 'Mutton', 'Seafood', 'Eggs', 'Ready to Cook', 'Combos'].find(c => c.toLowerCase() === decoded.toLowerCase()) || decoded;
    return { page: 'catalog', category: matched };
  }

  if (pathname.startsWith('/product/')) {
    const prodId = pathname.replace('/product/', '');
    return { page: 'product', productId: decodeURIComponent(prodId) };
  }

  if (pathname === '/catalog' || hash === 'catalog') {
    return { page: 'catalog' };
  }

  if (['/blog', '/careers', '/partners', '/testimonials'].includes(pathname)) {
    return { page: 'site', sitePage: pathname.slice(1) as SitePageKind };
  }
  if (pathname.startsWith('/blog/')) {
    return { page: 'site', sitePage: 'post', slug: decodeURIComponent(pathname.slice('/blog/'.length)) };
  }

  if (pathname === '/membership') return { page: 'membership' };

  if (pathname === '/membership') return { page: 'membership' };

  // Anything else is a mistyped or stale link, not the home page.
  const policy = (Object.keys(POLICY_PATHS) as PolicyKind[]).find(k => POLICY_PATHS[k] === pathname);
  if (policy) return { page: 'policy', policy };

  return { page: pathname === '/' || pathname === '/index.html' ? 'home' : 'notfound' };
};

const MainApp: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const { isCartOpen, setIsCartOpen } = useCart();
  const [route, setRoute] = useState<RouteState>(parseCurrentRoute);
  
  // Modals and Overlays
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authRoleHint, setAuthRoleHint] = useState<'customer' | 'admin'>('customer');
  const [authReason, setAuthReason] = useState<'checkout' | undefined>(undefined);
  // set when a visitor tapped Continue in the cart without an account; signing in then carries on to checkout
  const pendingCheckout = useRef(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [isConfirmationOpen, setIsConfirmationOpen] = useState(false);
  const [legalModalType, setLegalModalType] = useState<LegalType | null>(null);
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [isAiButcherOpen, setIsAiButcherOpen] = useState(false);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);

  // Customer Delivery Address State (saved in localStorage - null for new visitors)
  const [currentAddress, setCurrentAddress] = useState<DeliveryAddress | null>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('brisketbox_active_address');
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch  {}
      }
    }
    return null;
  });

  const [selectedCity, setSelectedCity] = useState(() => currentAddress?.city || '');
  // Delivery area (Bengaluru only for now): outside it, the shop pages show "No delivery".
  const deliveryArea = areaStatus(currentAddress, selectedCity);
  const fullWidthHome = route.page === 'home' && deliveryArea !== 'not_serviceable';
  const chosenPlace = currentAddress ? (currentAddress.area || currentAddress.city || currentAddress.pincode || '') : selectedCity;
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>(() => route.category || 'All');

  const currentTab = ['rider', 'butcher', 'admin', 'dashboard', 'tracking'].includes(route.page)
    ? (route.page as 'rider' | 'butcher' | 'admin' | 'dashboard' | 'tracking')
    : 'catalog';

  const navigate = (to: string) => {
    if (typeof window === 'undefined') return;
    window.history.pushState({ type: 'route', path: to }, '', to);
    const parsed = parseCurrentRoute();
    setRoute(parsed);
    if (parsed.category) {
      setSelectedCategory(parsed.category);
    }
    // a new page always opens at its top; the Back button still restores where the visitor was
    window.scrollTo(0, 0);
    requestAnimationFrame(() => window.scrollTo(0, 0));
  };

  const handleSelectAddress = (addr: DeliveryAddress) => {
    setCurrentAddress(addr);
    setSelectedCity(addr.city);
    localStorage.setItem('brisketbox_active_address', JSON.stringify(addr));
  };

  const handleOpenLocationModal = () => {
    window.history.pushState({ type: 'modal', name: 'location' }, '');
    setIsLocationModalOpen(true);
  };

  // one count for every page a visitor lands on
  useEffect(() => { pageView(window.location.pathname); }, [route]);

  // Synchronize browser history popstate
  useEffect(() => {
    const handlePopState = () => {
      // Step 1: If any overlay or modal is active, dismiss it
      if (isLocationModalOpen) {
        setIsLocationModalOpen(false);
        return;
      }
      if (isAiButcherOpen) {
        setIsAiButcherOpen(false);
        return;
      }
      if (isAuthOpen) {
        setIsAuthOpen(false);
        return;
      }
      if (isConfirmationOpen) {
        setIsConfirmationOpen(false);
        return;
      }
      if (isCheckoutOpen) {
        setIsCheckoutOpen(false);
        return;
      }
      if (legalModalType) {
        setLegalModalType(null);
        return;
      }
      if (isContactOpen) {
        setIsContactOpen(false);
        return;
      }
      if (isCartOpen) {
        setIsCartOpen(false);
        return;
      }

      // Step 2: Route update
      const updated = parseCurrentRoute();
      setRoute(updated);
      if (updated.category) {
        setSelectedCategory(updated.category);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isLocationModalOpen, isAiButcherOpen, isAuthOpen, isCheckoutOpen, isConfirmationOpen, legalModalType, isContactOpen, isCartOpen, setIsCartOpen]);

  // Tab switching with real URL routes
  const handleTabChange = (tab: 'home' | 'catalog' | 'tracking' | 'dashboard' | 'admin' | 'rider' | 'butcher') => {
    const pathMap: Record<string, string> = {
      home: '/',
      catalog: '/catalog',
      tracking: '/tracking',
      dashboard: '/dashboard',
      admin: '/admin',
      rider: '/rider',
      butcher: '/partner'
    };
    navigate(pathMap[tab] || '/');
  };

  const handleCategorySelect = (cat: string) => {
    setSelectedCategory(cat);
    if (cat === 'All') {
      navigate('/catalog');
    } else {
      navigate(`/category/${cat.toLowerCase()}`);
    }
  };

  const handleOpenAuth = (roleHint?: 'customer' | 'admin') => {
    setAuthRoleHint(roleHint || 'customer');
    window.history.pushState({ type: 'modal', name: 'auth' }, '');
    setIsAuthOpen(true);
  };

  const handleCloseAuth = () => {
    setIsAuthOpen(false);
    // a sign-in that finished a moment ago may still open the checkout; one that was abandoned must not
    window.setTimeout(() => { pendingCheckout.current = false; setAuthReason(undefined); }, 2500);
    if (authRoleHint === 'admin') {
      handleTabChange('admin');
    }
  };

  // Anyone can check out: signed-in customers get Cash on Delivery and Wallet, guests pay online
  const handleProceedToCheckout = () => {
    track('begin_checkout');
    window.history.pushState({ type: 'modal', name: 'checkout' }, '');
    setIsCheckoutOpen(true);
  };

  // the visitor signed in after tapping Continue in the cart: pick up where they left off
  useEffect(() => {
    if (user && pendingCheckout.current) {
      pendingCheckout.current = false;
      setAuthReason(undefined);
      track('begin_checkout');
      window.history.pushState({ type: 'modal', name: 'checkout' }, '');
      setIsCheckoutOpen(true);
    }
  }, [user]);

  const handleCloseCheckout = () => {
    setIsCheckoutOpen(false);
  };

  const handleOpenContact = () => {
    window.history.pushState({ type: 'modal', name: 'contact' }, '');
    setIsContactOpen(true);
  };

  const handleOpenLegalModal = (type: LegalType) => {
    navigate(POLICY_PATHS[type]);
    window.scrollTo(0, 0);
  };

  const handleOpenAiButcher = () => {
    window.history.pushState({ type: 'modal', name: 'butcher-concierge' }, '');
    setIsAiButcherOpen(true);
  };

  const handleCloseAiButcher = () => {
    setIsAiButcherOpen(false);
  };

  const handleOrderSuccess = (newOrder: Order) => {
    track('purchase', { transaction_id: newOrder.id, value: Number((newOrder as any).totalAmount ?? (newOrder as any).total) || 0, currency: 'INR' });
    setConfirmedOrder(newOrder);
    window.history.pushState({ type: 'modal', name: 'order-confirmation' }, '');
    setIsConfirmationOpen(true);
  };

  return (
    <div className="min-h-screen max-w-full overflow-x-hidden bg-[#f7f7f9] dark:bg-[#080c14] text-gray-800 dark:text-gray-100 flex flex-col font-sans selection:bg-[#d11243] selection:text-white transition-colors duration-300 relative">
      {/* Brand Splash Opening Animation */}
      <SplashIntro />
      
      {/* Dynamic SEO Metadata & Schema */}
      {route.page === 'notfound' ? (
        <SEOHead title="Page not found | BrisketBox" description="This page does not exist." path="/" />
      ) : route.page === 'policy' && route.policy ? (
        <SEOHead
          title={`${POLICY_TITLES[route.policy]} | BrisketBox`}
          description={POLICY_DESCRIPTIONS[route.policy]}
          path={POLICY_PATHS[route.policy]}
        />
      ) : route.page === 'product' ? null
      : route.page === 'membership' ? (
        <SEOHead title="Membership | BrisketBox" description="Membership plans for meat, seafood and egg deliveries." path="/membership" />
      )
      : route.page === 'site' ? (
        <SEOHead
          title={`${{ blog: 'Blog and insights', post: 'Blog', careers: 'Careers', partners: 'Clients and partners', testimonials: 'Customer reviews' }[route.sitePage!]} | BrisketBox`}
          description="News, careers, partners and customer reviews from BrisketBox."
          path={route.slug ? `/blog/${route.slug}` : `/${route.sitePage}`}
        />
      )
      : route.page === 'catalog' && selectedCategory && selectedCategory !== 'All' ? (
        <SEOHead 
          title={`Fresh ${selectedCategory} Cut Daily | BrisketBox`}
          description={`Order fresh ${selectedCategory.toLowerCase()} cuts delivered chilled.`}
          path={`/category/${selectedCategory.toLowerCase()}`}
        />
      ) : route.page === 'passport' ? (
        <SEOHead
          title="Freshness Passport | BrisketBox"
          description="Where and when your order was cut and packed, what it weighed, and how cold it was kept."
          path={`/passport/${route.token || ''}`}
        />
      ) : route.page === 'group' ? (
        <SEOHead
          title="Building Group Order | BrisketBox"
          description="Order fresh meat with your neighbours: one rider, one slot, lower delivery fee."
          path={route.groupCode ? `/group/${route.groupCode}` : '/group'}
        />
      ) : route.page === 'catalog' ? (
        <SEOHead
          title="Shop fresh chicken, mutton and seafood | BrisketBox"
          description="Fresh chicken, mutton, fish, prawns and eggs, cut daily and delivered chilled."
          path="/catalog"
        />
      ) : route.page === 'tracking' ? (
        <SEOHead 
          title="Order Tracking | BrisketBox"
          description="Track your fresh meat delivery status and order updates in real-time."
          path="/tracking"
        />
      ) : (
        <SEOHead 
          title="BrisketBox | Freshness, Sealed with Flavour"
          description="Fresh chicken, mutton and coastal seafood cut daily and delivered cold in reusable cold boxes."
          path="/"
        />
      )}

      {/* Top Navbar - Only rendered for Consumer Storefront */}
      {!['rider', 'butcher', 'admin'].includes(currentTab) && (
        <Navbar
          currentTab={currentTab}
          setCurrentTab={(tab) => handleTabChange(tab as any)}
          onOpenAuth={handleOpenAuth}
          selectedCity={selectedCity}
          setSelectedCity={setSelectedCity}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          currentAddress={currentAddress}
          onOpenLocationModal={handleOpenLocationModal}
          selectedCategory={selectedCategory}
          onSelectCategory={handleCategorySelect}
          isServiceable={deliveryArea !== 'not_serviceable'}
          onOpenSupport={handleOpenAiButcher}
          onNavigatePath={navigate}
          hideAnnouncementOnPhone={route.page === 'home' && deliveryArea !== 'not_serviceable'}
          hideMobileSearch={route.page === 'catalog'}
        />
      )}

      {/* Main Container. On the home page the hero runs the full width and the page below sits in its usual column. */}
      <main className={`flex-1 w-full min-w-0 ${['rider', 'butcher', 'admin'].includes(currentTab) ? 'p-0 max-w-full' : fullWidthHome ? '' : 'max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-3 sm:pt-5'}`}>
        {!['rider', 'butcher', 'admin'].includes(currentTab) && (
          <div className={fullWidthHome ? 'max-w-7xl mx-auto px-3 sm:px-6 lg:px-8' : undefined}>
            <Suspense fallback={null}>
              <InstallAppBanner showBanner={['home', 'catalog'].includes(route.page)} />
            </Suspense>
          </div>
        )}

        {deliveryArea === 'not_serviceable' && ['home', 'catalog', 'product'].includes(route.page) && (
          <NoDeliveryNotice place={chosenPlace} onChangeLocation={handleOpenLocationModal} />
        )}

        {route.page === 'notfound' && (
          <div className="max-w-xl mx-auto py-12 sm:py-20 text-center space-y-4" data-testid="not-found-page">
            <h1 className="text-2xl font-black tracking-tight text-neutral-900 dark:text-white">Page not found</h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-300">There is nothing at this web address. It may have been mistyped, or the page has moved.</p>
            <div className="flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => navigate('/')} className="btn-buy-primary min-h-[48px] px-6 rounded-xl text-sm font-bold cursor-pointer">Go to home</button>
              <button type="button" onClick={() => navigate('/catalog')} className="min-h-[48px] px-6 rounded-xl border border-neutral-300 dark:border-neutral-700 text-sm font-bold text-neutral-900 dark:text-white cursor-pointer">See all products</button>
            </div>
          </div>
        )}

        {route.page === 'membership' && (
          <Suspense fallback={<div className="min-h-[250vh] bg-[#f7f7f9]"><PageLoadingSpinner /></div>}>
            <MembershipPage onOpenAuth={() => handleOpenAuth('customer')} onNavigate={navigate} />
          </Suspense>
        )}

        {route.page === 'site' && route.sitePage && (
          <Suspense fallback={<PageLoadingSpinner />}>
            <SitePage kind={route.sitePage} slug={route.slug} onNavigate={(to) => { navigate(to); window.scrollTo(0, 0); }} />
          </Suspense>
        )}

        {route.page === 'policy' && route.policy && (
          <Suspense fallback={<PageLoadingSpinner />}>
            <PolicyPage kind={route.policy} onOpenContactForm={handleOpenContact} onNavigate={(to) => { navigate(to); window.scrollTo(0, 0); }} />
          </Suspense>
        )}

        {deliveryArea !== 'not_serviceable' && route.page === 'home' && (
          <HomePage 
            onContact={handleOpenContact}
            pincode={currentAddress?.pincode}
            onNavigateToCatalog={(cat) => {
              if (cat) setSelectedCategory(cat);
              navigate(cat && cat !== 'All' ? `/category/${cat.toLowerCase()}` : '/catalog');
            }}
            onNavigateToProduct={(productId) => navigate(`/product/${productId}`)}
          />
        )}

        {deliveryArea !== 'not_serviceable' && route.page === 'catalog' && (
          <CatalogPage
            initialCategory={selectedCategory}
            searchQuery={searchQuery}
            onSetSearchQuery={setSearchQuery}
            onNavigateToProduct={(productId) => navigate(`/product/${productId}`)}
            onNavigateHome={() => navigate('/')}
          />
        )}

        {deliveryArea !== 'not_serviceable' && route.page === 'product' && route.productId && (
          <ProductDetailPage 
            productId={route.productId}
            onNavigateHome={() => navigate('/')}
            onNavigateCatalog={() => navigate('/catalog')}
            onOpenCart={() => setIsCartOpen(true)}
            pincode={currentAddress?.pincode}
          />
        )}

        <Suspense fallback={<PageLoadingSpinner />}>
          {route.page === 'passport' && route.token && (
            <PassportPage token={route.token} onNavigateHome={() => navigate('/')} />
          )}

          {route.page === 'group' && (
            <GroupOrderPage
              code={route.groupCode}
              onNavigate={navigate}
              onOpenAuth={() => handleOpenAuth('customer')}
            />
          )}

          {currentTab === 'tracking' && (
            <OrderTrackingPage
              onSignIn={() => handleOpenAuth('customer')}
              onNavigateToCatalog={() => handleTabChange('catalog')}
              onOpenSupport={handleOpenContact}
            />
          )}

          {currentTab === 'dashboard' && (
            user ? (
              <CustomerDashboardPage 
                onNavigateToTracking={(_orderId) => {
                  handleTabChange('tracking');
                }}
                onNavigateToCatalog={() => {
                  handleTabChange('catalog');
                }}
                onOpenGroups={() => navigate('/group')}
              />
            ) : (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-8 text-center max-w-md mx-auto my-12 space-y-3">
                <h3 className="font-bold text-gray-900 dark:text-white text-sm">Please Sign In to Access Customer Dashboard</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">View previous orders, track live parcels, and download invoices.</p>
                <button
                  onClick={() => handleOpenAuth('customer')}
                  className="px-4 py-2 bg-[#d11243] hover:bg-[#b80f3b] text-white rounded-lg font-bold text-xs cursor-pointer shadow-xs"
                >
                  Sign In to Dashboard
                </button>
              </div>
            )
          )}

          {currentTab === 'admin' && (
            authLoading ? (
              <div className="min-h-screen w-full bg-[#f7f7f9] flex items-center justify-center text-xs text-neutral-600 font-semibold">
                <div className="animate-spin mr-2 w-4 h-4 border-2 border-[#d11243] border-t-transparent rounded-full" />
                <span>Checking your admin session…</span>
              </div>
            ) : user?.role === 'admin' ? (
              <AdminDashboardPage />
            ) : user?.role === 'editor' ? (
              <div className="admin-carbon admin-light max-w-4xl mx-auto p-4 space-y-3 rounded-md">
                <h1 className="text-lg font-black text-neutral-900">Website content</h1>
                <Suspense fallback={<PageLoadingSpinner />}><AdminSitePanel /></Suspense>
              </div>
            ) : (
              <div className="min-h-screen w-full bg-[#f7f7f9] flex items-center justify-center p-6">
                <div className="w-full max-w-sm bg-white border border-neutral-200 border-t-2 border-t-[#d11243] rounded-2xl shadow-sm p-6 space-y-5 text-xs text-neutral-700">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 bg-[#d11243] rounded flex items-center justify-center text-white font-bold text-xs">BB</div>
                    <div>
                      <div className="font-bold text-sm text-neutral-900">BrisketBox Operations</div>
                      <div className="text-[11px] text-neutral-500">Admin hub</div>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-semibold text-neutral-900 text-sm">Admin sign-in required</h3>
                    <p className="text-neutral-600 leading-relaxed">This area is for BrisketBox operations staff. Sign in with your admin account to manage orders, riders, shops and stock.</p>
                  </div>
                  <button
                    onClick={() => handleOpenAuth('admin')}
                    className="w-full py-2.5 bg-[#d11243] hover:bg-[#b80f3b] text-white rounded-xl font-semibold text-xs cursor-pointer transition"
                  >
                    Sign in as admin
                  </button>
                  <div className="pt-4 border-t border-neutral-200 text-[11px] text-neutral-500 space-y-2">
                    <div>Butcher or rider? Use your own portal:</div>
                    <div className="flex gap-2">
                      <a href="/partner" className="flex-1 text-center py-2 rounded-lg bg-neutral-100 border border-neutral-200 text-neutral-800 hover:bg-neutral-200 font-semibold">Partner portal</a>
                      <a href="/rider" className="flex-1 text-center py-2 rounded-lg bg-neutral-100 border border-neutral-200 text-neutral-800 hover:bg-neutral-200 font-semibold">Rider portal</a>
                    </div>
                  </div>
                </div>
              </div>
            )
          )}

          {currentTab === 'rider' && (
            <RiderDeliveryPage onBackToStore={() => handleTabChange('catalog')} />
          )}

          {currentTab === 'butcher' && (
            <ButcherStationPage onBackToStore={() => handleTabChange('catalog')} />
          )}
        </Suspense>
      </main>

      {/* Footer - Only shown for Consumer Storefront */}
      {!['rider', 'butcher', 'admin'].includes(currentTab) && (
        <SiteFooter
          onOpenLegal={handleOpenLegalModal}
          onOpenContact={() => { navigate(POLICY_PATHS.contact); window.scrollTo(0, 0); }}
          onOpenPage={(path) => { navigate(path); window.scrollTo(0, 0); }}
          onGroupOrder={() => navigate('/group')}
          onRider={() => handleTabChange('rider')}
          onPartner={() => handleTabChange('butcher')}
        />
      )}

      {/* Swiggy Style Floating Bottom Cart Bar */}
      <CartConfirmation
        isHidden={route.page === 'product' || ['rider', 'butcher', 'admin'].includes(currentTab) || isCartOpen || isCheckoutOpen || isConfirmationOpen}
      />

      <FloatingBottomCartBar
        onViewCart={() => setIsCartOpen(true)}
        isHidden={route.page === 'product' || ['rider', 'butcher', 'admin'].includes(currentTab) || isCartOpen || isCheckoutOpen || isConfirmationOpen || isLocationModalOpen || isAiButcherOpen}
      />

      {!['rider', 'butcher', 'admin'].includes(currentTab) && <ConsentBanner onOpenPrivacy={() => handleOpenLegalModal('privacy')} />}

      {/* Cart Drawer */}
      <CartDrawer onCheckout={handleProceedToCheckout} />

      <Suspense fallback={null}>
        {/* Checkout Modal */}
        {isCheckoutOpen && (
          <CheckoutModal
            isOpen={isCheckoutOpen}
            onClose={handleCloseCheckout}
            onOrderSuccess={handleOrderSuccess}
            selectedCity={selectedCity}
            currentAddress={currentAddress}
            onOpenLocationModal={handleOpenLocationModal}
            onSignIn={() => {
              // a guest who would rather sign in: close checkout, and reopen it once they are in
              setIsCheckoutOpen(false);
              pendingCheckout.current = true;
              setAuthReason('checkout');
              handleOpenAuth('customer');
            }}
          />
        )}

        {/* Location Selector Modal */}
        {isLocationModalOpen && (
          <LocationSelectorModal
            isOpen={isLocationModalOpen}
            onClose={() => setIsLocationModalOpen(false)}
            currentAddress={currentAddress}
            onSelectAddress={handleSelectAddress}
            selectedCity={selectedCity}
            onCityChange={setSelectedCity}
          />
        )}

        {/* Order Confirmation & Telemetry Modal (Figma Step 5) */}
        {isConfirmationOpen && (
          <OrderConfirmationModal
            order={confirmedOrder}
            isOpen={isConfirmationOpen}
            onClose={() => setIsConfirmationOpen(false)}
            onViewLiveTelemetry={() => {
              setIsConfirmationOpen(false);
              handleTabChange('tracking');
            }}
            onOpenCart={() => setIsCartOpen(true)}
          />
        )}

        {/* Glassmorphic Login / Register Modal (Prompted only on Checkout or Sign In click) */}
        {isAuthOpen && (
          <GlassmorphicLoginGate
            isOpen={isAuthOpen}
            isModalMode={true}
            roleHint={authRoleHint}
            reason={authReason}
            onCloseModal={handleCloseAuth}
            onUnlockGuest={() => { pendingCheckout.current = false; handleCloseAuth(); }}
          />
        )}

        {/* Legal Modals */}
        {legalModalType && (
          <LegalModal
            type={legalModalType}
            onClose={() => setLegalModalType(null)}
          />
        )}

        {/* Customer Support & Concierge Modal */}
        {isContactOpen && (
          <ContactModal
            isOpen={isContactOpen}
            onClose={() => setIsContactOpen(false)}
          />
        )}

        {/* Floating Master Butcher Concierge & WhatsApp Concierge (Rule 11: hidden if cart or checkout open) */}
        {!['rider', 'butcher', 'admin'].includes(currentTab) && (
          <WhatsAppButton 
            isChatbotOpen={isAiButcherOpen}
            onOpenChatbot={handleOpenAiButcher}
            onCloseChatbot={handleCloseAiButcher}
            onNavigateTab={handleTabChange}
            isCheckoutOpen={isCheckoutOpen}
            isProductPage={route.page === 'product'}
          />
        )}
      </Suspense>

      {/* Fixed Sound Control Button (Top-Right on All Pages & Portals) */}
      <SoundControlButton />

    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <SoundProvider>
            <ToastProvider>
              <CartProvider>
                <MainApp />
              </CartProvider>
            </ToastProvider>
          </SoundProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
