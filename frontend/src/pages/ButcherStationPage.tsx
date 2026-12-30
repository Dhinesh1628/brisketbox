import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ButcherStationSvg, ButcherSplash, ButcherLoading } from '../components/ButcherArt';
import { 
  Beef, 
  Scale, 
  Printer, 
  CheckCircle2, 
  AlertCircle, 
  ShieldCheck, 
  Clock, 
  Package, 
  RefreshCw, 
  ChevronRight,
  Scissors,
  Store,
  Flame,
  LogOut,
  Plus,
  Check,
  FileText,
  Volume2,
  VolumeX,
  Wrench,
  CheckSquare,
  Square,
  Percent,
  Search,
  IndianRupee,
  TrendingUp,
  Phone,
  Bike,
  ChevronDown,
  X,
  Truck,
  ArrowUpRight,
  Layers,
  ShoppingBag,
  Home as HomeIcon,
  User as UserIcon,
  LifeBuoy,
  PackageX
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { REGION_CONFIG } from '../config/region';
import { useOrderEvents } from '../hooks/useOrderEvents';
import EnableNotificationsButton from '../components/EnableNotificationsButton';
import OtpLoginForm from '../components/OtpLoginForm';
import { compressImageTo500KB } from '../utils/imageCompressor';
import { SUPPORT_EMAIL } from '../config/support';
import ForgotPasswordModal from '../components/ForgotPasswordModal';
import EmailCodeField from '../components/EmailCodeField';
import type { Order, Product } from '../types';
import { SERVICE_CITIES } from '../utils/serviceArea';
import { isUpcomingPreorder, UpcomingPreordersPanel, PackPhotoButton, SealLabelButton } from '../components/ShopPackTools';
import { PortalRoleLogo } from '../components/PortalRoleLogo';
import { PortalSkeleton } from '../components/PortalSkeleton';
import { PortalTips } from '../components/PortalTips';

interface ButcherStationPageProps {
  onBackToStore?: () => void;
}

/** Packed and waiting for the rider (the server records this as PACKED or READY_FOR_PICKUP). */
const stageKey = (o: Order) => String(o.lifecycleStatus || o.orderStatus || '').toUpperCase();
const isPackedStage = (o: Order) => ['PACKED', 'READY_FOR_PICKUP'].includes(stageKey(o)) || o.status === 'Cold Box Packed';
/** Handed over to the rider (or further along). */
const isLeftShopStage = (o: Order) => ['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'ARRIVED', 'ARRIVED_AT_CUSTOMER', 'DELIVERED', 'COOLER_RETURNED'].includes(stageKey(o));

/** Stages that count as a sale; cancelled, rejected and unpaid orders never do. */
const SALE_STAGES = ['PLACED', 'CONFIRMED', 'PREPARING', 'PACKED', 'READY_FOR_PICKUP', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'ARRIVED', 'ARRIVED_AT_CUSTOMER', 'DELIVERED', 'COOLER_RETURNED', 'COMPLETED'];
const istDay = (when: string | number | Date) => new Date(when).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

/** Shop's share of each order's value (server: PARTNER_PAYOUT_SHARE in /api/partner/stats). */
const PARTNER_PAYOUT_SHARE = 0.85;

export const ButcherStationPage: React.FC<ButcherStationPageProps> = ({ onBackToStore }) => {
  const { user, setAuthSession, logout } = useAuth();

  // Auth Form State (when not authenticated as partner)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isSubmittingAuth, setIsSubmittingAuth] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [regEmailCode, setRegEmailCode] = useState('');

  // Registration Form State
  const [regForm, setRegForm] = useState({
    shopName: '',
    ownerName: '',
    email: '',
    phone: '',
    password: '',
    city: 'Bengaluru',
    address: '',
    fssaiNumber: '',
    fssaiDocImage: '',
    operatingHours: '',
    description: ''
  });
  const [regSuccess, setRegSuccess] = useState<string | null>(null);

  const handleFssaiUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressedData = await compressImageTo500KB(file);
      setRegForm(prev => ({ ...prev, fssaiDocImage: compressedData }));
    } catch (err: any) {
      showNotification(err.message || 'File processing failed');
    }
  };

  // Master Store Operations State (Figma: Live Order Acceptance Master Toggle)
  const [isStoreOnline, setIsStoreOnline] = useState(true);

  // Payout requests history (paid manually by BrisketBox admin, with a transfer reference)
  const [showPayoutHistory, setShowPayoutHistory] = useState(false);
  const [payoutHistory, setPayoutHistory] = useState<any[] | null>(null);
  const loadPayoutHistory = async () => {
    setPayoutHistory(null);
    try {
      setPayoutHistory(await api.getPartnerPayoutRequests());
    } catch {
      setPayoutHistory([]);
      showNotification('Could not load payout history.');
    }
  };

  // Active Partner Dashboard Tabs (Figma: Dashboard, Orders, Inventory, Earnings, Station)
  const [partnerTab, setPartnerTab] = useState<'dashboard' | 'orders' | 'inventory' | 'earnings' | 'station' | 'profile'>('dashboard');
  
  // Orders Sub-tabs (Figma: Orders, Preparing, Ready, Picked up)
  const [orderSegmentTab, setOrderSegmentTab] = useState<'all' | 'new' | 'preparing' | 'ready' | 'pickedup'>('all');
  
  // Data State
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [showSplash, setShowSplash] = useState(() => {
    try { return !sessionStorage.getItem('bb_butcher_splash_seen'); } catch { return false; }
  });
  const finishSplash = useCallback(() => {
    try { sessionStorage.setItem('bb_butcher_splash_seen', '1'); } catch {}
    setShowSplash(false);
  }, []);
  const [packedCelebration, setPackedCelebration] = useState<{
    orderNumber: string;
    weight: string;
    sealTag: string;
    refundAmount?: number;
  } | null>(null);

  // Search & Filters
  const [ordersSearch, setOrdersSearch] = useState('');
  const [ordersQuickFilter, setOrdersQuickFilter] = useState<'all' | 'today' | 'immediate'>('all');
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryCategory, setInventoryCategory] = useState<string>('All');
  const [inventorySort, setInventorySort] = useState<'low_stock' | 'name' | 'price'>('low_stock');
  const [inventoryStockFilter, setInventoryStockFilter] = useState<'all' | 'in_stock' | 'out_of_stock'>('all');

  // Preparation Time Overrides per order (Figma: [-] 20 Mins [+])
  const [prepTimeMap, setPrepTimeMap] = useState<Record<string, number>>({});

  // Decline Order Modal State (Figma: Reject Order Confirmation)
  const [declineOrderTarget, setDeclineOrderTarget] = useState<Order | null>(null);
  const [declineReason, setDeclineReason] = useState<string>('out_of_stock');
  const [customDeclineText, setCustomDeclineText] = useState<string>('');

  // Handover to Delivery Partner Modal State (Figma: Handover to Delivery Partner)
  const [handoverTarget, setHandoverTarget] = useState<Order | null>(null);
  const [handoverPinInput, setHandoverPinInput] = useState<string>('');
  const [isSubmittingHandover, setIsSubmittingHandover] = useState(false);

  // Stock Quick-Adjust State (Figma: Tactile Stock Increment/Decrement Quick Bar)
  const [adjustingStockId, setAdjustingStockId] = useState<string | null>(null);

  // Earnings Time Range (Figma: This Week, Today, This Month, Custom)
  const [earningsPeriod, setEarningsPeriod] = useState<'week' | 'today' | 'month' | 'custom'>('week');
  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [customEndDate, setCustomEndDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [partnerStats, setPartnerStats] = useState<{
    range: string;
    gross: number;
    netPayout: number;
    availableBalance?: number;
    orderCount: number;
    avgOrderValue: number;
    onTimeRate: number | null;
    percentChange: number;
    dailyBreakdown: Array<{ day: string; val: string; height: string; active: boolean; raw: number }>;
  } | null>(null);
  const [partnerProfile, setPartnerProfile] = useState<any>(null);
  const [isSubmittingPayout, setIsSubmittingPayout] = useState(false);
  const [orderTimeouts, setOrderTimeouts] = useState<Record<string, number>>({});

  // Active Butcher Prep Terminal State
  const [weighedGrams, setWeighedGrams] = useState<number>(500);
  const [targetGrams, setTargetGrams] = useState<number>(500);
  const [selectedBatch, setSelectedBatch] = useState<string>('LOT-SURMAI-0400AM-MNG');
  const [freshSealTag, setFreshSealTag] = useState<string>('');
  const [liveTemp, setLiveTemp] = useState<number>(1.2);
  const [isPacking, setIsPacking] = useState(false);
  const [printSuccess, setPrintSuccess] = useState(false);
  const [showAddProductModal, setShowAddProductModal] = useState(false);

  // Audio Dispatch Chime (Synthesized Web Audio API)
  const [soundEnabled, setSoundEnabled] = useState(true);
  const playButcherChime = () => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const playTone = (freq: number, start: number, dur: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
        gain.gain.setValueAtTime(0.25, ctx.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + start);
        osc.stop(ctx.currentTime + start + dur);
      };
      playTone(523.25, 0.0, 0.15); // C5
      playTone(659.25, 0.16, 0.15); // E5
      playTone(783.99, 0.32, 0.25); // G5
    } catch {}
  };

  // Industrial Digital Scale Connection (Web Serial API & Calibrated Bench Mode)
  const [scaleConnectionStatus, setScaleConnectionStatus] = useState<'calibrated' | 'hardware' | 'connecting'>('calibrated');
  const [scaleMode, setScaleMode] = useState<'bench_tare' | 'hardware_serial' | 'simulation'>('bench_tare');
  const [showScaleModal, setShowScaleModal] = useState(false);
  const [isScaleStable, setIsScaleStable] = useState(true);
  const [isSimulatingStream, setIsSimulatingStream] = useState(false);

  const connectHardwareScale = async () => {
    try {
      setScaleConnectionStatus('connecting');
      if (!('serial' in navigator)) {
        showNotification('Web Serial supported on Google Chrome & Edge. Station in Calibrated Bench Tare mode.');
        setScaleConnectionStatus('calibrated');
        setScaleMode('bench_tare');
        return;
      }
      const port = await (navigator as any).serial.requestPort();
      await port.open({ baudRate: 9600 });
      setScaleConnectionStatus('hardware');
      setScaleMode('hardware_serial');
      setIsScaleStable(true);
      showNotification('✓ Industrial Digital Scale Connected via COM Port (9600 baud)');
      playButcherChime();
    } catch {
      setScaleConnectionStatus('calibrated');
      setScaleMode('bench_tare');
      setIsScaleStable(true);
      showNotification('✓ Station Operating in Calibrated Bench Tare Mode (Zero Tare Active)');
    }
  };

  const toggleScaleSimulation = () => {
    if (isSimulatingStream) {
      setIsSimulatingStream(false);
      showNotification('Digital scale feed paused.');
    } else {
      setIsSimulatingStream(true);
      setScaleConnectionStatus('calibrated');
      setScaleMode('simulation');
      showNotification('Digital Scale Active (±2g tolerance calibrated)');
      playButcherChime();
    }
  };

  useEffect(() => {
    if (!isSimulatingStream) return;
    if (!import.meta.env.DEV && import.meta.env.VITE_DEMO_MODE !== 'true') return;
    const interval = setInterval(() => {
      setWeighedGrams(prev => {
        const jitter = (Math.random() - 0.5) * 4;
        const newWeight = Math.round(targetGrams + jitter);
        return Math.max(0, newWeight);
      });
      setIsScaleStable(true);
    }, 1200);
    return () => clearInterval(interval);
  }, [isSimulatingStream, targetGrams]);

  // Thermal Barcode Label Generator Modal
  const [showThermalLabelModal, setShowThermalLabelModal] = useState(false);
  const handlePrintThermalLabel = () => {
    window.print();
    setPrintSuccess(true);
    showNotification('✓ ESC/POS 58mm Label Sent to Thermal Printer');
  };

  // Multi-Item Line Checklist State
  const [lineItemChecklist, setLineItemChecklist] = useState<Array<{
    productId: string;
    name: string;
    quantity: number;
    targetGrams: number;
    weighedGrams: number;
    batchLotId: string;
    cutStyle?: string;
    isDone: boolean;
  }>>([]);

  // Carcass Yield & Dressing Loss Waste Calculator
  const [showYieldCalculator, setShowYieldCalculator] = useState(false);
  const [carcassType, setCarcassType] = useState<'broiler' | 'mutton' | 'surmai'>('broiler');
  const [grossCarcassGrams, setGrossCarcassGrams] = useState<number>(2000);
  const [dressedCarcassGrams, setDressedCarcassGrams] = useState<number>(1480);
  const [yieldLogs, setYieldLogs] = useState<Array<{
    type: string;
    gross: number;
    dressed: number;
    lossPercent: number;
    time: string;
  }>>([
    { type: 'Live Broiler Poultry', gross: 2200, dressed: 1650, lossPercent: 25.0, time: '06:15 AM' },
    { type: 'Whole Seer Fish (Surmai)', gross: 1800, dressed: 1476, lossPercent: 18.0, time: '07:30 AM' }
  ]);

  const lossGrams = Math.max(0, grossCarcassGrams - dressedCarcassGrams);
  const yieldPercent = ((dressedCarcassGrams / (grossCarcassGrams || 1)) * 100).toFixed(1);
  const dressingLossPercent = ((lossGrams / (grossCarcassGrams || 1)) * 100).toFixed(1);

  const handleSaveYieldLog = () => {
    const newLog = {
      type: carcassType === 'broiler' ? 'Live Broiler Poultry' : carcassType === 'mutton' ? 'Whole Mutton Carcass' : 'Whole Seer Fish',
      gross: grossCarcassGrams,
      dressed: dressedCarcassGrams,
      lossPercent: parseFloat(dressingLossPercent),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setYieldLogs([newLog, ...yieldLogs]);
    showNotification(`✓ Logged Dressing Loss: ${dressingLossPercent}% (${lossGrams}g loss)`);
    setShowYieldCalculator(false);
  };

  const [newProductForm, setNewProductForm] = useState({
    name: '',
    category: 'Chicken & Poultry',
    description: 'Fresh dressed cut, cleaned and chilled.',
    price: 340,
    mrp: 380,
    unit: '1kg',
    netWeight: '1000g',
    pieces: 'Whole Bird Cut (12-14 pcs)',
    serves: 'Serves 4',
    origin: 'Local sourcing',
    cutStyle: 'Curry Cut',
    stock: 25
  });

  const showNotification = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 3500);
  };

  const rawBatches = [
    {
      id: 'LOT-SURMAI-0400AM-MNG',
      label: 'Surmai / Kingfish — Daily Catch',
      origin: 'Cleaned and chilled for delivery',
      catchTime: '04:00 AM Today',
      temp: 'Chilled'
    },
    {
      id: 'LOT-MUTTON-BLR-892',
      label: 'Goat Curry Cut',
      origin: 'Cleaned and chilled for delivery',
      catchTime: '05:30 AM Today',
      temp: 'Chilled'
    },
    {
      id: 'LOT-CHICKEN-FARM-201',
      label: 'Fresh Chicken Curry Cut',
      origin: 'Cleaned and chilled for delivery',
      catchTime: '06:00 AM Today',
      temp: 'Chilled'
    },
    {
      id: 'LOT-PRAWNS-CR-112',
      label: 'Sea Tiger Prawns',
      origin: 'Cleaned and chilled for delivery',
      catchTime: '03:45 AM Today',
      temp: 'Chilled'
    }
  ];

  // Auto-polling & sound notification
  const ordersCountRef = useRef<number>(0);

  const loadPartnerData = async (isInitial = false) => {
    try {
      if (isInitial) setLoading(true);
      const range = earningsPeriod === 'custom' ? 'week' : earningsPeriod;
      const [orderList, prodList, stats, profile] = await Promise.all([
        api.getPartnerOrders().catch(() => api.getOrders()),
        api.getPartnerProducts().catch(() => api.getProducts()),
        api.getPartnerStats(range).catch(() => null),
        api.getPartnerProfile().catch(() => null)
      ]);
      if (Array.isArray(orderList)) {
        if (orderList.length > ordersCountRef.current && ordersCountRef.current > 0) {
          playButcherChime();
          showNotification('New Customer Order Placed! Added to Prep Queue.');
        }
        ordersCountRef.current = orderList.length;
        setOrders(orderList);

        // Initialize 3-minute (180s) auto-decline countdown for incoming orders
        const newOrders = orderList.filter(o => (!o.lifecycleStatus || o.lifecycleStatus === 'CONFIRMED' || o.lifecycleStatus === 'PENDING') && o.status !== 'Cold Box Packed');
        setOrderTimeouts(prev => {
          const next = { ...prev };
          newOrders.forEach(o => {
            if (next[o.id] === undefined) {
              next[o.id] = 180;
            }
          });
          return next;
        });
      }
      if (Array.isArray(prodList)) setProducts(prodList);
      if (stats) setPartnerStats(stats);
      if (profile) {
        setPartnerProfile(profile);
        if (typeof profile.acceptingOrders === 'boolean') setIsStoreOnline(profile.acceptingOrders);
      }
    } catch (err) {
      console.error('Failed to load partner data:', err);
    } finally {
      if (isInitial) setLoading(false);
    }
  };

  // Visibility-Aware Polling (15s polling, pauses when tab is hidden)
  useEffect(() => {
    if ((user?.role === 'partner' || user?.role === 'admin') && (user.approvalStatus === 'approved' || user.role === 'admin')) {
      loadPartnerData(true);

      const handleVisibilityChange = () => {
        if (!document.hidden) {
          loadPartnerData(false);
        }
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);

      const interval = setInterval(() => {
        if (!document.hidden) {
          loadPartnerData(false);
        }
      }, 10000);

      return () => {
        clearInterval(interval);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
    }
  }, [user, earningsPeriod]);

  // Real-time SSE streaming for instant order updates (15s polling remains fallback)
  useOrderEvents({
    onOrderUpdate: () => {
      loadPartnerData(false);
    },
    enabled: Boolean(user && (user.role === 'partner' || user.role === 'admin') && (user.approvalStatus === 'approved' || user.role === 'admin'))
  });

  // Handler: Partner Login
  const handlePartnerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setIsSubmittingAuth(true);

    try {
      const data = await api.partnerLogin({ email: loginEmail, password: loginPassword });
      setAuthSession(data.user, data.token);
      showNotification(`Welcome, ${data.user.shopName || data.user.name}!`);
    } catch (err: any) {
      if (err.approvalStatus === 'pending_approval' || (err.message && err.message.toLowerCase().includes('pending approval'))) {
        setLoginError('Your partner shop application is Pending Operations Approval. Sign-in is locked until audited.');
      } else {
        setLoginError(err.message || 'Login failed. Please check your shop credentials.');
      }
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  // Handler: Partner Registration
  const handlePartnerRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setIsSubmittingAuth(true);

    try {
      const res = await api.partnerRegister({ ...regForm, emailCode: regEmailCode });
      setRegSuccess('Shop application submitted! Your account is Pending Operations Approval.');
      if (res.partner) {
        setAuthSession(res.partner, 'temp_token_pending');
      }
    } catch (err: any) {
      setLoginError(err.message || 'Registration failed.');
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  // Quick Stock Step Adjuster (Figma: Tactile Stock Increment/Decrement Quick Bar `[-] 3.4kg [+]`)
  const handleQuickAdjustStock = async (prod: Product, deltaKg: number) => {
    setAdjustingStockId(prod.id);
    const newStock = Math.max(0, parseFloat(((prod.stock || 0) + deltaKg).toFixed(1)));
    try {
      await api.updatePartnerStock(prod.id, { stock: newStock, inStock: newStock > 0 });
      setProducts(prev => prev.map(p => p.id === prod.id ? { ...p, stock: newStock, inStock: newStock > 0 } : p));
      showNotification(`✓ ${prod.name} stock set to ${newStock}kg`);
    } catch (err: any) {
      alert(err.message || 'Failed to adjust stock');
    } finally {
      setAdjustingStockId(null);
    }
  };

  // Toggle Live Visibility (Figma: Label - Toggle Active Switch)
  const handleToggleStock = async (prod: Product) => {
    const nextStock = prod.stock > 0 ? 0 : 25;
    try {
      await api.updatePartnerStock(prod.id, { stock: nextStock, inStock: nextStock > 0 });
      setProducts(prev => prev.map(p => p.id === prod.id ? { ...p, stock: nextStock, inStock: nextStock > 0 } : p));
      showNotification(`✓ ${prod.name} ${nextStock > 0 ? 'LIVE on Store' : 'PAUSED (Out of Stock)'}`);
    } catch (err: any) {
      alert(err.message || 'Failed to update stock');
    }
  };

  // Add New Cut to Partner Catalog
  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.addPartnerProduct(newProductForm);
      setProducts(prev => [created, ...prev]);
      setShowAddProductModal(false);
      showNotification(`✓ Added "${created.name}" to store cut inventory!`);
    } catch (err: any) {
      alert(err.message || 'Failed to add cut');
    }
  };

  // Stepper for Order Prep Time (Figma: [-] 20 Mins [+])
  const getOrderPrepTime = (orderId: string) => prepTimeMap[orderId] ?? 20;
  const adjustOrderPrepTime = (orderId: string, delta: number) => {
    setPrepTimeMap(prev => {
      const cur = prev[orderId] ?? 20;
      const next = Math.max(5, Math.min(90, cur + delta));
      return { ...prev, [orderId]: next };
    });
  };

  // Accept & Start Prep Action (Figma: Primary Button "Accept & Start Prep")
  const handleAcceptOrder = async (order: Order) => {
    try {
      const updated = await api.updatePartnerOrderStatus(order.id, {
        status: 'Preparing Cut',
        lifecycleStatus: 'PREPARING',
        prepTimeMins: getOrderPrepTime(order.id)
      });
      setOrders(prev => prev.map(o => o.id === updated.id ? updated : o));
      playButcherChime();
      showNotification(`✓ Order #${order.orderNumber || order.id.slice(-6).toUpperCase()} Accepted! Timer: ${getOrderPrepTime(order.id)} mins`);
      handleStartButchering(order);
    } catch (err: any) {
      alert(err.message || 'Failed to accept order');
    }
  };

  // Decline Order Modal Trigger
  const handleOpenDeclineModal = (order: Order) => {
    setDeclineOrderTarget(order);
    setDeclineReason('out_of_stock');
    setCustomDeclineText('');
  };

  // Confirm Decline (Figma: Reject Order Confirmation)
  const handleConfirmDecline = async () => {
    if (!declineOrderTarget) return;
    try {
      const reasonLabel = 
        declineReason === 'out_of_stock' ? 'Out of Stock' :
        declineReason === 'scale_offline' ? 'Digital Scale / Equipment Offline' :
        declineReason === 'rush_hour' ? 'Orders May Not Be Ready on Time' :
        customDeclineText || 'Operational Reason';

      // The server hands a declined order to the next shop (it is not cancelled for the customer),
      // so it simply leaves this shop's queue.
      await api.updatePartnerOrderStatus(declineOrderTarget.id, {
        status: 'Cancelled by Store',
        lifecycleStatus: 'CANCELLED',
        declineReason: reasonLabel
      });

      setOrders(prev => prev.filter(o => o.id !== declineOrderTarget.id));
      showNotification(`Order #${declineOrderTarget.orderNumber || declineOrderTarget.id.slice(-6).toUpperCase()} Declined (${reasonLabel}).`);
      setDeclineOrderTarget(null);
    } catch (err: any) {
      alert(err.message || 'Failed to decline order');
    }
  };

  // Handover to Delivery Partner (Figma: Handover to Delivery Partner)
  const handleOpenHandoverModal = (order: Order) => {
    setHandoverTarget(order);
    setHandoverPinInput('');
  };

  const handleConfirmHandover = async () => {
    if (!handoverTarget) return;
    const code = handoverPinInput.trim();
    if (!code || code.length !== 4) {
      alert('Please enter the 4-digit pickup code shown on the rider’s app screen.');
      return;
    }
    try {
      setIsSubmittingHandover(true);
      const res = await api.handoverPartnerOrder(handoverTarget.id, {
        pickupCode: code
      });
      const updated = res.order || res;

      setOrders(prev => prev.map(o => o.id === updated.id ? updated : o));
      playButcherChime();
      showNotification(`✓ Order #${handoverTarget.orderNumber || handoverTarget.id.slice(-6).toUpperCase()} Handed over to Courier!`);
      setHandoverTarget(null);
      setHandoverPinInput('');
    } catch (err: any) {
      alert(err.message || 'Pickup code verification failed');
    } finally {
      setIsSubmittingHandover(false);
    }
  };

  // KDS Butchering Prep Terminal
  const handleStartButchering = (order: Order) => {
    setSelectedOrder(order);
    const firstItem = order.items[0];
    setFreshSealTag(order.sealTag || '');
    setLiveTemp(1.2);
    setPrintSuccess(false);

    const nameLower = (firstItem?.name || '').toLowerCase();
    if (nameLower.includes('mutton')) setSelectedBatch('LOT-MUTTON-BLR-892');
    else if (nameLower.includes('prawn')) setSelectedBatch('LOT-PRAWNS-CR-112');
    else if (nameLower.includes('chicken')) setSelectedBatch('LOT-CHICKEN-FARM-201');
    else setSelectedBatch('LOT-SURMAI-0400AM-MNG');

    // Multi-Item Line Checklist Generation
    const checklist = (order.items || []).map((it, idx) => {
      let tGrams = 500;
      if (it.netWeight?.includes('1kg') || it.netWeight?.includes('1000g') || it.unit?.includes('1kg')) tGrams = 1000;
      else if (it.netWeight?.includes('800g')) tGrams = 800;
      else if (it.netWeight?.includes('250g')) tGrams = 250;

      const itemLower = (it.name || '').toLowerCase();
      let b = 'LOT-SURMAI-0400AM-MNG';
      if (itemLower.includes('mutton') || itemLower.includes('lamb')) b = 'LOT-MUTTON-BLR-892';
      else if (itemLower.includes('prawn')) b = 'LOT-PRAWNS-CR-112';
      else if (itemLower.includes('chicken')) b = 'LOT-CHICKEN-FARM-201';

      // Target is the whole line (pack size x quantity); the butcher enters what was actually packed.
      const lineTarget = tGrams * (Number(it.quantity) || 1);
      return {
        productId: it.productId || `prod_${idx}`,
        name: it.name,
        quantity: it.quantity,
        targetGrams: lineTarget,
        weighedGrams: lineTarget,
        batchLotId: b,
        cutStyle: it.cutStyle || 'Master Cut',
        isDone: false
      };
    });
    const totalTarget = checklist.reduce((sum, item) => sum + item.targetGrams, 0) || 500;
    setTargetGrams(totalTarget);
    setWeighedGrams(typeof order.weighedWeight === 'number' ? order.weighedWeight : totalTarget);
    setLineItemChecklist(checklist);
  };

  const handleToggleItemCheck = (idx: number) => {
    setLineItemChecklist(prev => prev.map((item, i) => i === idx ? { ...item, isDone: !item.isDone } : item));
  };

  const handleCompletePrep = async () => {
    if (!selectedOrder) return;
    try {
      setIsPacking(true);
      const updated = await api.updatePartnerOrderStatus(selectedOrder.id, {
        status: 'Cold Box Packed',
        lifecycleStatus: 'READY_FOR_PICKUP',
        weighedWeight: `${weighedGrams}g`,
        sealTag: freshSealTag || undefined,
        batchLotId: selectedBatch,
        // Single-item orders use the main scale reading for that item.
        itemPrepList: lineItemChecklist.length === 1
          ? [{ ...lineItemChecklist[0], weighedGrams }]
          : lineItemChecklist
      });
      if (updated.weightAdjustment?.amount) {
        showNotification(`Packed under the ordered weight: ₹${updated.weightAdjustment.amount} refunded to the customer.`);
      }

      setOrders(prev => prev.map(o => o.id === updated.id ? updated : o));
      playButcherChime();
      const ordNum = selectedOrder.orderNumber || selectedOrder.id.slice(-6).toUpperCase();
      setPackedCelebration({
        orderNumber: ordNum,
        weight: `${weighedGrams}g`,
        sealTag: updated.sealTag || 'Issued',
        refundAmount: updated.weightAdjustment?.amount
      });
      setSelectedOrder(null);
    } catch (err: any) {
      alert(err.message || 'Failed to complete butcher preparation');
    } finally {
      setIsPacking(false);
    }
  };

  const weightDiff = weighedGrams - targetGrams;
  const weightPercent = ((weightDiff / targetGrams) * 100).toFixed(1);
  const isWithinTolerance = Math.abs(parseFloat(weightPercent)) <= 5.0;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (packedCelebration) { setPackedCelebration(null); return; }
      if (showThermalLabelModal) { setShowThermalLabelModal(false); return; }
      if (showAddProductModal) { setShowAddProductModal(false); return; }
      if (showYieldCalculator) { setShowYieldCalculator(false); return; }
      if (showScaleModal) { setShowScaleModal(false); return; }
      if (selectedOrder) { setSelectedOrder(null); return; }
      if (handoverTarget) { setHandoverTarget(null); return; }
      if (declineOrderTarget) { setDeclineOrderTarget(null); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [packedCelebration, showThermalLabelModal, showAddProductModal, showYieldCalculator, showScaleModal, selectedOrder, handoverTarget, declineOrderTarget]);

  // Pipeline order classification
  // Pre-orders for a later day wait in the pre-order plan until their delivery day.
  const newIncomingOrders = orders.filter(o =>
    !isUpcomingPreorder(o) &&
    (!o.lifecycleStatus || o.lifecycleStatus === 'CONFIRMED' || o.lifecycleStatus === 'PENDING') &&
    o.status !== 'Cold Box Packed' &&
    o.status !== 'Delivered' &&
    o.status !== 'Cancelled by Store'
  );

  // Repeating butcher alert chime while there are unaccepted incoming orders
  useEffect(() => {
    if (newIncomingOrders.length === 0 || !soundEnabled) return;
    const chimeLoop = setInterval(() => {
      playButcherChime();
    }, 2500);
    return () => clearInterval(chimeLoop);
  }, [newIncomingOrders.length, soundEnabled]);

  // 3-Minute Auto-Decline Countdown for Incoming Orders (Display Only, Server Enforces)
  useEffect(() => {
    if (newIncomingOrders.length === 0) return;
    const timer = setInterval(() => {
      setOrderTimeouts(prev => {
        const next = { ...prev };
        let hasExpired = false;
        newIncomingOrders.forEach(ord => {
          const assignedAtMs = ord.partnerAssignedAt ? new Date(ord.partnerAssignedAt).getTime() : (ord.createdAt ? new Date(ord.createdAt).getTime() : Date.now());
          const elapsedSec = Math.floor((Date.now() - assignedAtMs) / 1000);
          const rem = Math.max(0, 180 - elapsedSec);
          next[ord.id] = rem;
          if (rem === 0 && prev[ord.id] !== 0) {
            hasExpired = true;
          }
        });
        if (hasExpired) {
          // Trigger partner data reload so server's auto-decline syncs to client
          loadPartnerData(false);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [newIncomingOrders]);

  const preparingOrders = orders.filter(o => 
    o.lifecycleStatus === 'PREPARING' || 
    (o.status && o.status.toLowerCase().includes('preparing'))
  );

  const readyOrders = orders.filter(o => isPackedStage(o));

  const pickedUpOrders = orders.filter(o => isLeftShopStage(o));

  // Filtered orders according to search & quick chips
  const filteredOrders = orders.filter(o => {
    if (isUpcomingPreorder(o)) return false;
    if (orderSegmentTab === 'new' && !newIncomingOrders.some(x => x.id === o.id)) return false;
    if (orderSegmentTab === 'preparing' && !preparingOrders.some(x => x.id === o.id)) return false;
    if (orderSegmentTab === 'ready' && !readyOrders.some(x => x.id === o.id)) return false;
    if (orderSegmentTab === 'pickedup' && !pickedUpOrders.some(x => x.id === o.id)) return false;

    if (ordersSearch.trim()) {
      const q = ordersSearch.toLowerCase();
      const matchId = (o.orderNumber || o.id).toLowerCase().includes(q);
      const matchCust = (o.customerName || '').toLowerCase().includes(q);
      const matchItem = (o.items || []).some(it => it.name.toLowerCase().includes(q));
      if (!matchId && !matchCust && !matchItem) return false;
    }

    if (ordersQuickFilter === 'today') {
      const todayStr = new Date().toDateString();
      if (!o.createdAt || new Date(o.createdAt).toDateString() !== todayStr) return false;
    }

    if (ordersQuickFilter === 'immediate') {
      const isUrgent = (o.items || []).some(it => it.name.toLowerCase().includes('ribeye') || it.name.toLowerCase().includes('mutton'));
      if (!isUrgent && orderSegmentTab === 'new') return false;
    }

    return true;
  });

  // Filtered Inventory
  const filteredProducts = products.filter(p => {
    if (inventoryCategory !== 'All' && p.category !== inventoryCategory) return false;
    if (inventoryStockFilter === 'in_stock' && p.stock <= 0) return false;
    if (inventoryStockFilter === 'out_of_stock' && p.stock > 0) return false;
    if (inventorySearch.trim()) {
      const q = inventorySearch.toLowerCase();
      return p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q) || (p.origin || '').toLowerCase().includes(q);
    }
    return true;
  }).sort((a, b) => {
    if (inventorySort === 'low_stock') return (a.stock || 0) - (b.stock || 0);
    if (inventorySort === 'price') return (b.price || 0) - (a.price || 0);
    return a.name.localeCompare(b.name);
  });

  // Metrics
  const today = istDay(new Date());
  const todaySales = orders.filter(o => SALE_STAGES.includes(stageKey(o)) && o.createdAt && istDay(o.createdAt) === today);
  const todayTotalRevenue = todaySales
    .reduce((sum, o) => sum + (o.total || o.totalAmount || 0), 0);

  // Shop's share of sales (must match PARTNER_PAYOUT_SHARE on the server).
  const netPayout = Math.round(todayTotalRevenue * PARTNER_PAYOUT_SHARE);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const splashEl = showSplash ? <ButcherSplash onDone={finishSplash} /> : null;

  // =========================================================================
  // AUTHENTICATION & ONBOARDING GATE (When not authenticated as Partner/Admin)
  // =========================================================================
  if (!user || (user.role !== 'partner' && user.role !== 'admin')) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#f6f6f7] text-slate-900 flex flex-col font-sans selection:bg-rose-200">
        {splashEl}
        {isSubmittingAuth && authMode === 'login' && <ButcherLoading label="Signing you in…" />}

        {/* Illustrated header */}
        <div className="bg-gradient-to-b from-rose-100 via-rose-50 to-rose-50 pt-4 pb-14 px-4">
          <div className="max-w-md mx-auto flex items-center justify-between">
            <span className="font-black text-base tracking-tight text-slate-900">
              Brisket<span className="text-[#d11243]">Box</span> <span className="text-[#d11243] font-bold text-sm">Partner</span>
            </span>
            {onBackToStore && (
              <button
                onClick={onBackToStore}
                className="text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center gap-1 cursor-pointer bg-white/70 px-2.5 py-1.5 rounded-full"
              >
                <Store className="w-3.5 h-3.5 text-[#d11243]" />
                <span>Store</span>
              </button>
            )}
          </div>
          <ButcherStationSvg animate className="w-60 max-w-[70%] h-auto mx-auto mt-5" />
        </div>

        <main className="relative flex-1 max-w-md w-full mx-auto px-4 -mt-10 pb-10 space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div>
              <h1 className="text-2xl font-black text-slate-900">{authMode === 'login' ? 'Welcome back' : 'Become a BrisketBox partner'}</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {authMode === 'login'
                  ? 'Sign in to see, cut and pack your orders.'
                  : 'Register your meat & seafood store on BrisketBox.'}
              </p>
            </div>

            <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
              <button
                onClick={() => { setAuthMode('login'); setLoginError(null); }}
                className={`flex-1 py-2 rounded-lg transition cursor-pointer ${
                  authMode === 'login' ? 'bg-[#d11243] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign in
              </button>
              <button
                onClick={() => { setAuthMode('register'); setLoginError(null); }}
                className={`flex-1 py-2 rounded-lg transition cursor-pointer ${
                  authMode === 'register' ? 'bg-[#d11243] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Register
              </button>
            </div>
          </div>

          {loginError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          {regSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{regSuccess}</span>
            </div>
          )}

          {authMode === 'login' ? (
            <form onSubmit={handlePartnerLogin} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold text-xs mb-1.5">Email</label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="yourshop@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-[#d11243] focus:ring-2 focus:ring-rose-100 shadow-xs transition"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold text-xs mb-1.5">Password</label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-[#d11243] focus:ring-2 focus:ring-rose-100 shadow-xs transition"
                />
                <div className="flex justify-end mt-1.5">
                  <button type="button" onClick={() => setForgotOpen(true)} className="text-[11px] font-bold text-[#d11243] hover:underline cursor-pointer">
                    Forgot password?
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmittingAuth}
                className="w-full py-3 bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold rounded-xl transition cursor-pointer disabled:opacity-50 shadow-md flex items-center justify-center gap-2"
              >
                {isSubmittingAuth ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Scissors className="w-4 h-4" />}
                <span>Log in</span>
              </button>
              <OtpLoginForm role="partner" />
              <ForgotPasswordModal
                isOpen={forgotOpen}
                onClose={() => setForgotOpen(false)}
                role="partner"
                initialIdentifier={loginEmail}
                onReset={(id) => { setLoginEmail(id); setLoginPassword(''); }}
              />
            </form>
          ) : (
            <form onSubmit={handlePartnerRegister} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-bold text-xs mb-1.5">Butcher Shop / Brand Name</label>
                <input
                  type="text"
                  required
                  value={regForm.shopName}
                  onChange={(e) => setRegForm({ ...regForm, shopName: e.target.value })}
                  placeholder="Partner Butcher Shop & Poultry Hub"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 text-[#0f172a] focus:outline-none focus:border-[#d11243] focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-700 font-bold text-xs mb-1.5">Owner Name</label>
                  <input
                    type="text"
                    required
                    value={regForm.ownerName}
                    onChange={(e) => setRegForm({ ...regForm, ownerName: e.target.value })}
                    placeholder="Master Butcher"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 text-[#0f172a] focus:outline-none focus:border-[#d11243] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold text-xs mb-1.5">Phone Number</label>
                  <input
                    type="tel"
                    required
                    value={regForm.phone}
                    onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                    placeholder="+91 98800 00000"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 text-[#0f172a] focus:outline-none focus:border-[#d11243] focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-700 font-bold text-xs mb-1.5">Business Email</label>
                  <input
                    type="email"
                    required
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                    placeholder="shop@partner.in"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 text-[#0f172a] focus:outline-none focus:border-[#d11243] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold text-xs mb-1.5">Password</label>
                  <input
                    type="password"
                    required
                    value={regForm.password}
                    onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 text-[#0f172a] focus:outline-none focus:border-[#d11243] focus:bg-white"
                  />
                </div>
              </div>

              <EmailCodeField email={regForm.email} code={regEmailCode} onCodeChange={setRegEmailCode} />

              <div>
                <label className="block text-slate-700 font-bold text-xs mb-1.5" htmlFor="shop-city">City</label>
                <select
                  id="shop-city"
                  value={regForm.city}
                  onChange={(e) => setRegForm({ ...regForm, city: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 text-[#0f172a] focus:outline-none focus:border-[#d11243] focus:bg-white"
                >
                  {SERVICE_CITIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <p className="text-[11px] text-gray-500 mt-1">You will get orders from customers in this city only.</p>
              </div>

              <div>
                <label className="block text-slate-700 font-bold text-xs mb-1.5">Shop Address</label>
                <input
                  type="text"
                  required
                  value={regForm.address}
                  onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                  placeholder={`Shop no., street, area, ${REGION_CONFIG.city}`}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 text-[#0f172a] focus:outline-none focus:border-[#d11243] focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-slate-700 font-bold text-xs">FSSAI License No.</label>
                    {regForm.fssaiNumber.length === 14 && /^\d+$/.test(regForm.fssaiNumber) ? (
                      <span className="text-[11px] text-emerald-600 font-bold">✓ 14-Digit</span>
                    ) : regForm.fssaiNumber.length > 0 ? (
                      <span className="text-[11px] text-[#b80f3b] font-semibold">{regForm.fssaiNumber.length}/14</span>
                    ) : null}
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={14}
                    value={regForm.fssaiNumber}
                    onChange={(e) => setRegForm({ ...regForm, fssaiNumber: e.target.value.replace(/\D/g, '') })}
                    placeholder="14-Digit FSSAI License"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 text-slate-900 font-mono focus:outline-none focus:border-[#d11243] focus:bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold text-xs mb-1.5">Operating Hours</label>
                  <input
                    type="text"
                    value={regForm.operatingHours}
                    onChange={(e) => setRegForm({ ...regForm, operatingHours: e.target.value })}
                    placeholder="e.g. 6:00 AM - 9:00 PM"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 text-[#0f172a] focus:outline-none focus:border-[#d11243] focus:bg-white text-xs"
                  />
                </div>
              </div>

              {/* FSSAI Certificate Upload */}
              <div className="p-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-700 text-[11px] flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-slate-500" />
                    <span>FSSAI License Certificate</span>
                  </div>
                  <p className="text-[11px] text-slate-400">PDF copy or photo scan</p>
                </div>
                <label className="cursor-pointer px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-50 shadow-xs">
                  {regForm.fssaiDocImage ? '✓ Uploaded' : 'Upload FSSAI'}
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={handleFssaiUpload}
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={isSubmittingAuth}
                className="w-full py-3 bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold rounded-xl transition cursor-pointer disabled:opacity-50 shadow-md flex items-center justify-center gap-2 mt-2"
              >
                {isSubmittingAuth ? <RefreshCw className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                <span>Submit Shop Application</span>
              </button>
            </form>
          )}
        </main>
      </div>
    );
  }

  // =========================================================================
  // PENDING APPROVAL VIEW
  // =========================================================================
  if (user?.role !== 'admin' && user?.approvalStatus === 'pending_approval') {
    return (
      <div className="min-h-screen bg-[#f7f7f9] text-[#0f172a] flex flex-col font-sans">
        <header className="bg-white border-b border-gray-200 px-4 py-3 shadow-xs">
          <div className="max-w-md mx-auto flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Store className="w-5 h-5 text-[#d11243]" />
              <span className="font-black text-sm text-[#0f172a]">BrisketBox Butcher Station</span>
            </div>
            <button
              onClick={logout}
              className="text-xs font-bold text-rose-500 hover:text-rose-600 cursor-pointer flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-md w-full mx-auto px-4 py-8 flex flex-col items-center justify-center text-center space-y-4">
          <div className="w-16 h-16 rounded-3xl bg-rose-50 border border-rose-200 flex items-center justify-center text-[#b80f3b] shadow-xs">
            <Clock className="w-8 h-8 animate-pulse" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-lg font-black text-slate-900">Partner Verification in Progress</h2>
            <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
              Hello <strong className="text-slate-900">{user.name}</strong>, your partner application for <strong className="text-[#8f0a2c]">{user.shopName || 'your butcher station'}</strong> is undergoing legal and food safety audit.
            </p>
          </div>

          {/* Shop Details Card */}
          <div className="p-4 rounded-xl bg-white border border-gray-200 shadow-xs text-left text-xs space-y-2.5 w-full">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <span className="text-slate-500">Shop ID:</span>
              <span className="font-mono text-slate-900 font-bold">{user.shopId || user.id}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Application Status:</span>
              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-[#7a0a27] font-bold text-[11px] border border-rose-200">
                PENDING OPERATIONS AUDIT
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500">FSSAI License:</span>
              <span className="font-mono text-slate-800 font-medium">
                {user.fssaiNumber ? `Lic: ${user.fssaiNumber}` : 'Not provided'}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Operating Region:</span>
              <span className="text-slate-800 font-medium">{REGION_CONFIG.city} Hub</span>
            </div>
          </div>

          {/* Verification Checklist */}
          <div className="p-4 rounded-xl bg-white border border-gray-200 shadow-xs text-left text-xs w-full space-y-2">
            <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Onboarding Audit Checklist</div>
            
            <div className="flex items-center justify-between py-1 border-b border-gray-100">
              <span className="flex items-center gap-1.5 text-slate-600">
                {user.fssaiNumber ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <Clock className="w-3.5 h-3.5 text-[#d11243]" />}
                <span>FSSAI licence number</span>
              </span>
              <span className={`font-semibold text-[11px] px-2 py-0.5 rounded-md ${user.fssaiNumber ? 'text-emerald-700 bg-emerald-50' : 'text-[#7a0a27] bg-rose-50'}`}>
                {user.fssaiNumber ? user.fssaiNumber : 'Not provided'}
              </span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-gray-100">
              <span className="flex items-center gap-1.5 text-slate-600">
                {(user as any).fssaiDocId || (user as any).fssaiDocUrl ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <Clock className="w-3.5 h-3.5 text-[#d11243]" />}
                <span>FSSAI certificate photo</span>
              </span>
              <span className={`font-semibold text-[11px] px-2 py-0.5 rounded-md ${(user as any).fssaiDocId || (user as any).fssaiDocUrl ? 'text-emerald-700 bg-emerald-50' : 'text-[#7a0a27] bg-rose-50'}`}>
                {(user as any).fssaiDocId || (user as any).fssaiDocUrl ? 'Uploaded' : 'Not uploaded'}
              </span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-gray-100">
              <span className="flex items-center gap-1.5 text-slate-600">
                {user.upiId || user.bankAccountNumber ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <Clock className="w-3.5 h-3.5 text-[#d11243]" />}
                <span>Payout details (UPI / bank)</span>
              </span>
              <span className={`font-semibold text-[11px] px-2 py-0.5 rounded-md ${user.upiId || user.bankAccountNumber ? 'text-emerald-700 bg-emerald-50' : 'text-[#7a0a27] bg-rose-50'}`}>
                {user.upiId || user.bankAccountNumber ? 'Added' : 'Not added'}
              </span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="flex items-center gap-1.5 text-slate-600">
                {false ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <Clock className="w-3.5 h-3.5 text-[#d11243]" />}
                <span>Operations review</span>
              </span>
              <span className={`font-semibold text-[11px] px-2 py-0.5 rounded-md ${false ? 'text-emerald-700 bg-emerald-50' : 'text-[#7a0a27] bg-rose-50'}`}>
                {false ? '' : 'In progress'}
              </span>
            </div>
          </div>

          {/* Support contact (shown only when VITE_SUPPORT_EMAIL is configured) */}
          {SUPPORT_EMAIL && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-left text-[11px] text-[#5c071d] w-full flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-bold">Questions about your application?</div>
              <div className="text-[#8f0a2c] break-all">{SUPPORT_EMAIL}</div>
            </div>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="shrink-0 px-2.5 py-1 bg-[#b80f3b] hover:bg-[#8f0a2c] text-white font-bold rounded-lg text-xs"
            >
              Email us
            </a>
          </div>
          )}

          {actionNotice && (
            <div role="status" className="w-full p-3 rounded-xl bg-slate-900 text-white text-xs font-semibold text-center">{actionNotice}</div>
          )}

          <div className="flex gap-2 w-full pt-2">
            <button
              onClick={async () => {
                // Straight after sign-up there is no real session yet (pending accounts get no token),
                // so check by signing in with the details just entered.
                if (!regForm.password) {
                  window.location.reload();
                  return;
                }
                try {
                  const data = await api.partnerLogin({ email: regForm.email.trim(), password: regForm.password });
                  setAuthSession(data.user, data.token);
                } catch (err: any) {
                  showNotification(err.approvalStatus === 'pending_approval'
                    ? 'Audit still in progress. Central operations will approve shortly.'
                    : err.message || 'Could not check your status. Please try again.');
                }
              }}
              className="flex-1 py-2.5 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer transition flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Check Approval Status</span>
            </button>
            <button
              onClick={logout}
              className="px-4 py-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-bold cursor-pointer hover:bg-rose-100 transition"
            >
              Sign Out
            </button>
          </div>
        </main>
      </div>
    );
  }

  // =========================================================================
  // APPROVED BUTCHER PARTNER DASHBOARD (Complete Figma System)
  // =========================================================================
  const toggleStoreOnline = async () => {
    const next = !isStoreOnline;
    setIsStoreOnline(next);
    try {
      await api.setPartnerStoreStatus(next);
      showNotification(next ? 'Store is now LIVE for customer orders!' : 'Store paused: no new orders will be sent to you.');
    } catch (err: any) {
      setIsStoreOnline(!next);
      showNotification(`Could not update store status: ${err.message || 'network error'}`);
    }
  };
  const lowStockCount = products.filter(p => (p.stock || 0) < 10).length;
  const firstName = user.name ? user.name.split(' ')[0] : 'there';
  const TAB_TITLES: Record<string, string> = { orders: 'Orders', inventory: 'Cut inventory', earnings: 'Earnings & payouts', station: 'Station tare & scale', profile: 'Profile' };
  const brandBtn = 'bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold rounded-xl transition cursor-pointer';
  const storeSwitch = (
    <button
      type="button"
      role="switch"
      aria-checked={isStoreOnline}
      aria-label={isStoreOnline ? 'Pause new orders' : 'Start taking orders'}
      onClick={toggleStoreOnline}
      className={`relative w-14 h-8 rounded-full shrink-0 transition cursor-pointer ${isStoreOnline ? 'bg-emerald-500' : 'bg-slate-300'}`}
    >
      <span className={`absolute top-1 w-6 h-6 rounded-full bg-white shadow transition-all ${isStoreOnline ? 'left-7' : 'left-1'}`} />
    </button>
  );

  return (
    <div className="min-h-screen w-full portal-app overflow-x-hidden bg-[#f6f6f7] text-[#0f172a] flex flex-col font-sans selection:bg-[#d11243] selection:text-white pb-28">
      {splashEl}
      
      {/* Crimson header: greeting and the live-orders switch on Home, a slim title bar on other tabs */}
      <header className="bg-[#d11243] text-white px-4 pt-4 pb-5 rounded-b-3xl shadow-sm">
        <div className="max-w-2xl mx-auto space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <PortalRoleLogo role={user.role} portal="butcher" className="w-4 h-4 text-white" />
              </span>
              <span className="font-black text-sm tracking-tight truncate">{user.shopName || 'BrisketBox Butcher'}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <EnableNotificationsButton compactOnMobile />
              <button
                onClick={() => setSoundEnabled(!soundEnabled)}
                aria-label={soundEnabled ? 'Turn order sound off' : 'Turn order sound on'}
                className="p-2 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
              {onBackToStore && (
                <button
                  onClick={onBackToStore}
                  aria-label="Back to customer store"
                  className="p-2 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
                >
                  <Store className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {partnerTab === 'dashboard' ? (
            <>
              <div>
                <h1 className="text-2xl font-black leading-tight">{greeting}, {firstName}!</h1>
                <p className="text-sm text-rose-50 truncate">{user.address || 'Ready to cut fresh orders today?'}</p>
              </div>
              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-white text-slate-900 shadow-sm">
                <span className={`w-3 h-3 rounded-full shrink-0 ${isStoreOnline ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                <div className="flex-1 min-w-0">
                  <span className="block font-black text-sm">{isStoreOnline ? 'Shop is taking orders' : 'Orders are paused'}</span>
                  <span className="block text-[11px] text-slate-500">
                    {isStoreOnline ? `${newIncomingOrders.length} new · ${preparingOrders.length} being cut` : 'Switch on to receive new orders'}
                  </span>
                </div>
                {storeSwitch}
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <h1 className="text-xl font-black leading-tight">{TAB_TITLES[partnerTab]}</h1>
              <button
                onClick={toggleStoreOnline}
                className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
              >
                <span className={`w-2.5 h-2.5 rounded-full ${isStoreOnline ? 'bg-emerald-400' : 'bg-slate-300'}`} />
                {isStoreOnline ? 'Taking orders' : 'Paused'}
              </button>
            </div>
          )}
        </div>
      </header>

            {/* Main Container */}
      <main className="flex-1 max-w-2xl w-full mx-auto px-4 pt-4 space-y-4 min-w-0">
        
        {loading && partnerTab !== 'profile' && <PortalSkeleton />}

        {/* Action Notice Toast */}
        {actionNotice && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 shadow-sm tab-enter">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{actionNotice}</span>
            </div>
            <button onClick={() => setActionNotice(null)} className="text-emerald-700 hover:text-emerald-900 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ========================================================================= */}
        {/* SCREEN 1: PARTNER DASHBOARD (Figma Frame: nodeId=1132:1967)               */}
        {/* ========================================================================= */}
        {!loading && partnerTab === 'dashboard' && (
          <div className="space-y-4 tab-enter">
            
            <PortalTips
              storageKey="brisketbox_tips_butcher"
              title="How your shop app works"
              steps={[
                'New orders chime here. Tap Accept & Start Prep within 3 minutes.',
                'Cut, weigh and pack the order, then mark it packed.',
                'The rider gets a pickup PIN from you. Keep stock numbers updated in Inventory.'
              ]}
            />

            {/* Hero Revenue Bento Card (Figma Node: 1165:778) */}
            <div className="relative overflow-hidden bg-[#d11243] text-white rounded-2xl p-5 shadow-md">
              {/* Decorative cleaver watermark pattern */}
              <div className="absolute -bottom-6 -right-4 opacity-15 pointer-events-none">
                <Beef className="w-44 h-44 text-white rotate-12" />
              </div>

              <div className="relative z-10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold tracking-wider text-rose-100 uppercase">
                    TODAY'S GROSS SALES
                  </span>
                  <div className="bg-white/20 backdrop-blur-xs px-2.5 py-0.5 rounded-full flex items-center gap-1 text-[11px] font-bold text-white">
                    <TrendingUp className="w-3 h-3" />
                    <span>{partnerStats?.percentChange !== undefined ? `${partnerStats.percentChange >= 0 ? '+' : ''}${partnerStats.percentChange}% vs previous ${earningsPeriod === 'today' ? 'day' : earningsPeriod === 'month' ? 'month' : 'week'}` : 'Live Metrics'}</span>
                  </div>
                </div>

                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-black tracking-tight">
                    ₹{todayTotalRevenue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                  <span className="text-xs text-rose-100 font-medium">
                    / {todaySales.length} customer order{todaySales.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="pt-2 border-t border-white/20 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-rose-100">Net Estimated Payout: </span>
                    <span className="font-bold text-white">₹{netPayout.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                  <span className="text-[11px] text-rose-200">Paid when you request a payout</span>
                </div>
              </div>
            </div>

            {/* Fulfillment Pipeline Counters (3-Up Grid) (Figma Node: 1165:797) */}
            <div className="grid grid-cols-3 gap-3">
              
              {/* Pending Action Required */}
              <div 
                onClick={() => { setPartnerTab('orders'); setOrderSegmentTab('new'); }}
                className="bg-white rounded-2xl p-3 border border-slate-200 relative overflow-hidden shadow-sm hover:border-[#d11243] cursor-pointer transition"
              >
                <div className="absolute top-0 left-0 right-0 h-1 bg-[#d11243]" />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-gray-500 uppercase">Pending</span>
                  <div className="w-2 h-2 rounded-full bg-[#d11243] animate-pulse" />
                </div>
                <div className="mt-1 text-lg font-black text-[#d11243]">
                  {newIncomingOrders.length} New
                </div>
                <div className="text-[11px] text-gray-500 font-medium truncate">
                  Needs cut trim
                </div>
              </div>

              {/* In Butcher Queue / Preparing */}
              <div 
                onClick={() => { setPartnerTab('orders'); setOrderSegmentTab('preparing'); }}
                className="bg-white rounded-2xl p-3 border border-slate-200 relative overflow-hidden shadow-sm hover:border-[#d11243] cursor-pointer transition"
              >
                <div className="absolute top-0 left-0 right-0 h-1 bg-[#d11243]" />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-gray-500 uppercase">Preparing</span>
                  <div className="w-2 h-2 rounded-full bg-[#d11243]" />
                </div>
                <div className="mt-1 text-lg font-black text-[#0f172a]">
                  {preparingOrders.length} Active
                </div>
                <div className="text-[11px] text-gray-500 font-medium truncate">
                  Prep & scale tare
                </div>
              </div>

              {/* Ready / Dispatched */}
              <div 
                onClick={() => { setPartnerTab('orders'); setOrderSegmentTab('ready'); }}
                className="bg-white rounded-2xl p-3 border border-slate-200 relative overflow-hidden shadow-sm hover:border-emerald-500 cursor-pointer transition"
              >
                <div className="absolute top-0 left-0 right-0 h-1 bg-emerald-600" />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-gray-500 uppercase">Ready / Sent</span>
                  <div className="w-2 h-2 rounded-full bg-emerald-600" />
                </div>
                <div className="mt-1 text-lg font-black text-[#0f172a]">
                  {readyOrders.length + pickedUpOrders.length} Ready
                </div>
                <div className="text-[11px] text-emerald-700 font-bold truncate">
                  {pickedUpOrders.length} handed to riders
                </div>
              </div>
            </div>

            {/* Quick Actions 2x2 Grid (Figma Node: 1165:826) */}
            <div className="grid grid-cols-2 gap-3">
              
              {/* Manage Orders Tile */}
              <div 
                onClick={() => { setPartnerTab('orders'); setOrderSegmentTab('all'); }}
                className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm hover:border-gray-300 transition cursor-pointer flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-lg bg-[#d11243] flex items-center justify-center text-white">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  {newIncomingOrders.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#d11243] text-white text-[11px] font-black">
                      {newIncomingOrders.length}
                    </span>
                  )}
                </div>
                <div className="mt-2">
                  <div className="font-bold text-xs text-[#0f172a]">Manage Orders</div>
                  <div className="text-[11px] text-[#d11243] font-semibold">
                    {newIncomingOrders.length} Action Required
                  </div>
                </div>
              </div>

              {/* Add New Cut Tile */}
              <div
                onClick={() => setShowAddProductModal(true)}
                className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm hover:border-[#d11243] transition cursor-pointer flex flex-col justify-between"
              >
                <div className="w-9 h-9 rounded-xl bg-rose-50 flex items-center justify-center text-[#d11243]">
                  <Plus className="w-5 h-5" />
                </div>
                <div className="mt-2">
                  <div className="font-bold text-xs text-[#0f172a]">Add new cut</div>
                  <div className="text-[11px] text-gray-500">List a product with photo and price</div>
                </div>
              </div>

              {/* Low Stock Tile */}
              <div
                onClick={() => { setPartnerTab('inventory'); setInventorySort('low_stock'); }}
                className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm hover:border-[#d11243] transition cursor-pointer flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-xl bg-rose-50 flex items-center justify-center text-[#d11243]">
                    <PackageX className="w-5 h-5" />
                  </div>
                  {lowStockCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#d11243] text-white text-[11px] font-black">{lowStockCount}</span>
                  )}
                </div>
                <div className="mt-2">
                  <div className="font-bold text-xs text-[#0f172a]">Low stock</div>
                  <div className={`text-[11px] ${lowStockCount > 0 ? 'text-[#d11243] font-semibold' : 'text-gray-500'}`}>
                    {lowStockCount > 0 ? `${lowStockCount} cut${lowStockCount === 1 ? '' : 's'} to refill` : 'Everything is stocked'}
                  </div>
                </div>
              </div>

              {/* Order History Tile */}
              <div 
                onClick={() => { setPartnerTab('orders'); setOrderSegmentTab('pickedup'); }}
                className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm hover:border-gray-300 transition cursor-pointer flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-lg bg-gray-100 flex items-center justify-center text-gray-700">
                    <Clock className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-bold text-gray-400">
                    {pickedUpOrders.length}
                  </span>
                </div>
                <div className="mt-2">
                  <div className="font-bold text-xs text-[#0f172a]">Order History</div>
                  <div className="text-[11px] text-gray-500">
                    {pickedUpOrders.length} Dispatched
                  </div>
                </div>
              </div>

              {/* Payout Details Tile */}
              <div 
                onClick={() => setPartnerTab('earnings')}
                className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm hover:border-gray-300 transition cursor-pointer flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-lg bg-rose-100 flex items-center justify-center text-[#8f0a2c]">
                    <IndianRupee className="w-5 h-5" />
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-gray-400" />
                </div>
                <div className="mt-2">
                  <div className="font-bold text-xs text-[#0f172a]">Payout Details</div>
                  <div className="text-[11px] text-gray-500">Request a payout anytime</div>
                </div>
              </div>

              {/* Scale Tare & Bench Support Tile */}
              <div 
                onClick={() => setShowScaleModal(true)}
                className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm hover:border-gray-300 transition cursor-pointer flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-lg bg-gray-100 flex items-center justify-center text-gray-700">
                    <Scale className="w-5 h-5" />
                  </div>
                </div>
                <div className="mt-2">
                  <div className="font-bold text-xs text-[#0f172a]">Weighing scale</div>
                  <div className="text-[11px] text-gray-500">
                    {scaleConnectionStatus === 'hardware' ? 'USB scale connected' : 'Enter weights by hand'}
                  </div>
                </div>
              </div>
            </div>

            {/* Urgent Orders Section (Figma Node: 1165:861) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-[#0f172a]">Urgent Cut Orders</h2>
                  {newIncomingOrders.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#d11243] text-white text-[11px] font-bold">
                      {newIncomingOrders.length} Pending
                    </span>
                  )}
                </div>

                <button
                  onClick={() => { setPartnerTab('orders'); setOrderSegmentTab('new'); }}
                  className="text-xs font-bold text-[#d11243] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>View All</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {newIncomingOrders.length === 0 ? (
                <div className="bg-white rounded-2xl p-6 border border-slate-200 text-center space-y-2 text-gray-500">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                  <p className="text-xs font-bold text-[#0f172a]">All orders prepped & up to date!</p>
                  <p className="text-[11px]">New customer orders will chime instantly here.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {newIncomingOrders.slice(0, 3).map((order) => {
                    const prepMins = getOrderPrepTime(order.id);
                    return (
                      <div key={order.id} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
                        
                        {/* Order Header */}
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-xs text-[#0f172a]">
                                Order #{order.orderNumber || order.id.slice(-6).toUpperCase()}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[11px] font-black flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#d11243] animate-ping" />
                                <span>Incoming Alert</span>
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-rose-50 text-[#5c071d] border border-rose-200 text-[11px] font-mono font-bold flex items-center gap-1">
                                <Clock className="w-3 h-3 text-[#8f0a2c]" />
                                <span>
                                  {Math.floor((orderTimeouts[order.id] !== undefined ? orderTimeouts[order.id] : 180) / 60)}:
                                  {((orderTimeouts[order.id] !== undefined ? orderTimeouts[order.id] : 180) % 60).toString().padStart(2, '0')}
                                </span>
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-gray-700 mt-0.5">{order.customerName}</p>
                          </div>

                          <div className="text-right">
                            <div className="text-sm font-black text-[#0f172a]">
                              ₹{(order.total || order.totalAmount || 0).toLocaleString('en-IN')}
                            </div>
                            <span className="text-[11px] text-gray-500 font-bold">{order.deliveryType === 'express' ? 'Express delivery' : 'Scheduled delivery'}</span>
                          </div>
                        </div>

                        {/* Butcher Specs Items Box (Figma Node: 1165:886) */}
                        <div className="bg-gray-50 rounded-lg p-2.5 space-y-1.5 border border-gray-100">
                          {(order.items || []).map((it, idx) => (
                            <div key={idx} className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-2">
                                <span className="px-1.5 py-0.5 bg-gray-200 rounded text-[11px] font-bold text-gray-700">
                                  {it.quantity}x
                                </span>
                                <span className="font-medium text-gray-800 truncate max-w-xs">
                                  {it.name} {it.cutStyle ? `(${it.cutStyle})` : ''}
                                </span>
                              </div>
                              <span className="text-[11px] font-bold text-gray-500">
                                {it.netWeight || it.unit || '500g'}
                              </span>
                            </div>
                          ))}
                        </div>

                        {/* Prep Time Stepper (Figma Node: 1165:903) */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-gray-600 uppercase">Set Preparation Time</label>
                          <div className="bg-gray-100 rounded-lg px-3 py-1 flex items-center justify-between">
                            <button
                              onClick={() => adjustOrderPrepTime(order.id, -5)}
                              className="w-7 h-7 bg-white rounded shadow-sm font-bold text-gray-700 flex items-center justify-center hover:bg-gray-50 cursor-pointer"
                            >
                              -
                            </button>
                            <span className="text-xs font-bold text-[#0f172a]">
                              {prepMins} Mins
                            </span>
                            <button
                              onClick={() => adjustOrderPrepTime(order.id, 5)}
                              className="w-7 h-7 bg-white rounded shadow-sm font-bold text-gray-700 flex items-center justify-center hover:bg-gray-50 cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        {/* Action Buttons (Figma Node: 1165:915) */}
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            onClick={() => handleAcceptOrder(order)}
                            className="flex-1 py-3 bg-[#d11243] hover:bg-[#b80f3b] text-white rounded-xl text-sm font-bold transition cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
                          >
                            <Scissors className="w-3.5 h-3.5" />
                            <span>Accept & Start Prep</span>
                          </button>

                          <button
                            onClick={() => handleOpenDeclineModal(order)}
                            className="px-3 py-2.5 border border-[#d11243] text-[#d11243] hover:bg-rose-50 rounded-xl text-xs font-bold transition cursor-pointer"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Revenue Bento Card with dynamic range and real SVG Bar Chart */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[11px] font-bold text-gray-400 tracking-wider uppercase block">
                    {earningsPeriod.toUpperCase()} REVENUE
                  </span>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span className="text-xl font-black text-[#0f172a]">
                      ₹{partnerStats?.gross != null ? partnerStats.gross.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : todayTotalRevenue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    <span className="text-[11px] font-bold text-emerald-600">
                      {partnerStats?.percentChange !== undefined ? `${partnerStats.percentChange >= 0 ? '+' : ''}${partnerStats.percentChange}%` : '—'}
                    </span>
                  </div>
                </div>
                <span className="px-2 py-1 bg-gray-100 rounded-full text-[11px] font-bold text-gray-600">
                  Avg. Payout ₹{partnerStats?.avgOrderValue != null ? partnerStats.avgOrderValue.toLocaleString('en-IN') : '0'}
                </span>
              </div>

              {/* Real SVG Bar Chart from Partner Stats */}
              <div className="space-y-1">
                <div className="h-24 w-full flex items-end justify-between gap-2 pt-4 px-2">
                  {(partnerStats?.dailyBreakdown || [
                    { day: 'M', height: '20%', val: '₹0', active: false, raw: 0 },
                    { day: 'T', height: '20%', val: '₹0', active: false, raw: 0 },
                    { day: 'W', height: '20%', val: '₹0', active: false, raw: 0 },
                    { day: 'T', height: '20%', val: '₹0', active: false, raw: 0 },
                    { day: 'F', height: '20%', val: '₹0', active: false, raw: 0 },
                    { day: 'S', height: '20%', val: '₹0', active: false, raw: 0 },
                    { day: 'Today', height: '20%', val: `₹${todayTotalRevenue}`, active: true, raw: todayTotalRevenue }
                  ]).map((bar, i) => (
                    <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
                      <div className="w-full bg-gray-100 rounded-t h-20 flex items-end justify-center p-0.5 relative">
                        <div 
                          style={{ height: bar.height }}
                          className={`w-full rounded-t transition-all duration-500 ${
                            bar.active ? 'bg-[#d11243]' : 'bg-slate-700 hover:bg-slate-900'
                          }`}
                        />
                        <div className="opacity-0 group-hover:opacity-100 absolute -top-6 bg-black text-white text-[11px] px-1 rounded transition pointer-events-none whitespace-nowrap">
                          {bar.val}
                        </div>
                      </div>
                      <span className={`text-[11px] font-bold ${bar.active ? 'text-[#d11243]' : 'text-gray-500'}`}>
                        {bar.day}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-500">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded bg-[#d11243]" />
                    <span>
                      {(() => {
                        const peak = (partnerStats?.dailyBreakdown || []).reduce((max, d) => (d.raw > max.raw ? d : max), { day: 'Today', val: `₹${todayTotalRevenue}`, raw: todayTotalRevenue });
                        return peak && peak.raw > 0 ? `${peak.day} Peak: ${peak.val}` : 'Peak: —';
                      })()}
                    </span>
                  </div>
                  <span>{partnerStats ? partnerStats.orderCount : orders.length} orders this period</span>
                </div>
              </div>
            </div>

            {/* Recent Dispatches Live Feed (Figma Node: 1165:965) */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#0f172a]">Recent Orders</h2>
              </div>

              <div className="divide-y divide-gray-100">
                {orders.slice(0, 4).map((o, idx) => (
                  <div key={o.id || idx} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                        <Bike className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-[#0f172a]">#{o.orderNumber || o.id.slice(-6).toUpperCase()}</span>
                          <span className="text-gray-500">• {o.customerName}</span>
                        </div>
                        <p className="text-[11px] text-gray-500 truncate max-w-xs">
                          {(o.items || []).map(it => it.name).join(', ') || 'Chilled Cuts'}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="font-bold text-[#0f172a]">
                        ₹{(o.total || o.totalAmount || 0).toLocaleString('en-IN')}
                      </div>
                      {(() => {
                        const st = String(o.orderStatus || o.lifecycleStatus || '').toUpperCase();
                        const [label, tone] =
                          st === 'DELIVERED' || st === 'COOLER_RETURNED' ? ['Delivered', 'bg-gray-100 text-gray-600']
                          : st === 'CANCELLED' ? ['Cancelled', 'bg-rose-50 text-rose-700']
                          : ['OUT_FOR_DELIVERY', 'ARRIVED', 'PICKED_UP'].includes(st) ? ['On the way', 'bg-emerald-50 text-emerald-700']
                          : st === 'PACKED' || st === 'READY_FOR_PICKUP' ? ['Packed, awaiting rider', 'bg-rose-50 text-[#7a0a27]']
                          : st === 'PREPARING' || st === 'QUALITY_CHECK' ? ['Cutting', 'bg-rose-50 text-[#7a0a27]']
                          : ['New order', 'bg-rose-50 text-[#d11243]'];
                        return <span className={`text-[11px] font-black px-2 py-0.5 rounded-full ${tone}`}>{label}</span>;
                      })()}
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* SCREEN 2: ORDERS MANAGEMENT QUEUE (Figma Nodes: 1132:2370 & 1148:488)     */}
        {/* ========================================================================= */}
        {!loading && partnerTab === 'orders' && (
          <div className="space-y-4 tab-enter">
            <UpcomingPreordersPanel orders={orders} />
            
            {/* Order Pulse & Audio Alert Banner (Figma Node: 1165:1184) */}
            <div className="bg-[#d11243] text-white p-3.5 rounded-xl shadow-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="relative w-9 h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                  <Volume2 className="w-5 h-5 text-white" />
                  <span className="absolute top-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border border-white" />
                </div>
                <div>
                  <div className="font-black text-sm">
                    {newIncomingOrders.length} Incoming Cut Orders
                  </div>
                  <p className="text-[11px] text-rose-100 font-medium">
                    Accept order to begin preparation
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSoundEnabled(!soundEnabled)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition cursor-pointer"
                title={soundEnabled ? 'Mute alert chime' : 'Unmute alert chime'}
              >
                {soundEnabled ? <Volume2 className="w-4 h-4 text-white" /> : <VolumeX className="w-4 h-4 text-rose-200" />}
              </button>
            </div>

            {/* Segmented Status Tabs (Figma Node: 1165:1200) */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {[
                { key: 'all', label: 'All Orders', count: orders.length },
                { key: 'new', label: 'New Orders', count: newIncomingOrders.length },
                { key: 'preparing', label: 'Preparing', count: preparingOrders.length },
                { key: 'ready', label: 'Ready', count: readyOrders.length },
                { key: 'pickedup', label: 'Picked up', count: pickedUpOrders.length }
              ].map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setOrderSegmentTab(tab.key as any)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
                    orderSegmentTab === tab.key
                      ? 'bg-[#d11243] text-white shadow-sm'
                      : 'bg-white hover:bg-gray-100 text-gray-700 border border-slate-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[11px] font-black ${
                    orderSegmentTab === tab.key ? 'bg-white text-[#d11243]' : 'bg-gray-100 text-gray-700'
                  }`}>
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Search & Filter Bar (Figma Node: 1165:1222) */}
            <div className="flex items-center gap-2">
              <div className="flex-1 bg-white rounded-full border border-slate-200 px-3.5 py-2 flex items-center gap-2 shadow-sm">
                <Search className="w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={ordersSearch}
                  onChange={(e) => setOrdersSearch(e.target.value)}
                  placeholder="Search by order ID, customer, or meat cut..."
                  className="w-full text-xs bg-transparent focus:outline-none text-[#0f172a]"
                />
                {ordersSearch && (
                  <button onClick={() => setOrdersSearch('')} className="text-gray-400 hover:text-black">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Quick Filter Ribbon (Figma Node: 1165:1229) */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => setOrdersQuickFilter('all')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                    ordersQuickFilter === 'all' ? 'bg-[#d11243] text-white' : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  All
                </button>
                <button
                  onClick={() => setOrdersQuickFilter('today')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                    ordersQuickFilter === 'today' ? 'bg-[#d11243] text-white' : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  Today
                </button>
                <button
                  onClick={() => setOrdersQuickFilter('immediate')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                    ordersQuickFilter === 'immediate' ? 'bg-[#d11243] text-white' : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  Immediate Prep
                </button>
              </div>
            </div>

            {/* Orders Feed */}
            {filteredOrders.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-2 text-gray-500">
                <Package className="w-10 h-10 text-gray-400 mx-auto" />
                <p className="text-xs font-bold text-[#0f172a]">No orders found for selected status filter.</p>
                <p className="text-[11px]">Select another tab or clear search filters.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOrders.map((order) => {
                  const prepMins = getOrderPrepTime(order.id);
                  const isNew = (!order.lifecycleStatus || order.lifecycleStatus === 'CONFIRMED' || order.lifecycleStatus === 'PENDING') && order.status !== 'Cold Box Packed';
                  const isPreparing = order.lifecycleStatus === 'PREPARING';
                  const isReady = isPackedStage(order);
                  const isPickedUp = isLeftShopStage(order);

                  return (
                    <div 
                      key={order.id} 
                      className={`bg-white rounded-2xl border relative overflow-hidden shadow-sm transition space-y-3 ${
                        isNew ? 'border-rose-200 p-4' : isPreparing ? 'border-rose-200 p-4' : 'border-slate-200 p-4'
                      }`}
                    >
                      {/* Top Urgency Accent Bar (Figma Node: 1165:1536) */}
                      <div className={`absolute top-0 left-0 right-0 h-1 ${
                        isNew ? 'bg-[#d11243]' : isPreparing ? 'bg-[#d11243]' : isReady ? 'bg-emerald-500' : 'bg-gray-300'
                      }`} />

                      {/* Order Context Header */}
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-sm text-[#0f172a]">
                              Order #{order.orderNumber || order.id.slice(-6).toUpperCase()}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                              isNew ? 'bg-rose-100 text-rose-800' : isPreparing ? 'bg-rose-100 text-[#7a0a27]' : isReady ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-700'
                            }`}>
                              {order.lifecycleStatus || order.status}
                            </span>
                            {order.groupOrderId && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-gray-100 text-gray-800">
                                Group · {order.groupBuilding || order.groupCode}
                              </span>
                            )}
                            {order.isPreorder && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-gray-100 text-gray-800">
                                Pre-order{order.specialDayName ? ` · ${order.specialDayName}` : ''}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 text-xs text-gray-500 mt-1">
                            <span className="font-semibold text-gray-800">{order.customerName}</span>
                            <span>•</span>
                            <span>{order.customerPhone || 'Phone not provided'}</span>
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-base font-black text-[#0f172a]">
                            ₹{(order.total || order.totalAmount || 0).toLocaleString('en-IN')}
                          </div>
                          {(() => {
                            const isCod = /cod|cash/i.test(String(order.paymentMethod || ''));
                            const paid = order.paymentStatus === 'PAID';
                            const [label, tone] = isCod ? ['Cash on delivery', 'text-[#7a0a27] bg-rose-50']
                              : paid ? ['Paid online', 'text-emerald-700 bg-emerald-50'] : ['Payment pending', 'text-gray-600 bg-gray-100'];
                            return <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${tone}`}>{label}</span>;
                          })()}
                        </div>
                      </div>

                      {/* Items & Cuts Checklist (Figma Node: 1165:1557) */}
                      <div className="space-y-1.5">
                        {(order.items || []).map((it, idx) => (
                          <div key={idx} className="bg-gray-50 rounded-lg p-2.5 flex items-center justify-between border border-gray-100">
                            <div className="flex items-center gap-2.5">
                              <span className="w-6 h-6 rounded bg-gray-200 text-gray-800 text-xs font-black flex items-center justify-center shrink-0">
                                {it.quantity}x
                              </span>
                              <div>
                                <span className="font-bold text-xs text-[#0f172a] block">{it.name}</span>
                                <span className="text-[11px] text-gray-500">
                                  {it.cutStyle ? `${it.cutStyle} • ` : ''}{it.netWeight || it.unit || '500g cut'}
                                </span>
                              </div>
                            </div>
                            <span className="text-xs font-bold text-gray-700">
                              ₹{(it.price * it.quantity).toLocaleString('en-IN')}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Customer Delivery Notes / Special Instructions */}
                      {(order.deliveryNotes || (order as any).notes || order.addressDetails?.instructions) && (
                        <div className="bg-rose-50/70 border border-rose-200/60 rounded-lg p-2.5 flex items-start gap-2 text-xs">
                          <Scissors className="w-4 h-4 text-[#8f0a2c] shrink-0 mt-0.5" />
                          <div>
                            <span className="text-[11px] font-bold text-[#5c071d] tracking-wider uppercase block">
                              CUSTOMER SPECIAL INSTRUCTIONS
                            </span>
                            <span className="font-medium text-rose-950">
                              "{order.deliveryNotes || (order as any).notes || order.addressDetails?.instructions}"
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Assigned Rider Info (when rider is assigned by automated dispatch) */}
                      {order.assignedRider && (
                        <div className="bg-emerald-50/70 border border-emerald-200/60 rounded-lg p-2.5 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold shrink-0">
                              <Bike className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-emerald-950">
                                  {order.assignedRider.fullName || order.assignedRider.firstName}
                                </span>
                                <span className="text-[11px] font-black bg-emerald-200 text-emerald-900 px-1 rounded">
                                  ID VERIFIED
                                </span>
                              </div>
                              <span className="text-[11px] text-emerald-800">
                                {order.assignedRider.vehicle} • ETA {order.assignedRider.estimatedArrival}
                              </span>
                            </div>
                          </div>

                          <div className="text-right">
                            <span className="text-[11px] text-emerald-800 font-bold block">Assigned Courier</span>
                            <span className="text-[11px] text-gray-500">Verify at Handover</span>
                          </div>
                        </div>
                      )}

                      {/* Action Toolbar by Lifecycle State */}
                      <div className="pt-1 flex items-center justify-between gap-2">
                        
                        {/* If New Order: Accept or Decline with Prep Timer */}
                        {isNew && (
                          <div className="w-full flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-bold text-gray-500 uppercase">Prep Time:</span>
                              <div className="bg-gray-100 rounded-lg px-2 py-1 flex items-center gap-2">
                                <button
                                  onClick={() => adjustOrderPrepTime(order.id, -5)}
                                  className="w-5 h-5 bg-white rounded shadow-sm font-bold text-gray-700 flex items-center justify-center hover:bg-gray-50 cursor-pointer"
                                >
                                  -
                                </button>
                                <span className="text-xs font-bold text-[#0f172a] min-w-12 text-center">
                                  {prepMins} Mins
                                </span>
                                <button
                                  onClick={() => adjustOrderPrepTime(order.id, 5)}
                                  className="w-5 h-5 bg-white rounded shadow-sm font-bold text-gray-700 flex items-center justify-center hover:bg-gray-50 cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleOpenDeclineModal(order)}
                                className="px-3 py-2 border border-[#d11243] text-[#d11243] hover:bg-rose-50 rounded-xl text-xs font-bold transition cursor-pointer"
                              >
                                Decline
                              </button>

                              <button
                                onClick={() => handleAcceptOrder(order)}
                                className="flex-1 sm:flex-none px-4 py-3 bg-[#d11243] hover:bg-[#b80f3b] text-white rounded-xl text-sm font-bold transition cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
                              >
                                <Scissors className="w-3.5 h-3.5" />
                                <span>Accept & Start Prep</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* If Preparing: Open Scale Tare Terminal or Mark Ready */}
                        {isPreparing && (
                          <div className="w-full flex items-center justify-between gap-2">
                            <button
                              onClick={() => handleStartButchering(order)}
                              className="px-3 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 shadow-xs"
                            >
                              <Scale className="w-3.5 h-3.5 text-rose-400" />
                              <span>Open Prep & Scale Tare Terminal</span>
                            </button>

                            <button
                              onClick={async () => {
                                const updated = await api.updatePartnerOrderStatus(order.id, {
                                  status: 'Cold Box Packed',
                                  lifecycleStatus: 'READY_FOR_PICKUP'
                                });
                                setOrders(prev => prev.map(o => o.id === updated.id ? updated : o));
                                playButcherChime();
                                showNotification(`✓ Order #${order.orderNumber || order.id.slice(-6).toUpperCase()} marked Ready for Courier!`);
                              }}
                              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-xs"
                            >
                              Order Ready
                            </button>
                          </div>
                        )}

                        {/* If Ready: Handover to Courier Button */}
                        {isReady && (
                          <div className="w-full flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs text-emerald-800 font-bold">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              <span>Packed & Sealed in Cold Box</span>
                            </div>

                            <button
                              onClick={() => handleOpenHandoverModal(order)}
                              className="px-4 py-2 bg-[#d11243] hover:bg-[#b80f3b] text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-xs flex items-center gap-1.5"
                            >
                              <Bike className="w-3.5 h-3.5" />
                              <span>Handover to Courier</span>
                            </button>
                          </div>
                        )}
                        {isReady && (
                          <div className="w-full flex flex-wrap items-start gap-2">
                            <PackPhotoButton
                              order={order}
                              onUploaded={packPhotoId => {
                                setOrders(prev => prev.map(o => o.id === order.id ? { ...o, packPhotoId } : o));
                                showNotification('Pack photo added. The customer can see it now.');
                              }}
                            />
                            <SealLabelButton order={order} />
                          </div>
                        )}

                        {/* If Picked Up: Dispatched info */}
                        {isPickedUp && (
                          <div className="w-full flex items-center justify-between text-xs text-gray-500">
                            <div className="flex items-center gap-1.5">
                              <Truck className="w-4 h-4 text-emerald-600" />
                              <span>In Transit to Customer with Insulated Cold Box</span>
                            </div>
                            <span className="font-bold text-gray-700">Dispatched</span>
                          </div>
                        )}

                      </div>
                    </div>
                  );
                })}
              </div>
            )}

          </div>
        )}

        {/* ========================================================================= */}
        {/* SCREEN 3: PRODUCT INVENTORY LIST (Figma Frame: nodeId=1132:5413)          */}
        {/* ========================================================================= */}
        {!loading && partnerTab === 'inventory' && (
          <div className="space-y-4 tab-enter">
            
            {/* Search & Filter Header */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
              <div className="flex-1 bg-white rounded-full border border-slate-200 px-3.5 py-2 flex items-center gap-2 shadow-sm">
                <Search className="w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={inventorySearch}
                  onChange={(e) => setInventorySearch(e.target.value)}
                  placeholder="Search cuts, steaks, fillets, poultry..."
                  className="w-full text-xs bg-transparent focus:outline-none text-[#0f172a]"
                />
                {inventorySearch && (
                  <button onClick={() => setInventorySearch('')} className="text-gray-400 hover:text-black">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowAddProductModal(true)}
                  className="px-3 py-2 rounded-xl bg-[#d11243] hover:bg-[#b80f3b] text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Cut</span>
                </button>
              </div>
            </div>

            {/* Category Navigation Pills (Figma Node: 1165:2230) */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {[
                { name: 'All', count: products.length },
                { name: 'Beef & Steaks', count: products.filter(p => p.category === 'Beef & Steaks').length },
                { name: 'Mutton & Lamb', count: products.filter(p => p.category === 'Mutton & Lamb').length },
                { name: 'Chicken & Poultry', count: products.filter(p => p.category === 'Chicken & Poultry').length },
                { name: 'Fish & Seafood', count: products.filter(p => p.category === 'Fish & Seafood').length },
                { name: 'Eggs', count: products.filter(p => p.category === 'Eggs').length }
              ].map(cat => (
                <button
                  key={cat.name}
                  onClick={() => setInventoryCategory(cat.name)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
                    inventoryCategory === cat.name
                      ? 'bg-[#d11243] text-white shadow-sm'
                      : 'bg-white hover:bg-gray-100 text-gray-700 border border-slate-200'
                  }`}
                >
                  <span>{cat.name}</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[11px] font-black ${
                    inventoryCategory === cat.name ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-700'
                  }`}>
                    {cat.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Sort & Status Secondary Bar (Figma Node: 1165:1906) */}
            <div className="flex items-center justify-between text-xs text-gray-600 pt-1">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setInventorySort(prev => prev === 'low_stock' ? 'price' : 'low_stock')}
                  className="bg-white px-3 py-1.5 rounded-lg border border-slate-200 font-bold flex items-center gap-1 hover:border-gray-300 cursor-pointer"
                >
                  <span>Sort: {inventorySort === 'low_stock' ? 'Stock: Low to High' : 'Price: High to Low'}</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={() => setInventoryStockFilter(prev => prev === 'all' ? 'out_of_stock' : prev === 'out_of_stock' ? 'in_stock' : 'all')}
                  className="bg-white px-3 py-1.5 rounded-lg border border-slate-200 font-bold flex items-center gap-1 hover:border-gray-300 cursor-pointer"
                >
                  <span>Status: {inventoryStockFilter === 'all' ? 'All Statuses' : inventoryStockFilter === 'out_of_stock' ? 'Out of Stock' : 'In Stock'}</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>

              <span className="text-[11px] font-medium text-gray-500">
                {filteredProducts.length} Cuts Active
              </span>
            </div>

            {/* Product Inventory Cards (Figma Nodes: 1165:1922, 1165:1978) */}
            <div className="space-y-3">
              {filteredProducts.map((prod) => {
                const isOutOfStock = (prod.stock || 0) <= 0;
                const isLowStock = !isOutOfStock && (prod.stock || 0) < 10;
                const skuCode = `SKU #${prod.category.slice(0, 2).toUpperCase()}-${prod.id.slice(-4).toUpperCase()}`;

                return (
                  <div 
                    key={prod.id} 
                    className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm relative overflow-hidden space-y-3"
                  >
                    {/* Visual Status Indicator Bar on Edge (Figma Node: 1165:1923, 1165:1979) */}
                    <div className={`absolute top-0 bottom-0 left-0 w-1.5 ${
                      isOutOfStock ? 'bg-[#ba1a1a]' : isLowStock ? 'bg-[#f59e0b]' : 'bg-[#16a34a]'
                    }`} />

                    <div className="flex gap-3 pl-1">
                      {/* Product Thumbnail */}
                      <div className="w-20 h-20 rounded-xl bg-gray-100 overflow-hidden relative shrink-0 border border-gray-100">
                        <img 
                          src={prod.imageUrl || prod.image || '/images/products/prod_1.webp'} 
                          alt={prod.name} 
                          className="w-full h-full object-cover"
                        />
                        {isOutOfStock && (
                          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                            <span className="px-1.5 py-0.5 rounded bg-[#ba1a1a] text-white text-[11px] font-black uppercase">
                              Sold Out
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Details */}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-gray-400 tracking-wider uppercase">
                            {skuCode}
                          </span>

                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                              Chilled Fresh
                            </span>
                          </div>
                        </div>

                        <h3 className="font-bold text-sm text-[#0f172a] truncate">{prod.name}</h3>
                        <p className="text-[11px] text-gray-500 truncate">{prod.category} • {prod.cutStyle || 'Master Cut'}</p>

                        <div className="flex items-baseline gap-1 text-sm font-black text-[#d11243]">
                          <span>₹{prod.price}</span>
                          <span className="text-[11px] font-normal text-gray-500">/ {prod.unit || 'kg'}</span>
                          {prod.mrp && prod.mrp > prod.price && (
                            <span className="text-[11px] text-gray-400 line-through ml-1">₹{prod.mrp}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Badges & Status Strip (Figma Node: 1165:1946) */}
                    <div className="bg-gray-50 rounded-lg p-2.5 flex items-center justify-between border border-gray-100">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-base font-black text-[#0f172a]">{prod.stock || 0}</span>
                          <span className="text-xs font-semibold text-gray-600">kg in stock</span>
                        </div>
                        {isOutOfStock ? (
                          <span className="text-[11px] font-bold text-rose-700 flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" />
                            <span>Sold out at physical station</span>
                          </span>
                        ) : isLowStock ? (
                          <span className="text-[11px] font-bold text-[#8f0a2c] flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" />
                            <span>Low Stock • Min 5.0 kg</span>
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                            <Check className="w-3 h-3" />
                            <span>Healthy Stock Reserve</span>
                          </span>
                        )}
                      </div>

                      {/* Master Active Switch (Frame 114 style) */}
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleToggleStock(prod)}
                          title="Toggle store listing on/off"
                          className={`w-11 h-6 flex items-center rounded-full p-0.5 transition duration-300 cursor-pointer ${
                            (prod.stock || 0) > 0 ? 'bg-emerald-600 justify-end' : 'bg-gray-300 justify-start'
                          }`}
                        >
                          <div className="bg-white w-5 h-5 rounded-full shadow-md" />
                        </button>
                      </div>
                    </div>

                    {/* Tactile Stock Increment/Decrement Quick Bar (Figma Node: 1165:1965) */}
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs font-semibold text-gray-600">Quick Adjust Stock</span>
                      
                      <div className="bg-gray-100 rounded-xl p-1 flex items-center gap-2">
                        <button
                          disabled={adjustingStockId === prod.id || (prod.stock || 0) <= 0}
                          onClick={() => handleQuickAdjustStock(prod, -0.5)}
                          className="w-8 h-8 bg-white hover:bg-gray-50 rounded-lg shadow-sm font-bold text-gray-800 flex items-center justify-center transition cursor-pointer disabled:opacity-40"
                          title="Decrease stock by 0.5kg"
                        >
                          -
                        </button>

                        <span className="text-xs font-black text-[#0f172a] min-w-16 text-center">
                          {adjustingStockId === prod.id ? '...' : `${prod.stock || 0} kg`}
                        </span>

                        <button
                          disabled={adjustingStockId === prod.id}
                          onClick={() => handleQuickAdjustStock(prod, 0.5)}
                          className="w-8 h-8 bg-white hover:bg-gray-50 rounded-lg shadow-sm font-bold text-gray-800 flex items-center justify-center transition cursor-pointer disabled:opacity-40"
                          title="Increase stock by 0.5kg"
                        >
                          +
                        </button>
                      </div>
                    </div>

                  </div>
                );
              })}
            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* SCREEN 4: EARNINGS DASHBOARD (Figma Frame: nodeId=1132:7842)              */}
        {/* ========================================================================= */}
        {!loading && partnerTab === 'earnings' && (
          <div className="space-y-4 tab-enter">
            
            {/* Time Period Tabs (Figma Node: 1165:2543) */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {[
                { key: 'week', label: 'This Week' },
                { key: 'today', label: 'Today' },
                { key: 'month', label: 'This Month' },
                { key: 'custom', label: 'Custom Range' }
              ].map(t => (
                <button
                  key={t.key}
                  onClick={() => setEarningsPeriod(t.key as any)}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer shrink-0 ${
                    earningsPeriod === t.key
                      ? 'bg-[#d11243] text-white shadow-sm'
                      : 'bg-white hover:bg-gray-100 text-gray-700 border border-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {earningsPeriod === 'custom' && (
              <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-3 text-xs">
                <label className="flex items-center gap-2 font-semibold text-slate-700">
                  <span>From</span>
                  <input
                    type="date"
                    value={customStartDate}
                    max={customEndDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 font-mono text-xs"
                  />
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700">
                  <span>To</span>
                  <input
                    type="date"
                    value={customEndDate}
                    min={customStartDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 font-mono text-xs"
                  />
                </label>
                <span className="text-[11px] font-bold text-slate-600 ml-auto">
                  {(() => {
                    const start = new Date(customStartDate);
                    const end = new Date(customEndDate);
                    end.setHours(23, 59, 59, 999);
                    const matched = orders.filter(o => {
                      const d = new Date(o.createdAt);
                      return d >= start && d <= end && (o.lifecycleStatus || o.status) !== 'CANCELLED';
                    });
                    const gross = matched.reduce((s, o) => s + (Number(o.total) || 0), 0);
                    return `${matched.length} orders • ₹${Math.round(gross * PARTNER_PAYOUT_SHARE).toLocaleString('en-IN')} est. share`;
                  })()}
                </span>
              </div>
            )}

            {/* Next Settlement Alert Banner */}
            <div className="bg-emerald-50 border border-emerald-200 p-3.5 rounded-xl shadow-sm flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div className="flex-1">
                <span className="text-[11px] font-bold text-emerald-800 tracking-wider uppercase block">
                  PAYOUTS GO TO
                </span>
                <p className="text-xs font-bold text-emerald-950">
                  {partnerProfile?.bankAccountMasked || user?.bankAccountNumber ? (
                    <>{partnerProfile?.bankName || user?.bankName || 'Bank account'} <span className="font-mono">{partnerProfile?.bankAccountMasked || `****${user?.bankAccountNumber?.slice(-4)}`}</span></>
                  ) : partnerProfile?.upiId || user?.upiId ? (
                    <>UPI <span className="font-mono">{partnerProfile?.upiId || user.upiId}</span></>
                  ) : (
                    <span className="text-[#7a0a27]">No payout account linked • Add payout account</span>
                  )}
                </p>
                <p className="text-[11px] text-emerald-900/80 mt-0.5">Request a payout below; BrisketBox pays it and marks it paid.</p>
              </div>
            </div>

            {/* Hero Financial Card */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-gray-500">Available Balance</span>
                  {(partnerStats?.availableBalance ?? 0) > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                      <span>Ready for Payout</span>
                    </span>
                  )}
                </div>
                <div className="text-3xl font-black text-[#0f172a] tracking-tight">
                  ₹{(partnerStats?.availableBalance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <p className="text-[11px] text-gray-500">Your {Math.round(PARTNER_PAYOUT_SHARE * 100)}% share of delivered orders, minus payouts already requested.</p>
              </div>

              {/* Instant Transfer CTA */}
              <div className="space-y-2">
                <button
                  onClick={async () => {
                    const amount = partnerStats?.availableBalance ?? 0;
                    if (!amount || amount <= 0) {
                      showNotification('Nothing to withdraw yet: earnings become available once orders are delivered.');
                      return;
                    }
                    try {
                      setIsSubmittingPayout(true);
                      await api.createPartnerPayoutRequest({
                        amount,
                        bankName: partnerProfile?.bankName || user?.bankName,
                        bankAccountNumber: partnerProfile?.bankAccountNumber || user?.bankAccountNumber,
                        bankIfsc: partnerProfile?.bankIfsc || user?.bankIfsc,
                        upiId: partnerProfile?.upiId || user?.upiId
                      });
                      showNotification(`✓ Payout request of ₹${amount.toLocaleString('en-IN')} sent. BrisketBox will transfer it and notify you with the reference.`);
                      if (showPayoutHistory) loadPayoutHistory();
                    } catch (err: any) {
                      showNotification(err.message || 'Payout request failed.');
                    } finally {
                      setIsSubmittingPayout(false);
                    }
                  }}
                  disabled={isSubmittingPayout || (partnerStats?.availableBalance ?? 0) <= 0}
                  className="w-full py-3 bg-[#d11243] hover:bg-[#b80f3b] text-white rounded-xl text-sm font-bold transition cursor-pointer shadow-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <IndianRupee className="w-4 h-4" />
                  <span>{isSubmittingPayout ? 'Submitting…' : 'Request Payout'}</span>
                </button>

                <button
                  onClick={() => {
                    const next = !showPayoutHistory;
                    setShowPayoutHistory(next);
                    if (next) loadPayoutHistory();
                  }}
                  aria-expanded={showPayoutHistory}
                  className="w-full py-2.5 border border-[#d11243] text-[#d11243] hover:bg-rose-50 rounded-xl text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1"
                >
                  <span>{showPayoutHistory ? 'Hide Payout History' : 'View Payout History'}</span>
                  <ChevronRight className={`w-3.5 h-3.5 transition ${showPayoutHistory ? 'rotate-90' : ''}`} />
                </button>

                {showPayoutHistory && (
                  <div className="border border-gray-100 rounded-xl divide-y divide-gray-100 text-xs">
                    {payoutHistory === null && <div className="p-3 text-gray-500">Loading…</div>}
                    {payoutHistory && payoutHistory.length === 0 && <div className="p-3 text-gray-500">No payout requests yet.</div>}
                    {payoutHistory && payoutHistory.map((p: any) => (
                      <div key={p.id} className="p-3 flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-gray-900">₹{Number(p.amount).toLocaleString('en-IN')}</div>
                          <div className="text-[11px] text-gray-500">
                            Requested {p.createdAt ? new Date(p.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short' }) : ''}
                            {p.status === 'PROCESSED' && p.paymentReference ? ` · Ref ${p.paymentReference}` : ''}
                            {p.status === 'REJECTED' && p.adminNotes ? ` · ${p.adminNotes}` : ''}
                          </div>
                        </div>
                        <span className={`text-[11px] font-black px-2 py-0.5 rounded-full ${p.status === 'PROCESSED' ? 'bg-emerald-100 text-emerald-800' : p.status === 'REJECTED' ? 'bg-rose-100 text-rose-800' : 'bg-rose-100 text-[#7a0a27]'}`}>
                          {p.status === 'PROCESSED' ? 'PAID' : p.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Sub-metrics Row */}
              <div className="bg-gray-50 rounded-xl p-3 grid grid-cols-3 gap-2 border border-gray-100 text-center">
                <div>
                  <span className="text-[11px] font-bold text-gray-500 uppercase block">Today's Gross</span>
                  <span className="text-xs font-black text-[#0f172a]">
                    ₹{todayTotalRevenue.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[11px] text-emerald-600 font-bold block">
                    {partnerStats?.percentChange !== undefined ? `${partnerStats.percentChange >= 0 ? '+' : ''}${partnerStats.percentChange}%` : 'Real-time'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-bold text-gray-500 uppercase block">Period Volume</span>
                  <span className="text-xs font-black text-[#0f172a]">
                    ₹{partnerStats?.gross != null ? partnerStats.gross.toLocaleString('en-IN') : '0'}
                  </span>
                  <span className="text-[11px] text-gray-500 block">
                    {partnerStats ? partnerStats.orderCount : orders.length} orders
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-bold text-gray-500 uppercase block">Avg Order</span>
                  <span className="text-xs font-black text-[#0f172a]">
                    ₹{partnerStats?.avgOrderValue != null ? partnerStats.avgOrderValue.toLocaleString('en-IN') : (orders.length > 0 ? Math.round(todayTotalRevenue / orders.length) : '0')}
                  </span>
                  <span className="text-[11px] text-emerald-600 font-bold block">
                    per order
                  </span>
                </div>
              </div>
            </div>

            {/* Daily Payout Breakdown from Partner Stats */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
              <h3 className="text-xs font-bold text-[#0f172a] uppercase tracking-wider">
                Daily Payout Breakdown
              </h3>
              
              <div className="divide-y divide-gray-100 text-xs">
                {(partnerStats?.dailyBreakdown || []).filter(d => d.raw > 0).length > 0 ? (
                  (partnerStats?.dailyBreakdown || []).filter(d => d.raw > 0).map((row, i) => (
                    <div key={i} className="py-2.5 flex items-center justify-between">
                      <div>
                        <span className="font-bold text-[#0f172a] block">{row.day}</span>
                        <span className="text-[11px] text-gray-500">Gross: {row.val}</span>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-[#0f172a] block">₹{Math.round(row.raw * PARTNER_PAYOUT_SHARE).toLocaleString('en-IN')}</span>
                        <span className="text-[11px] text-gray-500">your share</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-4 text-center text-xs text-gray-400">
                    No completed dispatches for this period yet.
                  </div>
                )}
              </div>
            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* SCREEN 6: PROFILE (shop details, live-orders switch, tools, support, sign out) */}
        {/* ========================================================================= */}
        {partnerTab === 'profile' && (
          <div className="space-y-4 tab-enter">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex items-center gap-3">
              <span className="w-14 h-14 rounded-2xl bg-[#d11243] text-white flex items-center justify-center shrink-0">
                <PortalRoleLogo role={user.role} portal="butcher" className="w-7 h-7 text-white" />
              </span>
              <div className="min-w-0">
                <div className="font-black text-base text-[#0f172a] truncate">{user.shopName || user.name || 'Your shop'}</div>
                <div className="text-xs text-gray-500 truncate">{user.address || 'Partner butcher shop'}</div>
                {user.email && <div className="text-[11px] text-gray-400 truncate">{user.email}</div>}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm divide-y divide-slate-100">
              <div className="flex items-center gap-3 p-4">
                <span className={`w-3 h-3 rounded-full shrink-0 ${isStoreOnline ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm text-[#0f172a]">Take new orders</div>
                  <div className="text-[11px] text-gray-500">{isStoreOnline ? 'Customers can order from your shop' : 'Paused: no new orders are sent'}</div>
                </div>
                {storeSwitch}
              </div>
              <div className="flex items-center gap-3 p-4">
                {soundEnabled ? <Volume2 className="w-5 h-5 text-[#d11243]" /> : <VolumeX className="w-5 h-5 text-gray-400" />}
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm text-[#0f172a]">New order sound</div>
                  <div className="text-[11px] text-gray-500">{soundEnabled ? 'A chime plays for every new order' : 'Muted'}</div>
                </div>
                <button
                  onClick={() => setSoundEnabled(!soundEnabled)}
                  className="px-3 py-1.5 rounded-full border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {soundEnabled ? 'Mute' : 'Unmute'}
                </button>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm divide-y divide-slate-100">
              {[
                { icon: <Plus className="w-5 h-5" />, label: 'Add new cut', hint: 'List a product with photo and price', onClick: () => setShowAddProductModal(true) },
                { icon: <Scale className="w-5 h-5" />, label: 'Weighing scale', hint: scaleConnectionStatus === 'hardware' ? 'USB scale connected' : 'Enter weights by hand', onClick: () => setShowScaleModal(true) },
                { icon: <Wrench className="w-5 h-5" />, label: 'Station tare & scale', hint: 'Calibration and seal tools', onClick: () => setPartnerTab('station') },
                { icon: <IndianRupee className="w-5 h-5" />, label: 'Earnings & payouts', hint: 'Request a payout anytime', onClick: () => setPartnerTab('earnings') },
              ].map(row => (
                <button key={row.label} onClick={row.onClick} className="w-full flex items-center gap-3 p-4 text-left hover:bg-slate-50 cursor-pointer">
                  <span className="w-9 h-9 rounded-xl bg-rose-50 text-[#d11243] flex items-center justify-center shrink-0">{row.icon}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-bold text-sm text-[#0f172a]">{row.label}</span>
                    <span className="block text-[11px] text-gray-500">{row.hint}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-gray-400" />
                </button>
              ))}
              {SUPPORT_EMAIL && (
                <a href={`mailto:${SUPPORT_EMAIL}`} className="w-full flex items-center gap-3 p-4 text-left hover:bg-slate-50 cursor-pointer">
                  <span className="w-9 h-9 rounded-xl bg-rose-50 text-[#d11243] flex items-center justify-center shrink-0"><LifeBuoy className="w-5 h-5" /></span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-bold text-sm text-[#0f172a]">Contact support</span>
                    <span className="block text-[11px] text-gray-500 truncate">{SUPPORT_EMAIL}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-gray-400" />
                </a>
              )}
            </div>

            {onBackToStore && (
              <button onClick={onBackToStore} className="w-full py-3 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-bold hover:bg-slate-50 cursor-pointer flex items-center justify-center gap-2">
                <Store className="w-4 h-4 text-[#d11243]" />
                Back to customer store
              </button>
            )}
            <button onClick={logout} className="w-full py-3 rounded-xl border border-[#d11243] text-[#d11243] text-sm font-bold hover:bg-rose-50 cursor-pointer flex items-center justify-center gap-2">
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        )}

        {/* ========================================================================= */}
        {/* SCREEN 5: STATION TARE & CALIBRATION CENTER                                */}
        {/* ========================================================================= */}
        {!loading && partnerTab === 'station' && (
          <div className="space-y-4 tab-enter">
            
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-[#0f172a]">Station Calibration Center</h2>
                  <p className="text-xs text-gray-500">Digital Weighing Scale & Carcass Yield</p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-[#8f0a2c] flex items-center justify-center font-bold">
                  <Scale className="w-5 h-5" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  onClick={() => setShowScaleModal(true)}
                  className="p-4 rounded-xl bg-gray-50 hover:bg-gray-100 border border-slate-200 text-left transition cursor-pointer space-y-1"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0f172a]">
                    <Scale className="w-4 h-4 text-emerald-600" />
                    <span>Calibrate Bench Scale Tare</span>
                  </div>
                  <p className="text-[11px] text-gray-500">
                    Connect USB/RS-232 scale via Web Serial or operate with Calibrated Zero Tare mode.
                  </p>
                </button>

                <button
                  onClick={() => setShowYieldCalculator(true)}
                  className="p-4 rounded-xl bg-gray-50 hover:bg-gray-100 border border-slate-200 text-left transition cursor-pointer space-y-1"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0f172a]">
                    <Percent className="w-4 h-4 text-[#b80f3b]" />
                    <span>Carcass Yield & Dressing Loss</span>
                  </div>
                  <p className="text-[11px] text-gray-500">
                    Log gross vs dressed cut weights for operational waste auditing and margin tracking.
                  </p>
                </button>
              </div>

              {/* Station Credentials */}
              <div className="pt-3 border-t border-gray-100 space-y-2 text-xs">
                <div className="flex justify-between py-1">
                  <span className="text-gray-500">Shop ID:</span>
                  <span className="font-mono font-bold text-[#0f172a]">{user.shopId || user.id}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-gray-500">FSSAI Number:</span>
                  <span className={`font-mono font-bold ${user.fssaiNumber ? 'text-[#0f172a]' : 'text-[#8f0a2c]'}`}>{user.fssaiNumber || 'Not provided'}</span>
                </div>
              </div>
            </div>

          </div>
        )}

      </main>

      {/* Bottom bar: Home, Inventory, raised Orders button in the middle, Earnings, Profile */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-md mx-auto grid grid-cols-5 items-end px-2">
          {([
            { key: 'dashboard', label: 'Home', icon: <HomeIcon className="w-5 h-5" /> },
            { key: 'inventory', label: 'Inventory', icon: <Package className="w-5 h-5" /> },
            { key: 'orders', label: 'Orders', icon: <ShoppingBag className="w-6 h-6" /> },
            { key: 'earnings', label: 'Earnings', icon: <IndianRupee className="w-5 h-5" /> },
            { key: 'profile', label: 'Profile', icon: <UserIcon className="w-5 h-5" /> },
          ] as const).map(item => {
            const active = partnerTab === item.key || (item.key === 'profile' && partnerTab === 'station');
            if (item.key === 'orders') {
              return (
                <button key={item.key} onClick={() => { setPartnerTab('orders'); setOrderSegmentTab('all'); }} className="flex flex-col items-center gap-0.5 pb-2 -mt-5 cursor-pointer" aria-label="Orders">
                  <span className={`relative w-14 h-14 rounded-full flex items-center justify-center text-white shadow-lg ring-4 ring-white ${active ? 'bg-[#b80f3b]' : 'bg-[#d11243]'}`}>
                    {item.icon}
                    {newIncomingOrders.length > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-5 h-5 px-1 rounded-full bg-slate-900 text-white text-[11px] font-black flex items-center justify-center">{newIncomingOrders.length}</span>
                    )}
                  </span>
                  <span className={`text-[11px] font-bold ${active ? 'text-[#b80f3b]' : 'text-slate-500'}`}>{item.label}</span>
                </button>
              );
            }
            return (
              <button
                key={item.key}
                onClick={() => setPartnerTab(item.key)}
                className={`flex flex-col items-center gap-0.5 py-2.5 cursor-pointer ${active ? 'text-[#b80f3b]' : 'text-slate-500 hover:text-slate-800'}`}
                aria-current={active ? 'page' : undefined}
              >
                {item.icon}
                <span className="text-[11px] font-bold">{item.label}</span>
                <span className={`h-0.5 w-6 rounded-full ${active ? 'bg-[#d11243]' : 'bg-transparent'}`} />
              </button>
            );
          })}
        </div>
      </nav>

      {/* ========================================================================= */}
      {/* MODAL 1: DECLINE ORDER CONFIRMATION (Figma Frame: nodeId=1132:2937)       */}
      {/* ========================================================================= */}
      {declineOrderTarget && (
        <div role="dialog" aria-modal="true" aria-label="Decline order confirmation" className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 tab-enter">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 border border-gray-100 max-h-[90vh] overflow-y-auto">
            
            {/* Top Tactile Drag Pill (Figma Node: 1132:2938) */}
            <div className="flex justify-center pb-1">
              <div className="w-12 h-1.5 bg-gray-300 rounded-full" />
            </div>

            {/* Modal Header */}
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-xl bg-rose-100 text-[#d11243] flex items-center justify-center shrink-0">
                <AlertCircle className="w-6 h-6" />
              </div>

              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-base text-[#0f172a]">
                    Decline Order #{declineOrderTarget.orderNumber || declineOrderTarget.id.slice(-6).toUpperCase()}?
                  </h3>
                  <button 
                    onClick={() => setDeclineOrderTarget(null)}
                    className="text-gray-400 hover:text-gray-700 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  Declining impacts station metrics. Select verified reason:
                </p>
              </div>
            </div>

            {/* Scrollable Operational Reasons Form (Figma Node: 1132:2954) */}
            <div className="space-y-2 text-xs">
              
              {/* Option 1: Out of Stock */}
              <label 
                onClick={() => setDeclineReason('out_of_stock')}
                className={`p-3 rounded-xl border flex items-start gap-3 cursor-pointer transition ${
                  declineReason === 'out_of_stock'
                    ? 'bg-rose-50 border-[#d11243]'
                    : 'bg-gray-50 border-slate-200 hover:bg-gray-100'
                }`}
              >
                <input 
                  type="radio" 
                  name="decline" 
                  checked={declineReason === 'out_of_stock'} 
                  onChange={() => setDeclineReason('out_of_stock')}
                  className="mt-0.5 text-[#d11243]" 
                />
                <div>
                  <div className="font-bold text-[#0f172a]">Out of Stock</div>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Specific meat cut sold out at physical butcher station counter.
                  </p>
                </div>
              </label>

              {/* Option 2: Digital Scale / Equipment Offline */}
              <label 
                onClick={() => setDeclineReason('scale_offline')}
                className={`p-3 rounded-xl border flex items-start gap-3 cursor-pointer transition ${
                  declineReason === 'scale_offline'
                    ? 'bg-rose-50 border-[#d11243]'
                    : 'bg-gray-50 border-slate-200 hover:bg-gray-100'
                }`}
              >
                <input 
                  type="radio" 
                  name="decline" 
                  checked={declineReason === 'scale_offline'} 
                  onChange={() => setDeclineReason('scale_offline')}
                  className="mt-0.5 text-[#d11243]" 
                />
                <div>
                  <div className="font-bold text-[#0f172a]">Digital Scale / Equipment Offline</div>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Scale calibration or refrigeration cold chain sensor maintenance.
                  </p>
                </div>
              </label>

              {/* Option 3: Orders May Not Be Ready on Time */}
              <label 
                onClick={() => setDeclineReason('rush_hour')}
                className={`p-3 rounded-xl border flex items-start gap-3 cursor-pointer transition ${
                  declineReason === 'rush_hour'
                    ? 'bg-rose-50 border-[#d11243]'
                    : 'bg-gray-50 border-slate-200 hover:bg-gray-100'
                }`}
              >
                <input 
                  type="radio" 
                  name="decline" 
                  checked={declineReason === 'rush_hour'} 
                  onChange={() => setDeclineReason('rush_hour')}
                  className="mt-0.5 text-[#d11243]" 
                />
                <div>
                  <div className="font-bold text-[#0f172a] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#d11243]" />
                    <span>Peak Load Queue Backlog</span>
                  </div>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Station cutting load exceeds courier turnaround timeline.
                  </p>
                </div>
              </label>

              {/* Option 4: Other */}
              <label 
                onClick={() => setDeclineReason('other')}
                className={`p-3 rounded-xl border flex items-start gap-3 cursor-pointer transition ${
                  declineReason === 'other'
                    ? 'bg-rose-50 border-[#d11243]'
                    : 'bg-gray-50 border-slate-200 hover:bg-gray-100'
                }`}
              >
                <input 
                  type="radio" 
                  name="decline" 
                  checked={declineReason === 'other'} 
                  onChange={() => setDeclineReason('other')}
                  className="mt-0.5 text-[#d11243]" 
                />
                <div className="flex-1">
                  <div className="font-bold text-[#0f172a]">Operational Pause / Other</div>
                  {declineReason === 'other' && (
                    <input
                      type="text"
                      value={customDeclineText}
                      onChange={(e) => setCustomDeclineText(e.target.value)}
                      placeholder="Specify reason..."
                      className="mt-1.5 w-full px-2 py-1 bg-white border border-gray-300 rounded text-xs focus:outline-none"
                    />
                  )}
                </div>
              </label>
            </div>

            {/* Pause Warning Card (Figma Node: 1132:3004) */}
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 flex items-start gap-2 text-xs text-rose-900">
              <AlertCircle className="w-4 h-4 text-[#d11243] shrink-0 mt-0.5" />
              <div>
                <strong className="font-bold">WARNING: </strong>
                <span>3 declines within 1 hour will trigger temporary store auto-pause.</span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => setDeclineOrderTarget(null)}
                className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs transition cursor-pointer"
              >
                Keep Order
              </button>

              <button
                onClick={handleConfirmDecline}
                className="flex-1 py-3 bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold rounded-xl text-sm transition cursor-pointer shadow-xs"
              >
                Confirm Decline
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: HANDOVER TO DELIVERY PARTNER (Figma Frame: nodeId=1132:4282)     */}
      {/* ========================================================================= */}
      {handoverTarget && (
        <div role="dialog" aria-modal="true" aria-label="Handover to delivery partner" className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 tab-enter">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 border border-gray-100 max-h-[90vh] overflow-y-auto">
            
            <div className="flex items-center justify-between pb-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-emerald-700 uppercase">
                  READY FOR DISPATCH
                </span>
                <span className="text-xs font-semibold text-gray-500">• Packed & Sealed</span>
              </div>
              <button onClick={() => setHandoverTarget(null)} className="text-gray-400 hover:text-black cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Order Context */}
            <div className="space-y-1">
              <h3 className="font-black text-lg text-[#0f172a]">
                Order #{handoverTarget.orderNumber || handoverTarget.id.slice(-6).toUpperCase()}
              </h3>
              <p className="text-xs text-gray-600">
                Customer: <strong className="text-black">{handoverTarget.customerName}</strong> ({handoverTarget.items.length} cuts prepped)
              </p>
            </div>

            {/* Courier Verification Card (Figma Node: 1132:4308) */}
            <div className="bg-gray-50 rounded-2xl p-4 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0f172a]">Assigned Courier Partner</span>
                <span className="text-xs font-semibold text-emerald-700">
                  ID CONFIRMED
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-[#d11243] text-white flex items-center justify-center font-black text-xl shrink-0 shadow-sm">
                  {handoverTarget.assignedRider?.fullName ? handoverTarget.assignedRider.fullName[0] : 'S'}
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="font-bold text-sm text-[#0f172a] truncate">
                    {handoverTarget.assignedRider?.fullName || handoverTarget.assignedRider?.firstName || 'Assigned Courier Partner'}
                  </h4>
                  {handoverTarget.assignedRider?.vehicle && (
                    <p className="text-xs text-gray-500">
                      {handoverTarget.assignedRider.vehicle}
                    </p>
                  )}
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs font-semibold text-emerald-700">
                      {handoverTarget.assignedRider?.rating ? `${handoverTarget.assignedRider.rating} Rating` : 'Verified Courier'}
                    </span>
                    {typeof handoverTarget.assignedRider?.totalDeliveries === 'number' && handoverTarget.assignedRider.totalDeliveries > 0 && (
                      <span className="text-[11px] text-gray-500">• {handoverTarget.assignedRider.totalDeliveries} Deliveries</span>
                    )}
                  </div>
                </div>

                {(handoverTarget.assignedRider?.maskedPhone || handoverTarget.assignedRider?.phone) ? (
                  <a 
                    href={`tel:${handoverTarget.assignedRider.maskedPhone || handoverTarget.assignedRider.phone}`}
                    className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-gray-700 hover:text-black shadow-sm"
                    title="Call Courier Partner"
                  >
                    <Phone className="w-4 h-4" />
                  </a>
                ) : null}
              </div>

              {/* Hardware & Cold Bag Check Info */}
              <div className="bg-white rounded-2xl p-2.5 border border-slate-200 text-xs space-y-1">
                <div className="flex items-center gap-2 text-emerald-700 font-bold">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Approved for Safe Cold Delivery</span>
                </div>
                <p className="text-[11px] text-gray-500">
                  Insulated carrier bag with temperature retention seal.
                </p>
              </div>
            </div>

            {/* Handover Verification PIN */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-700">Enter Rider's Pickup Code</label>
              <p className="text-[11px] text-gray-500">Ask the courier for the 4-digit pickup code displayed on their rider app.</p>
              <input
                type="text"
                maxLength={4}
                value={handoverPinInput}
                onChange={(e) => setHandoverPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 4-digit code"
                className="w-full px-3 py-2.5 rounded-xl bg-gray-50 border border-gray-300 text-center font-mono font-bold text-base tracking-widest text-[#0f172a] focus:outline-none focus:border-[#d11243]"
              />
            </div>

            {/* Confirm Handover Button */}
            <button
              disabled={isSubmittingHandover}
              onClick={handleConfirmHandover}
              className="w-full py-3 bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold rounded-xl text-sm transition cursor-pointer shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isSubmittingHandover ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Bike className="w-4 h-4" />}
              <span>Verify & Complete Handover</span>
            </button>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: KDS ACTIVE BUTCHER PREP & SCALE TARE TERMINAL                    */}
      {/* ========================================================================= */}
      {selectedOrder && (
        <div role="dialog" aria-modal="true" aria-label="Master Butcher Prep Station" className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 tab-enter">
          <div className="bg-white text-[#0f172a] w-full max-w-2xl rounded-2xl p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-5">
            
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#d11243] flex items-center justify-center text-white font-black">
                  <Scissors className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-[#0f172a]">
                    Master Butcher Prep Station
                  </h3>
                  <span className="text-xs text-slate-500 font-medium">
                    Order #{selectedOrder.orderNumber || selectedOrder.id.slice(-6).toUpperCase()} • {selectedOrder.customerName}
                  </span>
                </div>
              </div>

              <button onClick={() => setSelectedOrder(null)} className="text-slate-400 hover:text-slate-700 hover:bg-slate-100 p-1.5 rounded-lg transition cursor-pointer" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Digital Scale Load-Cell Display */}
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="space-y-1 text-center sm:text-left">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                  DIGITAL SCALE BENCH TARE
                </span>
                <div className="flex items-center gap-2 justify-center sm:justify-start">
                  <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-lg px-2.5 py-1">
                    <input
                      type="number"
                      value={weighedGrams}
                      onChange={(e) => setWeighedGrams(Math.max(0, parseInt(e.target.value, 10) || 0))}
                      className="w-24 text-2xl font-mono font-bold text-slate-900 focus:outline-none"
                    />
                    <span className="font-semibold text-slate-500 text-sm">g</span>
                  </div>
                  <span className="text-xs text-slate-500 font-semibold">/ Target: {targetGrams}g</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span className={isWithinTolerance ? 'text-emerald-700' : 'text-rose-700'}>
                    {weightDiff >= 0 ? `+${weightDiff}g` : `${weightDiff}g`} ({weightPercent}%)
                  </span>
                  <span className="text-slate-300">•</span>
                  <span className={isWithinTolerance ? 'text-emerald-700' : 'text-rose-700'}>
                    {isWithinTolerance ? 'Within ±5% Tolerance' : 'Exceeds ±5% Variance'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setWeighedGrams(targetGrams)}
                  className="px-3 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 rounded-lg text-xs font-semibold transition cursor-pointer shadow-xs"
                >
                  Zero / Calibrated Tare
                </button>
                {(import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true') && (
                  <button
                    onClick={toggleScaleSimulation}
                    className="px-3 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-300 text-[#7a0a27] rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1 shadow-xs"
                  >
                    <span>{isSimulatingStream ? 'Pause Simulation' : 'Simulate Load'}</span>
                    <span className="text-[11px] bg-rose-200 text-[#5c071d] px-1 rounded uppercase font-bold">Demo</span>
                  </button>
                )}
              </div>
            </div>

            {/* Multi-Item Line Checklist */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700">Items Cut Checklist</span>
              <div className="space-y-2">
                {lineItemChecklist.map((it, idx) => (
                  <div 
                    key={idx}
                    onClick={() => handleToggleItemCheck(idx)}
                    className={`p-3 rounded-lg border flex items-center justify-between cursor-pointer transition ${
                      it.isDone ? 'bg-slate-50 border-slate-200' : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {it.isDone ? (
                        <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-400 shrink-0" />
                      )}
                      <div>
                        <span className={`text-xs font-semibold block ${it.isDone ? 'text-slate-500 line-through' : 'text-slate-900'}`}>
                          {it.quantity}x {it.name}
                        </span>
                        <span className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                          {it.cutStyle} • Target: {it.targetGrams}g • Weighed:
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            aria-label={`Weighed grams for ${it.name}`}
                            value={it.weighedGrams}
                            onClick={e => e.stopPropagation()}
                            onChange={e => {
                              const g = Math.max(0, Math.round(Number(e.target.value) || 0));
                              setLineItemChecklist(prev => {
                                const next = prev.map((x, i) => (i === idx ? { ...x, weighedGrams: g } : x));
                                const total = next.reduce((sum, x) => sum + (Number(x.weighedGrams) || 0), 0);
                                setWeighedGrams(total);
                                return next;
                              });
                            }}
                            className="w-20 px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-900 font-mono text-xs focus:outline-none focus:border-slate-400"
                          />g
                          {it.weighedGrams < it.targetGrams * 0.98 && (
                            <span className="text-[#8f0a2c] font-semibold text-xs">Underweight: customer refunded the difference</span>
                          )}
                        </span>
                      </div>
                    </div>

                    <span className={`text-xs font-semibold ${
                      it.isDone ? 'text-emerald-700' : 'text-slate-400'
                    }`}>
                      {it.isDone ? 'CUT & TARE DONE' : 'PENDING'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Fresh Seal */}
            <div className="text-xs">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <span className="text-slate-500 block text-[11px] font-semibold uppercase tracking-wider">TAMPER FRESH SEAL</span>
                <span className="font-mono text-emerald-700 font-bold text-sm">{freshSealTag}</span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => setShowThermalLabelModal(true)}
                className="px-4 py-3 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <Printer className="w-4 h-4" />
                <span>Thermal ESC/POS Label</span>
              </button>

              <button
                disabled={isPacking || (lineItemChecklist.length > 0 && lineItemChecklist.some(it => !it.isDone))}
                onClick={handleCompletePrep}
                className="flex-1 py-3 bg-[#d11243] hover:bg-[#b80f3b] text-white rounded-lg text-xs font-semibold transition cursor-pointer shadow-xs flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isPacking ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>
                  {lineItemChecklist.some(it => !it.isDone) ? 'Check all items to seal' : 'Seal Cold Box & Mark Ready'}
                </span>
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: SCALE SETUP MODAL (Industrial COM Port + Calibrated Bench Mode)  */}
      {/* ========================================================================= */}
      {showScaleModal && (
        <div role="dialog" aria-modal="true" aria-label="Digital Scale Station Setup" className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 tab-enter">
          <div className="bg-white text-[#0f172a] w-full max-w-md rounded-2xl p-5 shadow-2xl border border-slate-200 space-y-4">
            
            <div className="flex items-center justify-between border-b border-gray-100 pb-2">
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-[#b80f3b]" />
                <h3 className="font-extrabold text-sm text-[#0f172a]">Digital Scale Station Setup</h3>
              </div>
              <button onClick={() => setShowScaleModal(false)} className="text-gray-400 hover:text-black cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                <span className="font-bold text-emerald-950 flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Calibrated Bench Tare (Default Mode Active)</span>
                </span>
                <p className="text-[11px] text-emerald-800">
                  Station operating with pre-calibrated zero tare.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-gray-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0f172a]">Physical Hardware Scale (COM Port)</span>
                  <span className="text-[11px] text-gray-500">9600 Baud</span>
                </div>
                <p className="text-[11px] text-gray-500">
                  Connect physical USB/RS-232 industrial scale (Avery Berkel, Essae, CAS, Metler Toledo) via Web Serial API.
                </p>
                <button
                  onClick={connectHardwareScale}
                  className="w-full py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 rounded-lg text-xs font-semibold transition cursor-pointer shadow-xs"
                >
                  Select COM Port / USB Device
                </button>
              </div>

              {(import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true') && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-[#0f172a] block">Digital Scale Test Feed</span>
                      <span className="text-[11px] font-bold bg-rose-200 text-[#5c071d] px-1 rounded uppercase">Simulation</span>
                    </div>
                    <span className="text-[11px] text-gray-500">Simulated jitter stream (dev / testing only)</span>
                  </div>
                  <button
                    onClick={toggleScaleSimulation}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                      isSimulatingStream ? 'bg-[#b80f3b] text-white' : 'bg-gray-200 text-gray-700'
                    }`}
                  >
                    {isSimulatingStream ? 'Stop Feed' : 'Start Feed'}
                  </button>
                </div>
              )}
            </div>

            <button
              onClick={() => setShowScaleModal(false)}
              className="w-full py-2.5 bg-[#d11243] text-white rounded-xl text-xs font-bold cursor-pointer hover:bg-[#b80f3b] transition"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 5: CARCASS YIELD & DRESSING LOSS CALCULATOR                          */}
      {/* ========================================================================= */}
      {showYieldCalculator && (
        <div role="dialog" aria-modal="true" aria-label="Carcass Yield and Waste Calculator" className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 tab-enter">
          <div className="bg-white text-[#0f172a] w-full max-w-md rounded-2xl p-5 shadow-2xl border border-slate-200 space-y-4">
            
            <div className="flex items-center justify-between border-b border-gray-100 pb-2">
              <div className="flex items-center gap-2">
                <Percent className="w-5 h-5 text-[#b80f3b]" />
                <h3 className="font-extrabold text-sm text-[#0f172a]">Carcass Yield & Waste Calculator</h3>
              </div>
              <button onClick={() => setShowYieldCalculator(false)} className="text-gray-400 hover:text-black cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-gray-600 font-bold block mb-1">Gross Carcass (g)</label>
                  <input
                    type="number"
                    value={grossCarcassGrams}
                    onChange={(e) => setGrossCarcassGrams(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-gray-600 font-bold block mb-1">Dressed Yield (g)</label>
                  <input
                    type="number"
                    value={dressedCarcassGrams}
                    onChange={(e) => setDressedCarcassGrams(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="bg-gray-50 rounded-xl p-3 border border-slate-200 grid grid-cols-2 gap-2 text-center">
                <div>
                  <span className="text-[11px] text-gray-500 uppercase font-bold block">Usable Yield</span>
                  <span className="text-lg font-black text-emerald-700">{yieldPercent}%</span>
                </div>
                <div>
                  <span className="text-[11px] text-gray-500 uppercase font-bold block">Dressing Loss</span>
                  <span className="text-lg font-black text-[#d11243]">{dressingLossPercent}% ({lossGrams}g)</span>
                </div>
              </div>

              <button
                onClick={handleSaveYieldLog}
                className="w-full py-3 bg-[#d11243] hover:bg-[#b80f3b] text-white rounded-xl text-sm font-bold transition cursor-pointer"
              >
                Log Operational Waste
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 6: THERMAL LABEL GENERATOR                                          */}
      {/* ========================================================================= */}
      {showThermalLabelModal && selectedOrder && (
        <div role="dialog" aria-modal="true" aria-label="Thermal label preview" className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 tab-enter">
          <div className="bg-white text-black w-full max-w-xs rounded-2xl p-5 shadow-2xl border border-slate-200 space-y-3 font-mono text-xs">
            
            <div className="text-center border-b pb-2">
              <h4 className="font-black text-sm uppercase">BRISKETBOX CUTS</h4>
              <p className="text-[11px] text-gray-600">Chilled Delivery</p>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between">
                <span>ORDER:</span>
                <span className="font-bold">#{selectedOrder.orderNumber || selectedOrder.id.slice(-6).toUpperCase()}</span>
              </div>
              <div className="flex justify-between">
                <span>CUT TARE:</span>
                <span className="font-bold">{weighedGrams}g</span>
              </div>
              <div className="flex justify-between">
                <span>SEAL:</span>
                <span>{freshSealTag}</span>
              </div>
            </div>

            <div className="py-2 text-center border-t border-b">
              <div className="text-lg font-bold tracking-widest">||| | || |||| | |||</div>
              <span className="text-[11px] text-gray-500">SCAN TO VERIFY CHILLED CHAIN</span>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                onClick={handlePrintThermalLabel}
                className="flex-1 py-2 bg-black text-white font-bold rounded-lg text-xs cursor-pointer hover:bg-gray-800"
              >
                Print 58mm
              </button>
              <button
                onClick={() => setShowThermalLabelModal(false)}
                className="px-3 py-2 bg-gray-200 text-gray-800 font-bold rounded-lg text-xs cursor-pointer hover:bg-gray-300"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 7: ADD NEW PRODUCT MODAL                                            */}
      {/* ========================================================================= */}
      {showAddProductModal && (
        <div role="dialog" aria-modal="true" aria-label="Add Cut to Shop Catalog" className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 tab-enter">
          <div className="bg-white text-[#0f172a] w-full max-w-md rounded-2xl p-5 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            
            <div className="flex items-center justify-between border-b border-gray-100 pb-2">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-[#d11243]" />
                <h3 className="font-extrabold text-sm text-[#0f172a]">Add Cut to Shop Catalog</h3>
              </div>
              <button onClick={() => setShowAddProductModal(false)} className="text-gray-400 hover:text-black cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddProduct} className="space-y-3 text-xs">
              <div>
                <label className="text-gray-700 font-bold block mb-1">Product Cut Name</label>
                <input
                  type="text"
                  required
                  value={newProductForm.name}
                  onChange={(e) => setNewProductForm({ ...newProductForm, name: e.target.value })}
                  placeholder="e.g. Fresh Chicken Breast Fillets"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 text-[#0f172a]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-gray-700 font-bold block mb-1">Category</label>
                  <select
                    value={newProductForm.category}
                    onChange={(e) => setNewProductForm({ ...newProductForm, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 text-[#0f172a]"
                  >
                    <option value="Chicken & Poultry">Chicken & Poultry</option>
                    <option value="Mutton & Lamb">Mutton & Lamb</option>
                    <option value="Beef & Steaks">Beef & Steaks</option>
                    <option value="Fish & Seafood">Fish & Seafood</option>
                    <option value="Eggs">Eggs</option>
                  </select>
                </div>
                <div>
                  <label className="text-gray-700 font-bold block mb-1">Price (₹ / unit)</label>
                  <input
                    type="number"
                    required
                    value={newProductForm.price}
                    onChange={(e) => setNewProductForm({ ...newProductForm, price: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 text-[#0f172a]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-gray-700 font-bold block mb-1">Cut Weight / Unit</label>
                  <input
                    type="text"
                    value={newProductForm.unit}
                    onChange={(e) => setNewProductForm({ ...newProductForm, unit: e.target.value })}
                    placeholder="1kg / 500g"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 text-[#0f172a]"
                  />
                </div>
                <div>
                  <label className="text-gray-700 font-bold block mb-1">Opening Stock (kg)</label>
                  <input
                    type="number"
                    value={newProductForm.stock}
                    onChange={(e) => setNewProductForm({ ...newProductForm, stock: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 text-[#0f172a]"
                  />
                </div>
              </div>

              <div>
                <label className="text-gray-700 font-bold block mb-1">Cut Style</label>
                <input
                  type="text"
                  value={newProductForm.cutStyle}
                  onChange={(e) => setNewProductForm({ ...newProductForm, cutStyle: e.target.value })}
                  placeholder="e.g. Curry Cut / Boneless Cubes / Steaks"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-300 text-[#0f172a]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-[#d11243] hover:bg-[#b80f3b] text-white rounded-xl text-sm font-bold transition cursor-pointer shadow-xs"
              >
                Add Cut to Inventory
              </button>
            </form>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* COLD BOX PACKED COMPLETION MODAL (Matches Rider Delivery Completed UX)   */}
      {/* ========================================================================= */}
      {packedCelebration && (
        <div role="dialog" aria-modal="true" aria-label="Cold Box Packed" className="fixed inset-0 z-[95] bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 tab-enter">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-600">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div>
              <h3 className="text-xl font-black text-slate-900">Cold Box Packed!</h3>
              <p className="text-xs text-slate-500 mt-1">Order #{packedCelebration.orderNumber} is sealed and ready for rider pickup.</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-xs space-y-2 text-left">
              <div className="flex justify-between">
                <span className="text-slate-500">Weighed Net</span>
                <span className="font-bold text-slate-900">{packedCelebration.weight}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Seal Tag</span>
                <span className="font-mono font-bold text-emerald-700">{packedCelebration.sealTag}</span>
              </div>
              {packedCelebration.refundAmount ? (
                <div className="flex justify-between text-[#8f0a2c] pt-1 border-t border-slate-200">
                  <span>Short-weight refund</span>
                  <span className="font-bold">₹{packedCelebration.refundAmount}</span>
                </div>
              ) : null}
            </div>
            <button
              onClick={() => setPackedCelebration(null)}
              className="w-full py-3 rounded-xl bg-[#d11243] hover:bg-[#b80f3b] text-white text-sm font-bold transition cursor-pointer shadow-sm"
            >
              Back to Orders Queue
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
