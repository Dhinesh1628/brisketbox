import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Bike, 
  MapPin, 
  Phone, 
  Navigation, 
  CheckCircle2, 
  ShieldCheck, 
  Camera, 
  QrCode, 
  RotateCcw, 
  RefreshCw, 
  AlertCircle, 
  Lock, 
  Thermometer, 
  Package, 
  ChevronRight,
  Store,
  IndianRupee,
  Compass,
  ArrowLeft,
  Sparkles,
  Award,
  Zap,
  LogOut,
  UserCheck,
  Clock,
  FileText,
  Volume2,
  VolumeX,
  Banknote,
  Wifi,
  WifiOff,
  Check,
  CreditCard,
  X,
  Home,
  ClipboardList,
  Wallet,
  UserRound,
  HelpCircle,
  Mail,
  Star,
  TrendingUp,
  Settings,
  Building2,
  Pencil,
  Send
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { REGION_CONFIG } from '../config/region';
import { RiderDeliveryMap } from '../components/RiderDeliveryMap';
import EnableNotificationsButton from '../components/EnableNotificationsButton';
import OtpLoginForm from '../components/OtpLoginForm';
import { RiderScooter, RiderSplash, RiderLoading } from '../components/RiderArt';
import { useOrderEvents } from '../hooks/useOrderEvents';
import { compressImageTo500KB } from '../utils/imageCompressor';
import { SUPPORT_EMAIL, RIDER_PAY_PER_DELIVERY } from '../config/support';
import ForgotPasswordModal from '../components/ForgotPasswordModal';
import EmailCodeField from '../components/EmailCodeField';
import type { Order } from '../types';
import { SERVICE_CITIES } from '../utils/serviceArea';
import { PortalRoleLogo } from '../components/PortalRoleLogo';
import { PortalSkeleton } from '../components/PortalSkeleton';
import { PortalTips } from '../components/PortalTips';

interface RiderDeliveryPageProps {
  onBackToStore?: () => void;
}

/** What the rider should do next, derived from the order's real server stage. */
function riderStageOf(ord: Order): string {
  const raw = String(ord.lifecycleStatus || ord.orderStatus || '').toUpperCase();
  if (raw === 'ARRIVED' || raw === 'ARRIVED_AT_CUSTOMER') return 'ARRIVED_AT_CUSTOMER';
  if (raw === 'OUT_FOR_DELIVERY' || raw === 'PICKED_UP') return 'OUT_FOR_DELIVERY';
  if (!ord.riderAcceptedAt) return 'AWAITING_ACCEPT';
  if (raw === 'PACKED' || raw === 'READY_FOR_PICKUP') return 'READY_AT_SHOP';
  return 'SHOP_PREPARING';
}

const RIDER_STAGE_LABEL: Record<string, string> = {
  AWAITING_ACCEPT: 'New run',
  SHOP_PREPARING: 'Shop preparing',
  READY_AT_SHOP: 'Ready for pickup',
  OUT_FOR_DELIVERY: 'On the way',
  ARRIVED_AT_CUSTOMER: 'At doorstep',
};

export const RiderDeliveryPage: React.FC<RiderDeliveryPageProps> = ({ onBackToStore }) => {
  const { user, setAuthSession, logout, refreshUser } = useAuth();
  
  // Auth Form State (when not authenticated as rider)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isSubmittingAuth, setIsSubmittingAuth] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [regEmailCode, setRegEmailCode] = useState('');

  // Registration Form State
  const [regForm, setRegForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    city: 'Bengaluru',
    address: `Bengaluru, ${REGION_CONFIG.city || 'Karnataka'}`,
    vehicleType: 'Electric 2-Wheeler (EV)',
    vehicleNumber: '',
    licenseNumber: '',
    licenseDocImage: '',
    rcDocImage: '',
    selfieImage: '',
    upiId: ''
  });
  const [regSuccess, setRegSuccess] = useState<string | null>(null);

  const handleDocUpload = async (field: 'licenseDocImage' | 'rcDocImage' | 'selfieImage', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressedData = await compressImageTo500KB(file);
      setRegForm(prev => ({ ...prev, [field]: compressedData }));
    } catch (err: any) {
      showNotification(err.message || 'File processing failed');
    }
  };

  // Rider Dashboard State
  const [orders, setOrders] = useState<Order[]>([]);
  const ordersRef = useRef<Order[]>([]);
  ordersRef.current = orders;
  const [loading, setLoading] = useState(true);
  const loadedOnce = useRef(false);
  const [currentScreen, setCurrentScreen] = useState<'home' | 'orders' | 'current' | 'earnings' | 'profile'>('home');
  const [ordersTab, setOrdersTab] = useState<'active' | 'completed'>('active');
  const [focusOrderId, setFocusOrderId] = useState<string | null>(null);
  const [showSplash, setShowSplash] = useState(() => {
    try { return !sessionStorage.getItem('bb_rider_splash_seen'); } catch { return false; }
  });
  const finishSplash = useCallback(() => {
    try { sessionStorage.setItem('bb_rider_splash_seen', '1'); } catch {}
    setShowSplash(false);
  }, []);
  const [profilePage, setProfilePage] = useState<null | 'personal' | 'documents' | 'vehicle' | 'bank' | 'settings' | 'help' | 'edit'>(null);
  // Profile change request form (sent to Operations for approval)
  const [changeForm, setChangeForm] = useState<Record<string, string>>({});
  const [changeBusy, setChangeBusy] = useState(false);
  const [changeError, setChangeError] = useState<string | null>(null);
  const [earningsToday, setEarningsToday] = useState<number>(user?.earningsToday || 0);
  const [isOnline, setIsOnline] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Doorstep Handover State
  const [deliveryPin, setDeliveryPin] = useState(['', '', '', '']);
  const pinInputRefs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
  ];
  const [pinError, setPinError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [handoverSuccess, setHandoverSuccess] = useState(false);

  // Reverse Logistics (ThermalVault Cold Box Return)
  const [isReturningBox, setIsReturningBox] = useState(true);
  const [scannedBoxId, setScannedBoxId] = useState(`${REGION_CONFIG.boxPrefix}-417`);
  const [coolerCheckResult, setCoolerCheckResult] = useState<{
    stage: string;
    isColdChainMaintained: boolean;
    finalTemp: number;
    refundApproved: boolean;
    message: string;
  } | null>(null);
  const [isCheckingCooler, setIsCheckingCooler] = useState(false);
  const [boxInspection, setBoxInspection] = useState({
    lidIntact: true,
    gelPackInside: true,
    cleanGasket: true,
  });

  // Proof of Delivery (POD)
  const [podPhoto, setPodPhoto] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Live GPS Tracking Broadcaster
  const [isGpsStreaming, setIsGpsStreaming] = useState(true);
  const [lastGpsPing, setLastGpsPing] = useState<string | null>(null);
  const [gpsSignalLost, setGpsSignalLost] = useState(false);
  // 'denied' = location permission blocked, 'unsupported' = no Geolocation API; null = normal
  const [gpsError, setGpsError] = useState<'denied' | 'unsupported' | null>(null);
  const [gpsRetryKey, setGpsRetryKey] = useState(0);
  const [currentCoords, setCurrentCoords] = useState<{ lat: number; lng: number }>({
    lat: 12.9716,
    lng: 77.5946
  });

  // New Order Offer Modal State (Swiggy / Zomato Style)
  const [activeOffer, setActiveOffer] = useState<Order | null>(null);
  const [offerCountdown, setOfferCountdown] = useState<number>(30);
  const processedOfferIdsRef = useRef<Set<string>>(new Set());
  // loadOrders runs from a polling interval created once per login, so it must read the latest
  // orders / offer through refs. Reading the state directly saw the values from login time:
  // the "new order" chime never played, and every poll reset a showing offer's 30s countdown.
  const activeOfferRef = useRef<Order | null>(null);
  activeOfferRef.current = activeOffer;

  // Customer Unreachable Protocol State
  const [unreachableModalOpen, setUnreachableModalOpen] = useState(false);
  const [unreachableTimer, setUnreachableTimer] = useState<number>(600); // 10 minutes
  const [unreachableTimerActive, setUnreachableTimerActive] = useState(false);
  const [callAttemptMade, setCallAttemptMade] = useState(false);
  const [unreachablePhoto, setUnreachablePhoto] = useState<string | null>(null);
  const [unreachableReason, setUnreachableReason] = useState('Door locked / Customer unanswered');
  const unreachableFileInputRef = useRef<HTMLInputElement>(null);

  // Audio Dispatch Chime (Synthesized Web Audio API)
  const [soundEnabled, setSoundEnabled] = useState(true);
  const playOrderChime = () => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const playTone = (freq: number, start: number, dur: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
        gain.gain.setValueAtTime(0.25, ctx.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + start);
        osc.stop(ctx.currentTime + start + dur);
      };
      playTone(587.33, 0.0, 0.15); // D5
      playTone(739.99, 0.16, 0.15); // F#5
      playTone(880.00, 0.32, 0.25);  // A5
    } catch {}
  };

  // Real Camera Barcode/QR Scanner for Coolers
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);

  const startCameraScanner = async () => {
    setCameraModalOpen(true);
    setCameraError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera device access not supported by browser');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      if (cameraVideoRef.current) {
        cameraVideoRef.current.srcObject = stream;
        await cameraVideoRef.current.play();
        setIsCameraActive(true);
      }
    } catch (err: any) {
      setCameraError(err.message || 'Camera permission denied or camera not found');
    }
  };

  const stopCameraScanner = () => {
    if (cameraVideoRef.current && cameraVideoRef.current.srcObject) {
      const stream = cameraVideoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      cameraVideoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
    setCameraModalOpen(false);
  };

  const handleSelectScannedBarcode = (code: string) => {
    setScannedBoxId(code);
    playOrderChime();
    stopCameraScanner();
    showNotification(`✓ Scanned Box: ${code}`);
    if (selectedOrder) {
      api.checkCoolerHealth(code, selectedOrder.id).then(res => setCoolerCheckResult(res)).catch(() => {});
    }
  };

  // Offline Elevator/Basement Queue & Network Resilience
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const [offlineQueueCount, setOfflineQueueCount] = useState(0);

  // Security PIN Lockout & Rate-Limiting Protection
  const [pinLockoutSeconds, setPinLockoutSeconds] = useState(0);
  const [pinRemainingAttempts, setPinRemainingAttempts] = useState(3);

  // Lockout Countdown Timer
  useEffect(() => {
    if (pinLockoutSeconds <= 0) return;
    const t = setInterval(() => {
      setPinLockoutSeconds(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [pinLockoutSeconds]);

  // Cash on Delivery (COD) Floating Cash in Hand & Hub Deposit
  const [cashCollectedInput, setCashCollectedInput] = useState('');
  const [cashInHand, setCashInHand] = useState(user?.cashInHand || 0);
  const [isCashDepositModalOpen, setIsCashDepositModalOpen] = useState(false);
  const [depositAmountInput, setDepositAmountInput] = useState('');

  const handleDepositCash = async () => {
    const amt = Number(depositAmountInput || cashInHand);
    if (!amt || amt <= 0) return;
    try {
      const res = await api.depositRiderCash(amt);
      setCashInHand(res.remainingCashInHand);
      setIsCashDepositModalOpen(false);
      setDepositAmountInput('');
      playOrderChime();
      showNotification(`✓ Cash Deposit Request Submitted: ₹${res.depositedAmount} (Receipt: ${res.receiptNo})`);
    } catch (err: any) {
      alert(err.message || 'Failed to deposit cash');
    }
  };

  const syncOfflineQueue = async () => {
    const raw = localStorage.getItem('brisketbox_offline_handover_queue');
    if (!raw) return;
    try {
      const queue = JSON.parse(raw);
      if (!Array.isArray(queue) || queue.length === 0) return;

      const remainingQueue: any[] = [];
      let syncedCount = 0;
      let failedCount = 0;

      for (const item of queue) {
        try {
          await api.handoverOrder(item.orderId, item.handoverData);
          syncedCount++;
          // Cash in hand only updates upon confirmed server sync
          if (item.handoverData?.cashAmount) {
            setCashInHand(prev => prev + Number(item.handoverData.cashAmount));
          }
        } catch (err: any) {
          failedCount++;
          remainingQueue.push({
            ...item,
            status: 'failed',
            errorMessage: err.message || 'Sync failed – re-verify PIN with customer'
          });
        }
      }

      if (remainingQueue.length > 0) {
        localStorage.setItem('brisketbox_offline_handover_queue', JSON.stringify(remainingQueue));
      } else {
        localStorage.removeItem('brisketbox_offline_handover_queue');
      }

      setOfflineQueueCount(remainingQueue.length);

      if (syncedCount > 0 && failedCount > 0) {
        showNotification(`Reconnected: ${syncedCount} synced, ${failedCount} failed`);
      } else if (syncedCount > 0) {
        showNotification(`✓ Reconnected! Synced ${syncedCount} offline delivery run(s).`);
      } else if (failedCount > 0) {
        showNotification(`⚠️ Sync failed for ${failedCount} run(s) – re-verify PIN with customer.`);
      }

      loadOrders();
    } catch (err) {
      console.error('Offline queue sync error:', err);
    }
  };

  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      syncOfflineQueue();
    };
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const raw = localStorage.getItem('brisketbox_offline_handover_queue');
    if (raw) {
      try {
        const q = JSON.parse(raw);
        setOfflineQueueCount(Array.isArray(q) ? q.length : 0);
      } catch {}
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const showNotification = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 3500);
  };

  // Load orders assigned to rider or ready for dispatch
  const loadOrders = async () => {
    try {
      setLoading(true);
      const [data, me] = await Promise.all([
        api.getRiderOrders().catch(() => api.getOrders()),
        api.getCurrentUser().catch(() => null)
      ]);
      if (me && typeof me.cashInHand === 'number') {
        setCashInHand(me.cashInHand);
      }
      if (me && typeof me.earningsToday === 'number') {
        setEarningsToday(me.earningsToday);
      }
      if (Array.isArray(data)) {
        const previous = ordersRef.current;
        if (data.length > previous.length && previous.length > 0) {
          playOrderChime();
        }
        ordersRef.current = data;
        setOrders(data);

        // Detect new incoming order offer for Swiggy/Zomato style offer card
        const pendingOffer = data.find(o => 
          !o.riderAcceptedAt && 
          !processedOfferIdsRef.current.has(o.id) && 
          ['CONFIRMED', 'PREPARING', 'QUALITY_CHECK', 'PACKED', 'READY_FOR_PICKUP'].includes(String(o.orderStatus || o.lifecycleStatus || '').toUpperCase())
        );
        if (pendingOffer && !activeOfferRef.current) {
          activeOfferRef.current = pendingOffer;
          setActiveOffer(pendingOffer);
          setOfferCountdown(30);
        }
      }
    } catch (err) {
      console.error('Failed to load rider orders:', err);
    } finally {
      loadedOnce.current = true;
      setLoading(false);
    }
  };

  // Visibility-Aware Polling (15s polling, pauses when document.hidden)
  useEffect(() => {
    if ((user?.role === 'rider' || user?.role === 'admin') && (user.approvalStatus === 'approved' || user.role === 'admin')) {
      loadOrders();

      const handleVisibilityChange = () => {
        if (!document.hidden) {
          loadOrders();
        }
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);

      const interval = setInterval(() => {
        if (!document.hidden) {
          loadOrders();
        }
      }, 10000);

      return () => {
        clearInterval(interval);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
    }
  }, [user]);

  // Real-time SSE streaming for instant order assignments & status updates (15s polling remains fallback)
  useOrderEvents({
    onOrderUpdate: () => {
      loadOrders();
    },
    enabled: Boolean(user && (user.role === 'rider' || user.role === 'admin') && (user.approvalStatus === 'approved' || user.role === 'admin'))
  });

  // Looping sound & vibration during active order offer
  useEffect(() => {
    if (!activeOffer) return;
    
    // Initial alert chime & vibration
    playOrderChime();
    if ('vibrate' in navigator) {
      try { navigator.vibrate([300, 150, 300, 150, 500]); } catch {}
    }

    const soundLoop = setInterval(() => {
      playOrderChime();
      if ('vibrate' in navigator) {
        try { navigator.vibrate([300, 150, 300, 150, 500]); } catch {}
      }
    }, 2500);

    // Only counts down; the timeout itself is handled by the effect below (a state updater
    // must not send requests: React may run it twice).
    const countdownTimer = setInterval(() => {
      setOfferCountdown(prev => Math.max(0, prev - 1));
    }, 1000);

    return () => {
      clearInterval(soundLoop);
      clearInterval(countdownTimer);
    };
  }, [activeOffer]);

  const handleAcceptOffer = async (orderId: string) => {
    try {
      await api.acceptRiderOrder(orderId);
      processedOfferIdsRef.current.add(orderId);
      activeOfferRef.current = null;
      setActiveOffer(null);
      showNotification('✓ Order offer accepted! Proceed to shop for pickup.');
      loadOrders();
    } catch (err: any) {
      showNotification(err.message || 'Failed to accept offer');
    }
  };

  const handleRejectOffer = async (orderId: string, reason = 'Declined by rider') => {
    try {
      await api.rejectRiderOrder(orderId, reason);
      showNotification('Order offer rejected and returned to dispatch queue.');
    } catch (err: any) {
      showNotification(err.message || 'Failed to reject offer');
    } finally {
      // Close the offer either way, so a failed reject (e.g. the run was already reassigned)
      // cannot leave the alarm ringing; the order list below shows the real state.
      processedOfferIdsRef.current.add(orderId);
      activeOfferRef.current = null;
      setActiveOffer(null);
      loadOrders();
    }
  };

  // Offer timed out without an answer: decline it so the run goes to the next rider.
  useEffect(() => {
    if (activeOffer && offerCountdown === 0) {
      handleRejectOffer(activeOffer.id, 'Timeout (30s elapsed)');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offerCountdown, activeOffer]);

  // Customer Unreachable 10-Minute Countdown
  useEffect(() => {
    if (!unreachableTimerActive || unreachableTimer <= 0) return;
    const interval = setInterval(() => {
      setUnreachableTimer(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [unreachableTimerActive, unreachableTimer]);

  const handleInitiateCall = async (orderId: string) => {
    try {
      const res = await api.logAndInitiateCall(orderId);
      setCallAttemptMade(true);
      showNotification(`Initiated call via secure privacy line to ${res.maskedPhone}. Call logged.`);
      if (res.virtualBridge) {
        window.location.href = res.virtualBridge;
      }
    } catch (err: any) {
      showNotification(err.message || 'Failed to connect secure customer call');
    }
  };

  const handleReturnToHub = async () => {
    if (!selectedOrder) return;
    if (!callAttemptMade) {
      alert('Protocol requires at least 1 customer call attempt before returning to hub.');
      return;
    }
    try {
      await api.updateRiderLifecycle(selectedOrder.id, {
        lifecycleStatus: 'RETURNED_TO_HUB',
        returnReason: unreachableReason,
        returnPhoto: unreachablePhoto,
        notes: `Returned to hub: ${unreachableReason}`
      });
      setUnreachableModalOpen(false);
      setSelectedOrder(null);
      showNotification('✓ Order marked Returned to Hub (Customer Unreachable). Return verified.');
      loadOrders();
    } catch (err: any) {
      alert(err.message || 'Failed to update order return status');
    }
  };

  // Refs so the GPS watcher and upload timer are NOT torn down on every location update.
  const lastFixTimeRef = useRef<number | null>(null);
  const realCoordsRef = useRef<{ lat: number; lng: number } | null>(null); // null until a real fix arrives
  const isRiderOrAdmin = user?.role === 'rider' || user?.role === 'admin';
  // Called from the Retry tap so iOS sees the location request inside a user gesture.
  const requestFixNowRef = useRef<(() => void) | null>(null);
  const isIOS = typeof navigator !== 'undefined'
    && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

  // Real GPS Location Streamer (No simulation / random math jitter)
  useEffect(() => {
    if (!isGpsStreaming || !isOnline || !isRiderOrAdmin) {
      setGpsSignalLost(false);
      setGpsError(null);
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsError('unsupported');
      return;
    }

    setGpsError(null);
    setGpsSignalLost(false);
    const streamStartedAt = Date.now();
    let fallbackInFlight = false;

    const handleFix = (pos: GeolocationPosition) => {
      const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      const now = Date.now();
      realCoordsRef.current = coords;
      lastFixTimeRef.current = now;
      setCurrentCoords(coords);
      setGpsSignalLost(false);
      setGpsError(null);
      setLastGpsPing(new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    };

    const handleError = (err: GeolocationPositionError) => {
      if (err.code === err.PERMISSION_DENIED) {
        setGpsError('denied');
        return;
      }
      // TIMEOUT / POSITION_UNAVAILABLE: high-accuracy GPS often times out on laptops and indoors.
      // Try a one-off lower-accuracy (Wi-Fi / cell) fix; the 30s monitor decides when to warn.
      if (!fallbackInFlight) {
        fallbackInFlight = true;
        navigator.geolocation.getCurrentPosition(
          (pos) => { fallbackInFlight = false; handleFix(pos); },
          (fallbackErr) => {
            fallbackInFlight = false;
            if (fallbackErr.code === fallbackErr.PERMISSION_DENIED) setGpsError('denied');
          },
          { enableHighAccuracy: false, maximumAge: 60000, timeout: 20000 }
        );
      }
    };

    const watchId = navigator.geolocation.watchPosition(handleFix, handleError, {
      enableHighAccuracy: true,
      maximumAge: 10000,
      timeout: 20000
    });
    requestFixNowRef.current = () => navigator.geolocation.getCurrentPosition(handleFix, handleError, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 20000
    });

    // Warn only after 30s without a fix, counted from the last fix or from going online.
    const monitor = setInterval(() => {
      const since = lastFixTimeRef.current ?? streamStartedAt;
      setGpsSignalLost(Date.now() - since > 30000);
    }, 5000);

    // Upload location every ~10s, but only real fixes, never the default placeholder coords.
    const ping = setInterval(() => {
      const coords = realCoordsRef.current;
      if (!coords) return;
      // PATCH /rider/location also stamps the position on every active order of this rider, which
      // is what the customer's live map reads. (A second per-order ping used to go to
      // /orders/:id/status and was rejected every time.)
      api.updateRiderOnlineLocation(coords).catch(() => {});
    }, 10000);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      requestFixNowRef.current = null;
      clearInterval(monitor);
      clearInterval(ping);
    };
  }, [isGpsStreaming, isOnline, isRiderOrAdmin, gpsRetryKey]);

  // Handler: Rider Login
  const handleRiderLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setIsSubmittingAuth(true);

    try {
      const data = await api.riderLogin({ email: loginEmail, password: loginPassword });
      setAuthSession(data.user, data.token);
      showNotification(`Welcome back, ${data.user.name}!`);
    } catch (err: any) {
      if (err.approvalStatus === 'pending_approval' || (err.message && err.message.toLowerCase().includes('pending approval'))) {
        setLoginError('Your rider application is Pending Operations Approval. Sign-in is locked until documents are verified.');
      } else {
        setLoginError(err.message || 'Login failed. Please check credentials.');
      }
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  // Handler: Rider Registration
  const handleRiderRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setIsSubmittingAuth(true);

    try {
      const res = await api.riderRegister({ ...regForm, emailCode: regEmailCode });
      setRegSuccess(res.alreadySubmitted
        ? res.message
        : 'Application submitted! Your account is Pending Operations Approval.');
      // Update session with pending rider
      if (res.rider) {
        setAuthSession(res.rider, 'temp_token_pending');
      }
    } catch (err: any) {
      setLoginError(err.message || 'Registration failed.');
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  // Handler: Toggle Online
  const handleToggleOnline = async () => {
    const next = !isOnline;
    setIsOnline(next);
    try {
      await api.setRiderOnline(next);
      showNotification(next ? 'Status: ONLINE (Receiving orders)' : 'Status: OFFLINE');
    } catch (err) {
      console.warn('Online status sync notice:', err);
    }
  };

  // 8-Stage Lifecycle Transitions
  const handleAdvanceLifecycle = async (order: Order, nextStage: string) => {
    try {
      const updated = await api.updateRiderLifecycle(order.id, { lifecycleStatus: nextStage });
      setOrders(prev => prev.map(o => o.id === updated.id ? updated : o));
      if (selectedOrder?.id === order.id) {
        setSelectedOrder(updated);
      }
      showNotification(`Status updated: ${nextStage.replace(/_/g, ' ')}`);
    } catch (err: any) {
      alert(err.message || 'Failed to update order status');
    }
  };

  // Handle PIN typing
  const handlePinChange = (idx: number, val: string) => {
    const digit = val.replace(/\D/g, '').slice(-1);
    const newPin = [...deliveryPin];
    newPin[idx] = digit;
    setDeliveryPin(newPin);
    setPinError(null);

    if (digit && idx < 3) {
      pinInputRefs[idx + 1].current?.focus();
    }
  };

  const handlePinKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !deliveryPin[idx] && idx > 0) {
      pinInputRefs[idx - 1].current?.focus();
    }
  };

  const handleOpenHandover = (order: Order) => {
    setSelectedOrder(order);
    setDeliveryPin(['', '', '', '']);
    setPinError(null);
    setHandoverSuccess(false);
    setPodPhoto(null);
    setIsReturningBox(true);
    setCoolerCheckResult(null);
    setScannedBoxId(order.coolerId || `${REGION_CONFIG.boxPrefix}-417`);
    setTimeout(() => pinInputRefs[0].current?.focus(), 150);
  };

  const handleRunCoolerInspection = async () => {
    if (!selectedOrder) return;
    try {
      setIsCheckingCooler(true);
      const res = await api.checkCoolerHealth(scannedBoxId || selectedOrder.coolerId, selectedOrder.id);
      setCoolerCheckResult(res);
      showNotification(res.message);
    } catch (e: any) {
      alert(e.message || 'Cooler compliance audit failed');
    } finally {
      setIsCheckingCooler(false);
    }
  };

  

  const handleSubmitHandover = async () => {
    if (!selectedOrder) return;
    if (pinLockoutSeconds > 0) {
      setPinError(`Security lockout active. Please wait ${pinLockoutSeconds}s before retrying.`);
      return;
    }
    const enteredPin = deliveryPin.join('').trim();
    if (enteredPin.length !== 4) {
      setPinError('Please enter the full 4-digit customer delivery PIN.');
      return;
    }

    const isCod = selectedOrder.paymentMethod?.toLowerCase().includes('cash') || selectedOrder.paymentMethod?.toLowerCase().includes('cod');
    const collectedAmt = isCod ? Number(cashCollectedInput || selectedOrder.total) : undefined;

    // Offline Elevator/Basement Queue Resilience
    if (!navigator.onLine) {
      const rawQueue = localStorage.getItem('brisketbox_offline_handover_queue');
      const queue = rawQueue ? JSON.parse(rawQueue) : [];
      queue.push({
        orderId: selectedOrder.id,
        handoverData: {
          deliveryPin: enteredPin,
          pin: enteredPin,
          coolerReturned: isReturningBox,
          cashCollected: isCod,
          cashAmount: collectedAmt,
          podImage: podPhoto || undefined,
          notes: 'Handover verified in offline mode. Auto-synced upon reconnection.'
        },
        status: 'pending',
        timestamp: new Date().toISOString()
      });
      localStorage.setItem('brisketbox_offline_handover_queue', JSON.stringify(queue));
      setOfflineQueueCount(queue.length);
      setHandoverSuccess(true);
      // NOTE: Do NOT add COD cash to cash-in-hand while only queued offline; only server confirmation records cash
      playOrderChime();
      showNotification('Queued in Offline Storage (Pending Sync). Will auto-sync when network returns.');
      // Show Pending Sync status in local state instead of Delivered:
      setOrders(prev => prev.map(o => o.id === selectedOrder.id ? { ...o, status: 'Pending Sync', lifecycleStatus: 'PENDING_SYNC' } : o));
      setTimeout(() => {
        setSelectedOrder(null);
        setHandoverSuccess(false);
      }, 2000);
      return;
    }

    try {
      setIsVerifying(true);
      setPinError(null);

      const updated = await api.handoverOrder(selectedOrder.id, {
        deliveryPin: enteredPin,
        pin: enteredPin,
        coolerReturned: isReturningBox,
        cashCollected: isCod,
        cashAmount: collectedAmt,
        podImage: podPhoto || undefined,
        notes: isReturningBox
          ? `Returned Box #${scannedBoxId}. Condition: Lid=${boxInspection.lidIntact ? 'OK' : 'Damaged'}, Gasket=${boxInspection.cleanGasket ? 'OK' : 'Leak'}. Logged for hub sanitisation.`
          : 'Customer retained cold box for next order return pickup.'
      });

      setHandoverSuccess(true);
      setPinRemainingAttempts(3);
      if (collectedAmt) {
        setCashInHand(prev => prev + collectedAmt);
      }
      playOrderChime();
      setOrders(prev => prev.map(o => o.id === updated.id ? updated : o));
      showNotification(`✓ Delivered! ₹${RIDER_PAY_PER_DELIVERY} added to today's earnings.`);
      loadOrders();
      // The "Delivery completed" screen stays until the rider taps "Back to Home".
    } catch (err: any) {
      if (err.locked || err.remainingSec) {
        setPinLockoutSeconds(err.remainingSec || 300);
        setPinError(`Lockout Active: 3 incorrect attempts. Retry in ${err.remainingSec || 300}s.`);
      } else if (err.remainingAttempts !== undefined) {
        setPinRemainingAttempts(err.remainingAttempts);
        setPinError(`Invalid PIN. ${err.remainingAttempts} attempt(s) remaining before security lockout.`);
      } else {
        setPinError(err.message || 'Invalid delivery PIN. Please ask customer to check their screen.');
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handlePhotoCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPodPhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // =========================================================================
  // VIEW 1: AUTHENTICATION & ONBOARDING GATE (When not logged in as Rider/Admin)
  // =========================================================================
  // Opening animation: once per app open (per browser tab session).
  const splashEl = showSplash ? <RiderSplash onDone={finishSplash} /> : null;

  if (!user || (user.role !== 'rider' && user.role !== 'admin')) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#f6f6f7] text-slate-900 flex flex-col font-sans selection:bg-rose-200">
        {splashEl}
        {isSubmittingAuth && authMode === 'login' && <RiderLoading label="Signing you in…" />}

        {/* Illustration header */}
        <div className="bg-gradient-to-b from-rose-100 via-rose-50 to-rose-50 pt-4 pb-14 px-4">
          <div className="max-w-md mx-auto flex items-center justify-between">
            <span className="font-black text-base tracking-tight text-slate-900">
              Brisket<span className="text-[#d11243]">Box</span> <span className="text-[#b80f3b] font-bold text-sm">Rider</span>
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
          <RiderScooter className="w-60 max-w-[70%] h-auto mx-auto mt-5" />
        </div>

        <main className="relative flex-1 max-w-md w-full mx-auto px-4 -mt-10 pb-10 space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div>
              <h1 className="text-2xl font-black text-slate-900">{authMode === 'login' ? 'Welcome back' : 'Become a BrisketBox rider'}</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {authMode === 'login'
                  ? 'Sign in to start delivering today.'
                  : `Earn ₹${RIDER_PAY_PER_DELIVERY} for every delivery in ${SERVICE_CITIES.join(', ')}.`}
              </p>
            </div>

            {/* Tab Switcher */}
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
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          {regSuccess && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-[#5c071d] text-xs flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#b80f3b] shrink-0" />
              <span>{regSuccess}</span>
            </div>
          )}

          {authMode === 'login' ? (
            <form onSubmit={handleRiderLogin} className="space-y-3.5 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm text-xs text-slate-800">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Rider Email or Phone</label>
                <input
                  type="text"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="rider@brisketbox.in"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 focus:outline-none focus:border-[#d11243] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 focus:outline-none focus:border-[#d11243] focus:bg-white"
                />
                <div className="flex justify-end mt-1.5">
                  <button type="button" onClick={() => setForgotOpen(true)} className="text-[11px] font-bold text-[#b80f3b] hover:underline cursor-pointer">
                    Forgot password?
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmittingAuth}
                className="w-full py-3 bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold rounded-xl transition cursor-pointer disabled:opacity-50 shadow-md flex items-center justify-center gap-2"
              >
                {isSubmittingAuth ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Bike className="w-4 h-4" />}
                <span>Log in</span>
              </button>
              <OtpLoginForm role="rider" />
              <ForgotPasswordModal
                isOpen={forgotOpen}
                onClose={() => setForgotOpen(false)}
                role="rider"
                initialIdentifier={loginEmail}
                onReset={(id) => { setLoginEmail(id); setLoginPassword(''); }}
              />
            </form>
          ) : (
            <form onSubmit={handleRiderRegister} className="space-y-3 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm text-xs text-slate-800">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Full Legal Name</label>
                <input
                  type="text"
                  required
                  value={regForm.name}
                  onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                  placeholder="Full Name"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 focus:outline-none focus:border-[#d11243] focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                    placeholder="ramesh@gmail.com"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 focus:outline-none focus:border-[#d11243] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Mobile Phone</label>
                  <input
                    type="tel"
                    required
                    value={regForm.phone}
                    onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                    placeholder="+91 98801 00000"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 focus:outline-none focus:border-[#d11243] focus:bg-white"
                  />
                </div>
              </div>

              <EmailCodeField email={regForm.email} code={regEmailCode} onCodeChange={setRegEmailCode} />

              <div>
                <label className="block text-slate-700 font-bold mb-1">Set Password</label>
                <input
                  type="password"
                  required
                  value={regForm.password}
                  onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 focus:outline-none focus:border-[#d11243] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1" htmlFor="rider-city">City</label>
                <select
                  id="rider-city"
                  value={regForm.city}
                  onChange={(e) => setRegForm({ ...regForm, city: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 focus:outline-none focus:border-[#d11243] focus:bg-white"
                >
                  {SERVICE_CITIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">You will get deliveries in this city only.</p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Vehicle Type</label>
                  <select
                    value={regForm.vehicleType}
                    onChange={(e) => setRegForm({ ...regForm, vehicleType: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 focus:outline-none focus:border-[#d11243] focus:bg-white"
                  >
                    <option value="Electric 2-Wheeler (EV)">Electric 2-Wheeler (EV)</option>
                    <option value="Motorcycle (Petrol)">Motorcycle (Petrol)</option>
                    <option value="Scooter">Scooter</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Vehicle Reg Number</label>
                  <input
                    type="text"
                    required
                    value={regForm.vehicleNumber}
                    onChange={(e) => setRegForm({ ...regForm, vehicleNumber: e.target.value })}
                    placeholder="KA-04-EV-9999"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 font-mono focus:outline-none focus:border-[#d11243] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Driving License Number</label>
                <input
                  type="text"
                  required
                  value={regForm.licenseNumber}
                  onChange={(e) => setRegForm({ ...regForm, licenseNumber: e.target.value })}
                  placeholder="DL-0420240091823"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 font-mono focus:outline-none focus:border-[#d11243] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">UPI ID for Payouts</label>
                <input
                  type="text"
                  required
                  value={regForm.upiId}
                  onChange={(e) => setRegForm({ ...regForm, upiId: e.target.value })}
                  placeholder="rider@oksbi or phone@paytm"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 font-mono focus:outline-none focus:border-[#d11243] focus:bg-white"
                />
              </div>

              {/* Document KYC Uploads */}
              <div className="pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-slate-800 font-bold text-xs">Required Verification Documents</span>
                  <span className="text-[11px] text-slate-400 font-normal">Photo / PDF</span>
                </div>
                
                <div className="space-y-2">
                  {/* DL Upload */}
                  <div className="p-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-700 text-[11px] flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-slate-500" />
                        <span>Driving License (DL)</span>
                      </div>
                      <p className="text-[11px] text-slate-400">Front photo or PDF</p>
                    </div>
                    <label className="cursor-pointer px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-50 shadow-xs">
                      {regForm.licenseDocImage ? '✓ Uploaded' : 'Upload DL'}
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        className="hidden"
                        onChange={(e) => handleDocUpload('licenseDocImage', e)}
                      />
                    </label>
                  </div>

                  {/* RC Upload */}
                  <div className="p-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-700 text-[11px] flex items-center gap-1.5">
                        <Bike className="w-3.5 h-3.5 text-slate-500" />
                        <span>Vehicle RC Certificate</span>
                      </div>
                      <p className="text-[11px] text-slate-400">Registration document</p>
                    </div>
                    <label className="cursor-pointer px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-50 shadow-xs">
                      {regForm.rcDocImage ? '✓ Uploaded' : 'Upload RC'}
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        className="hidden"
                        onChange={(e) => handleDocUpload('rcDocImage', e)}
                      />
                    </label>
                  </div>

                  {/* Selfie Upload */}
                  <div className="p-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-700 text-[11px] flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5 text-slate-500" />
                        <span>Rider Selfie / ID Photo</span>
                      </div>
                      <p className="text-[11px] text-slate-400">Clear face photo for badge</p>
                    </div>
                    <label className="cursor-pointer px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-50 shadow-xs">
                      {regForm.selfieImage ? '✓ Uploaded' : 'Upload Photo'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleDocUpload('selfieImage', e)}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmittingAuth}
                className="w-full py-3 bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold rounded-xl transition cursor-pointer disabled:opacity-50 shadow-md flex items-center justify-center gap-2 mt-2"
              >
                {isSubmittingAuth ? <RefreshCw className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                <span>Submit Rider Application</span>
              </button>
            </form>
          )}
        </main>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: PENDING APPROVAL NOTICE (When registered but not approved yet)
  // =========================================================================
  if (user?.role !== 'admin' && user?.approvalStatus === 'pending_approval') {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#f4f6f8] text-slate-900 flex flex-col font-sans selection:bg-rose-200">
        {splashEl}
        <header className="bg-white border-b border-slate-200/90 text-slate-900 shadow-xs px-4 py-3">
          <div className="max-w-md mx-auto flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PortalRoleLogo role={user?.role} portal="rider" className="w-5 h-5 text-[#d11243]" />
              <span className="font-black text-sm text-slate-900">BrisketBox Fleet Partner</span>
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
            <h2 className="text-lg font-black text-slate-900">Pending Background & Document Verification</h2>
            <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
              Hello <strong className="text-slate-900">{user.name}</strong>, your onboarding documents have been received and are undergoing verification by Central Fleet Operations.
            </p>
          </div>

          {/* Application Details */}
          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs text-left text-xs space-y-2.5 w-full">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <span className="text-slate-500">Account ID:</span>
              <span className="font-mono text-slate-900 font-bold">{user.id}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Review Status:</span>
              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-[#7a0a27] font-bold text-[11px] border border-rose-200">
                PENDING OPERATIONS AUDIT
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Vehicle Registered:</span>
              <span className="text-slate-800 font-medium">{user.vehicleType || 'Electric 2-Wheeler'} ({user.vehicleNumber || 'Pending'})</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Target Region:</span>
              <span className="text-slate-800 font-medium">{REGION_CONFIG.city} Hub ({REGION_CONFIG.hubName})</span>
            </div>
          </div>

          {/* KYC Document Checklist */}
          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs text-left text-xs w-full space-y-2">
            <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">KYC Audit Checklist</div>
            
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <span className="flex items-center gap-1.5 text-slate-600">
                {Boolean((user as any).licenseDocId || (user as any).licenseDocUrl) ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <Clock className="w-3.5 h-3.5 text-[#d11243]" />}
                <span>Driving licence photo</span>
              </span>
              <span className={`font-semibold text-[11px] px-2 py-0.5 rounded-md ${Boolean((user as any).licenseDocId || (user as any).licenseDocUrl) ? 'text-emerald-700 bg-emerald-50' : 'text-[#7a0a27] bg-rose-50'}`}>
                {Boolean((user as any).licenseDocId || (user as any).licenseDocUrl) ? 'Uploaded' : 'Not uploaded'}
              </span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <span className="flex items-center gap-1.5 text-slate-600">
                {Boolean((user as any).rcDocId || (user as any).rcDocUrl) ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <Clock className="w-3.5 h-3.5 text-[#d11243]" />}
                <span>Vehicle RC photo</span>
              </span>
              <span className={`font-semibold text-[11px] px-2 py-0.5 rounded-md ${Boolean((user as any).rcDocId || (user as any).rcDocUrl) ? 'text-emerald-700 bg-emerald-50' : 'text-[#7a0a27] bg-rose-50'}`}>
                {Boolean((user as any).rcDocId || (user as any).rcDocUrl) ? 'Uploaded' : 'Not uploaded'}
              </span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="flex items-center gap-1.5 text-slate-600">
                {Boolean((user as any).selfieDocId || (user as any).selfieDocUrl) ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <Clock className="w-3.5 h-3.5 text-[#d11243]" />}
                <span>Selfie / ID photo</span>
              </span>
              <span className={`font-semibold text-[11px] px-2 py-0.5 rounded-md ${Boolean((user as any).selfieDocId || (user as any).selfieDocUrl) ? 'text-emerald-700 bg-emerald-50' : 'text-[#7a0a27] bg-rose-50'}`}>
                {Boolean((user as any).selfieDocId || (user as any).selfieDocUrl) ? 'Uploaded' : 'Not uploaded'}
              </span>
            </div>
          </div>

          {/* Timeline */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-left text-xs w-full space-y-2">
            <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Verification Steps</div>
            <div className="space-y-1.5 text-[11px]">
              <div className="flex items-center gap-2 text-emerald-700 font-medium">
                <span className="w-4 h-4 rounded-full bg-emerald-200 text-emerald-800 text-[11px] flex items-center justify-center font-bold">1</span>
                <span>Profile & Documents Submitted</span>
              </div>
              <div className="flex items-center gap-2 text-[#8f0a2c] font-medium">
                <span className="w-4 h-4 rounded-full bg-rose-200 text-[#7a0a27] text-[11px] flex items-center justify-center font-bold">2</span>
                <span>Operations Audit & Background Check (In Progress)</span>
              </div>
              <div className="flex items-center gap-2 text-slate-400">
                <span className="w-4 h-4 rounded-full bg-slate-200 text-slate-600 text-[11px] flex items-center justify-center font-bold">3</span>
                <span>Insulated Bag & Gear Handover at {REGION_CONFIG.city} Hub</span>
              </div>
            </div>
          </div>

          {/* Support contact (shown only when VITE_SUPPORT_EMAIL is configured) */}
          {SUPPORT_EMAIL && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-left text-[11px] text-[#5c071d] w-full flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-bold">Need help with your application?</div>
              <div className="text-[#8f0a2c] break-all">{SUPPORT_EMAIL}</div>
            </div>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="shrink-0 px-2.5 py-1 bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold rounded-lg text-xs"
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
                  const data = await api.riderLogin({ email: regForm.email.trim(), password: regForm.password });
                  setAuthSession(data.user, data.token);
                } catch (err: any) {
                  showNotification(err.approvalStatus === 'pending_approval'
                    ? 'Still in verification review. We will notify you once approved.'
                    : err.message || 'Could not check your status. Please try again.');
                }
              }}
              className="flex-1 py-2.5 bg-[#d11243] hover:bg-[#b80f3b] text-white rounded-xl text-xs font-bold cursor-pointer transition flex items-center justify-center gap-1.5"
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
  // VIEW 3: APPROVED RIDER PARTNER DASHBOARD (Full 8-Stage Operations Terminal)
  // =========================================================================
  const activeOrders = orders.filter(
    (o) => o.orderStatus !== 'DELIVERED' && o.orderStatus !== 'CANCELLED'
  );
  const deliveredOrders = orders.filter((o) => o.orderStatus === 'DELIVERED');

  // ---------------------------------------------------------------------------
  // Rider app look: crimson-and-white theme with bottom tabs (Home, Orders, Current, Earnings, Profile).
  // Every action still calls the same handlers as before (offer, PIN handover, cash, cold box,
  // customer unreachable), so only the screens changed.
  // ---------------------------------------------------------------------------
  const firstName = String(user.name || 'Rider').trim().split(/\s+/)[0];
  const hourNow = new Date().getHours();
  const greeting = hourNow < 12 ? 'Good morning' : hourNow < 17 ? 'Good afternoon' : 'Good evening';
  const isCodOrder = (o: Order) => /cash|cod/i.test(String(o.paymentMethod || ''));
  const itemsSummary = (o: Order) => (o.items || []).map(i => `${i.quantity}× ${i.name}`).join(', ');
  const itemCount = (o: Order) => (o.items || []).reduce((s, i) => s + (Number(i.quantity) || 1), 0);
  const timeOf = (stamp?: string | null) => {
    if (!stamp) return '';
    const t = new Date(stamp);
    return Number.isNaN(t.getTime()) ? '' : t.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  };

  // Completed deliveries per day for the last 7 days (rider pay is a flat amount per delivery).
  const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (6 - i));
    return d;
  });
  const perDay = last7Days.map(d => ({
    label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
    count: deliveredOrders.filter(o => {
      const t = new Date(o.deliveredAt || o.createdAt);
      return !Number.isNaN(t.getTime()) && dayKey(t) === dayKey(d);
    }).length
  }));
  const weekDeliveries = perDay.reduce((s, d) => s + d.count, 0);
  const busiestDay = Math.max(1, ...perDay.map(d => d.count));

  const currentOrder = activeOrders.find(o => o.id === focusOrderId) || activeOrders[0] || null;
  const openCurrent = (ord: Order) => { setFocusOrderId(ord.id); setCurrentScreen('current'); };

  const card = 'bg-white rounded-2xl border border-slate-200/90 shadow-xs';
  const brandBtn = 'bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold rounded-xl transition cursor-pointer';
  const outlineBtn = 'bg-white hover:bg-rose-50 text-[#b80f3b] border border-[#d11243] font-bold rounded-xl transition cursor-pointer';

  const OnlineSwitch = (
    <button
      type="button"
      role="switch"
      aria-checked={isOnline}
      aria-label={isOnline ? 'Go offline' : 'Go online'}
      onClick={handleToggleOnline}
      className={`relative w-12 h-7 rounded-full transition cursor-pointer shrink-0 ${isOnline ? 'bg-emerald-500' : 'bg-slate-300'}`}
    >
      <span className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${isOnline ? 'left-6' : 'left-1'}`} />
    </button>
  );

  const screenTitle = ({ title, count, back }: { title: string; count?: number; back?: boolean }) => (
    <div className="flex items-center gap-2 pt-1">
      {back && (
        <button onClick={() => setCurrentScreen('orders')} aria-label="Back to orders" className="p-1 -ml-1 text-slate-700 cursor-pointer">
          <ArrowLeft className="w-5 h-5" />
        </button>
      )}
      <h1 className="text-xl font-black text-slate-900">{title}</h1>
      {count !== undefined && count > 0 && (
        <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#d11243] text-white text-[11px] font-black flex items-center justify-center">{count}</span>
      )}
    </div>
  );

  const statTile = ({ icon, value, label, onClick, tone = 'brand' }: { icon: React.ReactNode; value: React.ReactNode; label: string; onClick?: () => void; tone?: 'brand' | 'cash' }) => (
    <div
      onClick={onClick}
      className={`flex items-center gap-2.5 p-3 rounded-xl ${tone === 'cash' ? 'bg-rose-50 border border-rose-200' : 'bg-rose-50/70'} ${onClick ? 'cursor-pointer hover:brightness-95' : ''}`}
    >
      <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${tone === 'cash' ? 'bg-rose-100 text-[#8f0a2c]' : 'bg-white text-[#d11243]'}`}>{icon}</span>
      <div className="min-w-0">
        <span className="block text-base font-black text-slate-900 leading-tight truncate">{value}</span>
        <span className="block text-[11px] text-slate-500 font-medium">{label}</span>
      </div>
    </div>
  );

  const EmptyOrders = (
    <div className={`${card} p-8 text-center space-y-3`}>
      <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-50 flex items-center justify-center">
        <Package className="w-8 h-8 text-[#d11243]" />
      </div>
      <h3 className="font-black text-slate-900">{isOnline ? 'Waiting for orders' : 'You are offline'}</h3>
      <p className="text-xs text-slate-500 max-w-xs mx-auto">
        {isOnline ? 'Stay online. New orders from partner shops in your city will pop up here.' : 'Go online to start receiving delivery orders.'}
      </p>
      {isOnline ? (
        <button onClick={loadOrders} className={`${outlineBtn} px-4 py-2 text-xs inline-flex items-center gap-1.5`}>
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      ) : (
        <button onClick={handleToggleOnline} className={`${brandBtn} px-5 py-2.5 text-xs`}>Go online</button>
      )}
    </div>
  );

  /** Compact order card used on Home and in the Orders list. */
  const orderSummaryCard = (ord: Order) => {
    const stage = riderStageOf(ord);
    return (
      <div className={`${card} p-4 space-y-3`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#d11243] text-white flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <span className="block font-black text-sm text-slate-900 truncate">Order #{ord.orderNumber || ord.id}</span>
              <span className="flex items-center gap-1 text-[11px] text-slate-500 truncate">
                <Store className="w-3 h-3 shrink-0" />
                {ord.partnerName || 'Partner shop'}
              </span>
            </div>
          </div>
          <div className="text-right shrink-0">
            <span className="block font-black text-sm text-slate-900">₹{ord.total}</span>
            <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-rose-50 text-[#8f0a2c] text-[11px] font-bold">
              {RIDER_STAGE_LABEL[stage] || stage.replace(/_/g, ' ')}
            </span>
          </div>
        </div>

        <div className="flex items-start gap-2 text-xs">
          <MapPin className="w-4 h-4 text-[#d11243] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <span className="block font-bold text-slate-900 truncate">{ord.customerName}</span>
            <span className="block text-[11px] text-slate-500 line-clamp-2">{ord.deliveryAddress}</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
          <span className="flex items-center gap-1.5 text-slate-700 min-w-0">
            <Bike className="w-4 h-4 text-[#d11243] shrink-0" />
            <span className="truncate">{itemCount(ord)} item{itemCount(ord) === 1 ? '' : 's'} · {itemsSummary(ord) || 'Pack'}</span>
          </span>
          {isCodOrder(ord) && <span className="shrink-0 px-1.5 py-0.5 rounded bg-rose-100 text-[#7a0a27] text-[11px] font-black">CASH</span>}
        </div>

        {stage === 'AWAITING_ACCEPT' ? (
          <div className="flex gap-2">
            <button onClick={() => handleRejectOffer(ord.id)} className={`${outlineBtn} flex-1 py-2.5 text-xs`}>Decline</button>
            <button onClick={() => handleAcceptOffer(ord.id)} className={`${brandBtn} flex-1 py-2.5 text-xs`}>Accept order</button>
          </div>
        ) : (
          <button onClick={() => openCurrent(ord)} className={`${brandBtn} w-full py-2.5 text-xs flex items-center justify-center gap-1.5`}>
            <span>Open order</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  };

  /** Full current-order view: route map, pickup code, customer, and the next step. */
  const currentOrderView = (ord: Order) => {
    const stage = riderStageOf(ord);
    const headline: Record<string, string> = {
      AWAITING_ACCEPT: 'New order waiting for you',
      SHOP_PREPARING: 'Head to the shop',
      READY_AT_SHOP: 'Packed and ready for pickup',
      OUT_FOR_DELIVERY: 'On the way to the customer',
      ARRIVED_AT_CUSTOMER: "At the customer's door",
    };
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-rose-50 border border-rose-200">
          <span className="w-10 h-10 rounded-full bg-white text-[#d11243] flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <span className="block font-black text-sm text-[#8f0a2c]">{headline[stage] || 'Current order'}</span>
            <span className="block text-[11px] text-slate-600">Order #{ord.orderNumber || ord.id} · ₹{ord.total} · {ord.paymentMethod || 'Payment not recorded'}</span>
          </div>
        </div>

        {ord.groupOrderId && (() => {
          const sameDrop = activeOrders.filter(o => o.groupOrderId === ord.groupOrderId).length;
          return (
            <p className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-[11px] font-bold">
              Group drop · {ord.groupBuilding || 'same building'}{sameDrop > 1 ? ` · ${sameDrop} orders` : ''}
            </p>
          );
        })()}

        {/* Pickup and drop-off */}
        <div className={`${card} p-4 space-y-3`}>
          <div className="flex gap-3">
            <div className="flex flex-col items-center">
              <span className="w-8 h-8 rounded-full bg-rose-50 text-[#d11243] flex items-center justify-center"><Store className="w-4 h-4" /></span>
              <span className="w-px flex-1 bg-slate-200 my-1" />
            </div>
            <div className="pb-2 min-w-0 flex-1">
              <span className="flex justify-between gap-2 text-[11px] font-bold text-[#b80f3b]">
                <span>Pickup</span>
                {timeOf(ord.outForDeliveryAt) ? <span className="text-emerald-600">Picked up {timeOf(ord.outForDeliveryAt)}</span>
                  : timeOf(ord.riderAcceptedAt) ? <span className="text-slate-500">Accepted {timeOf(ord.riderAcceptedAt)}</span> : null}
              </span>
              <span className="block text-sm font-bold text-slate-900">{ord.partnerName || 'Partner shop'}</span>
              {ord.coolerId && <span className="block text-[11px] text-slate-500">Cold box {ord.coolerId}</span>}
            </div>
          </div>
          {(stage === 'OUT_FOR_DELIVERY' || stage === 'ARRIVED_AT_CUSTOMER') && (
            <div className="flex gap-3">
              <div className="flex flex-col items-center">
                <span className="w-8 h-8 rounded-full bg-[#d11243] text-white flex items-center justify-center"><Bike className="w-4 h-4" /></span>
                <span className="w-px flex-1 bg-slate-200 my-1" />
              </div>
              <div className="pb-2 min-w-0">
                <span className="block text-[11px] font-bold text-[#b80f3b]">{stage === 'ARRIVED_AT_CUSTOMER' ? 'Arrived' : 'On the way'}</span>
                <span className="block text-xs text-slate-600">{stage === 'ARRIVED_AT_CUSTOMER' ? 'You are at the customer’s address' : 'Heading to the customer'}</span>
              </div>
            </div>
          )}
          <div className="flex gap-3">
            <span className="w-8 h-8 rounded-full bg-rose-50 text-[#d11243] flex items-center justify-center shrink-0"><MapPin className="w-4 h-4" /></span>
            <div className="min-w-0 flex-1">
              <span className="block text-[11px] font-bold text-[#b80f3b]">Drop-off</span>
              <span className="block text-sm font-bold text-slate-900">{ord.customerName}</span>
              <span className="block text-xs text-slate-600 leading-snug">{ord.deliveryAddress}</span>
              <span className="block text-[11px] font-mono text-slate-400 mt-0.5">
                •••• •••• {ord.customerPhone ? ord.customerPhone.slice(-4) : (ord.addressDetails?.phone ? ord.addressDetails.phone.slice(-4) : '••••')}
              </span>
            </div>
          </div>
          {ord.deliveryNotes && (
            <p className="text-xs text-[#5c071d] bg-rose-50 p-2.5 rounded-lg border border-rose-200 font-medium">Note: "{ord.deliveryNotes}"</p>
          )}
          <div className="flex gap-2 pt-1">
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(ord.deliveryAddress + `, ${REGION_CONFIG.city}`)}&travelmode=two_wheeler`}
              target="_blank"
              rel="noopener noreferrer"
              className={`${brandBtn} flex-1 py-2.5 text-xs flex items-center justify-center gap-1.5`}
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Navigate</span>
            </a>
            <button onClick={() => handleInitiateCall(ord.id)} className={`${outlineBtn} flex-1 py-2.5 text-xs flex items-center justify-center gap-1.5`}>
              <Phone className="w-3.5 h-3.5" />
              <span>Call customer</span>
            </button>
          </div>
        </div>

        <div className={`${card} p-4 space-y-2`}>
          <span className="block text-xs font-bold text-slate-500">Items ({itemCount(ord)})</span>
          <ul className="text-xs text-slate-800 space-y-1">
            {(ord.items || []).map((it, idx) => (
              <li key={`${it.productId}-${idx}`} className="flex justify-between gap-2">
                <span className="min-w-0 truncate">{it.quantity}× {it.name}</span>
                {it.netWeight && <span className="text-slate-400 shrink-0">{it.netWeight}</span>}
              </li>
            ))}
          </ul>
        </div>

        {/* Route map */}
        <RiderDeliveryMap
          riderCoords={currentCoords}
          customerAddress={ord.deliveryAddress}
          customerCoords={ord.addressDetails?.lat != null ? { lat: Number(ord.addressDetails.lat), lng: Number(ord.addressDetails.lng) } : null}
          shopName={ord.partnerName || 'Partner shop'}
          riderLabel="You"
          className="h-48 w-full rounded-2xl overflow-hidden border border-slate-200 shadow-2xs"
        />

        {(stage === 'SHOP_PREPARING' || stage === 'READY_AT_SHOP') && (
          <div className={`rounded-2xl p-4 text-xs border ${stage === 'READY_AT_SHOP' ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200'}`}>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className={`text-[11px] font-black block ${stage === 'READY_AT_SHOP' ? 'text-emerald-800' : 'text-[#7a0a27]'}`}>
                  {stage === 'READY_AT_SHOP' ? 'Packed: show this pickup code' : 'Shop is preparing this order'}
                </span>
                <span className="text-[11px] text-slate-700 font-medium block mt-0.5">
                  {stage === 'READY_AT_SHOP'
                    ? `Show this code to the butcher at ${ord.partnerName || 'the shop'}. The run starts as soon as they enter it.`
                    : `Head to ${ord.partnerName || 'the shop'}. When it is packed, show this code to the butcher.`}
                </span>
              </div>
              <span className="shrink-0 font-mono font-black text-xl text-slate-900 bg-white border border-slate-300 px-3 py-1.5 rounded-xl tracking-[0.3em] shadow-2xs">
                {ord.pickupCode || '••••'}
              </span>
            </div>
          </div>
        )}

        <div className="space-y-2 pt-1">
          {stage === 'AWAITING_ACCEPT' && (
            <div className="flex gap-2">
              <button onClick={() => handleRejectOffer(ord.id)} className={`${outlineBtn} flex-1 py-3 text-sm`}>Decline</button>
              <button onClick={() => handleAcceptOffer(ord.id)} className={`${brandBtn} flex-1 py-3 text-sm`}>Accept order</button>
            </div>
          )}
          {stage === 'OUT_FOR_DELIVERY' && (
            <button onClick={() => handleAdvanceLifecycle(ord, 'ARRIVED_AT_CUSTOMER')} className={`${brandBtn} w-full py-3 text-sm flex items-center justify-center gap-1.5`}>
              <MapPin className="w-4 h-4" />
              <span>I've arrived at the customer</span>
            </button>
          )}
          {(stage === 'ARRIVED_AT_CUSTOMER' || stage === 'OUT_FOR_DELIVERY') && (
            <button
              onClick={() => handleOpenHandover(ord)}
              className={stage === 'ARRIVED_AT_CUSTOMER'
                ? 'w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-sm transition cursor-pointer shadow-md flex items-center justify-center gap-1.5'
                : `${outlineBtn} w-full py-2.5 text-xs flex items-center justify-center gap-1.5`}
            >
              <Lock className="w-4 h-4" />
              <span>{stage === 'ARRIVED_AT_CUSTOMER' ? 'Enter customer PIN & complete delivery' : 'Complete delivery (customer PIN)'}</span>
            </button>
          )}
          {(stage === 'ARRIVED_AT_CUSTOMER' || stage === 'OUT_FOR_DELIVERY') && (
            <button
              onClick={() => {
                setSelectedOrder(ord);
                setUnreachableModalOpen(true);
                setUnreachableTimerActive(true);
              }}
              className="w-full py-2.5 bg-white hover:bg-slate-50 text-slate-600 border border-slate-300 font-bold rounded-xl text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
            >
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Can't deliver? Customer not reachable</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const NAV_ITEMS: { key: typeof currentScreen; label: string; icon: React.ReactNode }[] = [
    { key: 'home', label: 'Home', icon: <Home className="w-5 h-5" /> },
    { key: 'orders', label: 'Orders', icon: <ClipboardList className="w-5 h-5" /> },
    { key: 'current', label: 'Current', icon: <Bike className="w-6 h-6" /> },
    { key: 'earnings', label: 'Earnings', icon: <Wallet className="w-5 h-5" /> },
    { key: 'profile', label: 'Profile', icon: <UserRound className="w-5 h-5" /> },
  ];

  return (
    <div className="portal-app min-h-screen w-full overflow-x-hidden bg-[#f6f6f7] text-slate-900 flex flex-col font-sans selection:bg-rose-200">
      {splashEl}

      {/* HOME: crimson greeting header with the online switch */}
      {currentScreen === 'home' && (
        <header className="bg-[#d11243] text-white px-4 pt-4 pb-6 rounded-b-3xl shadow-sm">
          <div className="max-w-md mx-auto space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                  <PortalRoleLogo role={user?.role} portal="rider" className="w-4 h-4 text-white" />
                </span>
                <span className="font-black text-sm tracking-tight">BrisketBox Rider</span>
              </div>
              <div className="flex items-center gap-1.5">
                {isOffline && (
                  <span className="px-2 py-1 rounded-full text-[11px] font-bold bg-white/20 flex items-center gap-1">
                    <WifiOff className="w-3 h-3" />
                    No internet
                  </span>
                )}
                <EnableNotificationsButton compactOnMobile />
                <button
                  onClick={() => { setSoundEnabled(!soundEnabled); if (!soundEnabled) playOrderChime(); }}
                  aria-label={soundEnabled ? 'Turn order sound off' : 'Turn order sound on'}
                  className="p-2 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
                >
                  {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <h1 className="text-2xl font-black leading-tight">{greeting}, {firstName}!</h1>
              <p className="text-sm text-rose-50">Ready to deliver fresh meat today?</p>
            </div>
            <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-white text-slate-900 shadow-sm">
              <span className={`w-3 h-3 rounded-full shrink-0 ${isOnline ? 'bg-emerald-500' : 'bg-slate-400'}`} />
              <div className="flex-1 min-w-0">
                <span className="block font-black text-sm">{isOnline ? "You're online" : "You're offline"}</span>
                <span className="block text-[11px] text-slate-500">
                  {isOnline
                    ? (gpsError ? 'Location is off: turn it on to get orders' : gpsSignalLost ? 'Looking for GPS signal…' : 'Accepting orders · Stay safe!')
                    : 'Go online to receive orders'}
                </span>
              </div>
              {OnlineSwitch}
            </div>
          </div>
        </header>
      )}

      <main className={`flex-1 max-w-md w-full mx-auto px-4 ${currentScreen === 'home' ? 'pt-4' : 'pt-5'} pb-28 space-y-4 min-w-0`}>

        {/* GPS problem banner (all tabs) */}
        {isOnline && (gpsError || gpsSignalLost) && (
          <div className={`p-3 border rounded-2xl text-xs font-bold flex items-center justify-between gap-2 ${gpsError ? 'bg-rose-50 border-rose-300 text-[#5c071d]' : 'bg-rose-50 border-rose-300 text-rose-800 animate-pulse'}`}>
            <div className="flex items-center gap-2">
              <AlertCircle className={`w-4 h-4 shrink-0 ${gpsError ? 'text-[#b80f3b]' : 'text-rose-600'}`} />
              <span>
                {gpsError === 'unsupported'
                  ? 'This browser cannot share location. Open the rider app in Chrome or Safari on your phone.'
                  : isIOS && (gpsError === 'denied' || !lastGpsPing)
                    ? 'iPhone is not sharing location. Settings → Privacy & Security → Location Services: turn it On, then tap Safari Websites → "While Using the App" and turn on Precise Location. Then fully close BrisketBox, reopen it and tap Retry → Allow.'
                    : gpsError === 'denied'
                      ? 'Location permission is blocked. Tap the lock icon next to the address bar → Site settings → Location → Allow, then tap Retry. On a phone, also turn on Location in system settings.'
                      : 'No location fix for over 30s. Turn on device Location / high-accuracy mode, or move near a window or open sky.'}
              </span>
            </div>
            {gpsError === 'unsupported' ? null : (
              <button
                type="button"
                onClick={() => {
                  requestFixNowRef.current?.();
                  setGpsError(null);
                  setGpsSignalLost(false);
                  setGpsRetryKey(k => k + 1);
                }}
                className={`shrink-0 text-[11px] uppercase font-mono px-2 py-1 rounded ${gpsError ? 'bg-rose-200 text-[#5c071d]' : 'bg-rose-200 text-rose-900'}`}
              >
                Retry
              </button>
            )}
          </div>
        )}

        {/* Action notice */}
        {actionNotice && (
          <div className="p-3 bg-slate-900 text-white rounded-2xl text-xs font-bold flex items-center gap-2 tab-enter">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{actionNotice}</span>
          </div>
        )}

        {/* Deliveries saved while offline */}
        {offlineQueueCount > 0 && (() => {
          let hasFailed = false;
          try {
            const q = JSON.parse(localStorage.getItem('brisketbox_offline_handover_queue') || '[]');
            hasFailed = Array.isArray(q) && q.some((item: any) => item.status === 'failed');
          } catch {}
          return (
            <div className={`p-3 rounded-2xl border text-xs flex items-center justify-between gap-2 ${hasFailed ? 'bg-rose-50 border-rose-200 text-rose-900' : 'bg-rose-50 border-rose-200 text-[#5c071d]'}`}>
              <div className="flex items-center gap-2">
                <Clock className={`w-4 h-4 shrink-0 ${hasFailed ? 'text-rose-500' : 'text-[#d11243]'}`} />
                <span>
                  {hasFailed
                    ? <strong className="text-rose-700">Sync failed: re-check the PIN with the customer</strong>
                    : <><strong>{offlineQueueCount} delivery(s)</strong> saved on this phone, waiting for internet.</>}
                </span>
              </div>
              <button
                onClick={syncOfflineQueue}
                className={`px-2.5 py-1 rounded-lg font-black text-[11px] cursor-pointer shrink-0 ${hasFailed ? 'bg-rose-600 hover:bg-rose-500 text-white' : 'bg-[#d11243] hover:bg-rose-400 text-slate-950'}`}
              >
                {hasFailed ? 'Retry' : 'Sync now'}
              </button>
            </div>
          );
        })()}

        <div key={currentScreen} className="tab-enter space-y-4">
        {loading && !loadedOnce.current && currentScreen !== 'profile' && <PortalSkeleton />}

        {/* ========================= HOME ========================= */}
        {!(loading && !loadedOnce.current) && currentScreen === 'home' && (
          <>
            <PortalTips
              storageKey="brisketbox_tips_rider"
              title="How your delivery app works"
              steps={[
                'Switch on "You\'re online" to get order offers.',
                'Accept an order, collect it from the shop and keep the cold box closed.',
                'At the door, ask the customer for their PIN to finish the delivery.'
              ]}
            />
            <section className={`${card} p-4 space-y-3`}>
              <div className="flex items-center justify-between">
                <h2 className="font-black text-slate-900">Today's overview</h2>
                <button onClick={() => setCurrentScreen('earnings')} className="text-xs font-bold text-[#b80f3b] cursor-pointer">View earnings</button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {statTile({ icon: <IndianRupee className="w-4 h-4" />, value: `₹${earningsToday}`, label: 'Earnings' })}
                {statTile({ icon: <CheckCircle2 className="w-4 h-4" />, value: perDay[6].count, label: 'Delivered today' })}
                {statTile({ icon: <Package className="w-4 h-4" />, value: activeOrders.length, label: 'Active orders' })}
                {statTile({ icon: <Banknote className="w-4 h-4" />, value: `₹${cashInHand}`, label: 'Cash in hand · deposit', tone: 'cash', onClick: () => setIsCashDepositModalOpen(true) })}
              </div>
            </section>

            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="font-black text-slate-900">{activeOrders.length > 1 ? 'Your orders' : 'Your order'}</h2>
                {activeOrders.length > 0 && (
                  <button onClick={() => setCurrentScreen('orders')} className="text-xs font-bold text-[#b80f3b] cursor-pointer">View all</button>
                )}
              </div>
              {activeOrders.length === 0 ? EmptyOrders : orderSummaryCard(activeOrders[0])}
            </section>
          </>
        )}

        {/* ========================= ORDERS ========================= */}
        {!(loading && !loadedOnce.current) && currentScreen === 'orders' && (
          <>
            {screenTitle({ title: 'Orders', count: activeOrders.length })}
            <div className="flex bg-white rounded-xl border border-slate-200 p-1">
              {([['active', `Active (${activeOrders.length})`], ['completed', `Completed (${deliveredOrders.length})`]] as const).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setOrdersTab(key)}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${ordersTab === key ? 'bg-[#d11243] text-white' : 'text-slate-500 hover:text-slate-800'}`}
                >
                  {label}
                </button>
              ))}
            </div>

            {ordersTab === 'active' && (
              activeOrders.length === 0 ? EmptyOrders : (
                <div className="space-y-3">
                  {activeOrders.length > 1 && (
                    <div className="flex items-center gap-2 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs">
                      <Package className="w-5 h-5 text-[#d11243] shrink-0" />
                      <span className="text-slate-700"><strong className="text-[#8f0a2c]">You have {activeOrders.length} orders.</strong> Finish each one in order.</span>
                    </div>
                  )}
                  {activeOrders.map(ord => <React.Fragment key={ord.id}>{orderSummaryCard(ord)}</React.Fragment>)}
                </div>
              )
            )}

            {ordersTab === 'completed' && (
              <div className={`${card} divide-y divide-slate-100`}>
                {deliveredOrders.length === 0 ? (
                  <p className="text-xs text-slate-500 p-6 text-center">No completed deliveries yet.</p>
                ) : (
                  deliveredOrders.map(ord => (
                    <div key={ord.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><Check className="w-4 h-4" /></span>
                        <div className="min-w-0">
                          <span className="block font-bold text-slate-900 truncate">#{ord.orderNumber || ord.id} · {ord.customerName}</span>
                          <span className="block text-[11px] text-slate-500 truncate">{ord.partnerName || 'Partner shop'} · {new Date(ord.deliveredAt || ord.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      </div>
                      <span className="font-black text-emerald-600 shrink-0">+₹{RIDER_PAY_PER_DELIVERY}</span>
                    </div>
                  ))
                )}
                {deliveredOrders.length > 0 && (
                  <div className="p-3.5 flex items-center justify-between text-sm bg-rose-50/60 rounded-b-2xl">
                    <span className="font-bold text-slate-900">Total earnings ({deliveredOrders.length} deliveries)</span>
                    <span className="font-black text-[#b80f3b]">₹{deliveredOrders.length * RIDER_PAY_PER_DELIVERY}</span>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ========================= CURRENT ORDER ========================= */}
        {!(loading && !loadedOnce.current) && currentScreen === 'current' && (
          <>
            {screenTitle({ title: 'Current order', back: true })}
            {activeOrders.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
                {activeOrders.map(o => (
                  <button
                    key={o.id}
                    onClick={() => setFocusOrderId(o.id)}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${currentOrder?.id === o.id ? 'bg-[#d11243] text-white border-[#d11243]' : 'bg-white text-slate-700 border-slate-300'}`}
                  >
                    #{o.orderNumber || o.id}
                  </button>
                ))}
              </div>
            )}
            {currentOrder ? currentOrderView(currentOrder) : EmptyOrders}
          </>
        )}

        {/* ========================= EARNINGS ========================= */}
        {!(loading && !loadedOnce.current) && currentScreen === 'earnings' && (
          <>
            {screenTitle({ title: 'Earnings' })}
            <section className="rounded-2xl p-4 bg-[#d11243] text-white shadow-sm">
              <span className="text-xs font-bold text-rose-50">Earned today</span>
              <span className="block text-3xl font-black mt-0.5">₹{earningsToday}</span>
              <span className="block text-[11px] text-rose-50 mt-1">₹{RIDER_PAY_PER_DELIVERY} for every completed delivery</span>
            </section>

            <section className={`${card} p-4 grid grid-cols-2 gap-2`}>
              {statTile({ icon: <CheckCircle2 className="w-4 h-4" />, value: perDay[6].count, label: 'Delivered today' })}
              {statTile({ icon: <TrendingUp className="w-4 h-4" />, value: weekDeliveries, label: 'Delivered in 7 days' })}
              {statTile({ icon: <Star className="w-4 h-4" />, value: user.rating ? `${user.rating}` : 'New', label: user.ratingCount ? `Rating · ${user.ratingCount} reviews` : 'Rating' })}
              {statTile({ icon: <Banknote className="w-4 h-4" />, value: `₹${cashInHand}`, label: 'Cash in hand · deposit', tone: 'cash', onClick: () => setIsCashDepositModalOpen(true) })}
            </section>

            <section className={`${card} p-4 space-y-3`}>
              <div className="flex items-center justify-between">
                <h2 className="font-black text-slate-900 text-sm">Last 7 days</h2>
                <span className="text-xs font-bold text-slate-500">₹{weekDeliveries * RIDER_PAY_PER_DELIVERY}</span>
              </div>
              <div className="flex items-end justify-between gap-2 h-36 pt-4">
                {perDay.map((d, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center justify-end gap-1 h-full">
                    <span className="text-[11px] font-bold text-slate-500">{d.count ? `₹${d.count * RIDER_PAY_PER_DELIVERY}` : ''}</span>
                    <div
                      className={`w-full max-w-7 rounded-t-md ${i === 6 ? 'bg-[#d11243]' : 'bg-rose-300'}`}
                      style={{ height: `${Math.max(4, (d.count / busiestDay) * 100)}%`, opacity: d.count ? 1 : 0.35 }}
                    />
                    <span className="text-[11px] text-slate-500">{d.label}</span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-400">Worked out from your completed deliveries.</p>
            </section>

            <section className={`${card} divide-y divide-slate-100`}>
              <h2 className="font-black text-slate-900 text-sm p-4 pb-3">Earnings breakdown</h2>
              {deliveredOrders.length === 0 ? (
                <p className="text-xs text-slate-500 p-6 pt-3 text-center">Complete deliveries to start earning.</p>
              ) : (
                deliveredOrders.slice(0, 20).map(ord => (
                  <div key={ord.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <span className="block font-bold text-slate-900 truncate">#{ord.orderNumber || ord.id}</span>
                      <span className="block text-[11px] text-slate-500 truncate">{new Date(ord.deliveredAt || ord.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{isCodOrder(ord) ? ` · Cash ₹${ord.total} collected` : ''}</span>
                    </div>
                    <span className="font-black text-emerald-600 shrink-0">+₹{RIDER_PAY_PER_DELIVERY}</span>
                  </div>
                ))
              )}
            </section>
          </>
        )}

        {/* ========================= PROFILE ========================= */}
        {currentScreen === 'profile' && (() => {
          const u = user as typeof user & { licenseDocUrl?: string; rcDocUrl?: string; selfieDocUrl?: string; licenseDocId?: string; rcDocId?: string; selfieDocId?: string };
          const approved = u.approvalStatus === 'approved';
          const pageTitle: Record<string, string> = {
            personal: 'Personal information', documents: 'Documents', vehicle: 'Vehicle information',
            bank: 'Payment details', settings: 'Settings', help: 'Help & support', edit: 'Request a change'
          };
          const detailRows = (rows: [string, string | undefined | null][]) => (
            <section className={`${card} divide-y divide-slate-100`}>
              {rows.map(([label, value]) => (
                <div key={label} className="px-4 py-3">
                  <span className="block text-[11px] text-slate-500">{label}</span>
                  <span className="block text-sm font-bold text-slate-900 break-all">{value || 'Not added'}</span>
                </div>
              ))}
            </section>
          );
          const pending = u.pendingProfileChange || null;
          const last = u.lastProfileChange || null;
          const FIELD_LABELS: Record<string, string> = {
            phone: 'Mobile number', vehicleType: 'Vehicle type', vehicleNumber: 'Vehicle number',
            licenseNumber: 'Driving licence number', upiId: 'UPI ID', licenseDoc: 'Driving licence photo', rcDoc: 'Vehicle RC photo'
          };
          const openChangeForm = () => {
            setChangeForm({
              phone: String(u.phone || '').replace(/^\+91/, ''),
              vehicleType: u.vehicleType || 'Electric 2-Wheeler (EV)',
              vehicleNumber: u.vehicleNumber || '',
              licenseNumber: u.licenseNumber || '',
              upiId: u.upiId || '',
              licenseDocImage: '',
              rcDocImage: ''
            });
            setChangeError(null);
            setProfilePage('edit');
          };
          const submitChange = async () => {
            const current: Record<string, string> = {
              phone: String(u.phone || '').replace(/^\+91/, ''), vehicleType: u.vehicleType || '', vehicleNumber: u.vehicleNumber || '',
              licenseNumber: u.licenseNumber || '', upiId: u.upiId || ''
            };
            const body: Record<string, string> = {};
            for (const key of Object.keys(current)) {
              const value = (changeForm[key] || '').trim();
              if (value && value !== current[key]) body[key] = value;
            }
            if (changeForm.licenseDocImage) body.licenseDocImage = changeForm.licenseDocImage;
            if (changeForm.rcDocImage) body.rcDocImage = changeForm.rcDocImage;
            if (Object.keys(body).length === 0) { setChangeError('You have not changed anything yet.'); return; }
            setChangeBusy(true); setChangeError(null);
            try {
              await api.requestRiderProfileChange(body);
              await refreshUser();
              setProfilePage(null);
              showNotification('Change sent. Our team will check it soon.');
            } catch (err: any) {
              setChangeError(err.message);
            } finally {
              setChangeBusy(false);
            }
          };
          const cancelChange = async () => {
            setChangeBusy(true);
            try { await api.cancelRiderProfileChange(); await refreshUser(); showNotification('Change request cancelled.'); }
            catch (err: any) { showNotification(err.message); }
            finally { setChangeBusy(false); }
          };
          const pickDoc = async (field: 'licenseDocImage' | 'rcDocImage', e: React.ChangeEvent<HTMLInputElement>) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try { const data = await compressImageTo500KB(file); setChangeForm(f => ({ ...f, [field]: data })); }
            catch (err: any) { setChangeError(err.message || 'Could not read that photo.'); }
          };

          const changeStatus = pending ? (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs space-y-2">
              <span className="flex items-center gap-1.5 font-bold text-[#7a0a27]"><Clock className="w-4 h-4" />Change waiting for approval</span>
              <ul className="space-y-1 text-slate-700">
                {Object.entries(pending.changes || {}).map(([k, v]) => (
                  <li key={k}><span className="text-slate-500">{FIELD_LABELS[k] || k}:</span> <span className="line-through text-slate-400">{pending.previous?.[k] || 'none'}</span> → <strong>{v}</strong></li>
                ))}
                {Object.keys(pending.documents || {}).map(k => <li key={k}><span className="text-slate-500">New {FIELD_LABELS[k]}</span> uploaded</li>)}
              </ul>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">Sent {new Date(pending.requestedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}. Your current details stay active until approved.</span>
                <button onClick={cancelChange} disabled={changeBusy} className="shrink-0 px-2.5 py-1.5 rounded-lg border border-rose-300 bg-white text-[#7a0a27] font-bold cursor-pointer disabled:opacity-50">Cancel</button>
              </div>
            </div>
          ) : last && Date.now() - new Date(last.decidedAt).getTime() < 7 * 86400000 ? (
            last.status === 'approved' ? (
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span><strong>Change approved.</strong> Your new {last.fields.map(f => FIELD_LABELS[f] || f).join(', ').toLowerCase()} {last.fields.length === 1 ? 'is' : 'are'} now active.</span>
              </div>
            ) : (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span><strong>Change not approved.</strong> {last.note}</span>
              </div>
            )
          ) : null;

          const changeNote = pending ? (
            <p className="text-[11px] text-slate-500 px-1">You can send a new change after this one is checked, or cancel it above.</p>
          ) : (
            <div className="space-y-1.5">
              <button onClick={openChangeForm} className={`${outlineBtn} w-full py-2.5 text-xs flex items-center justify-center gap-1.5`}>
                <Pencil className="w-3.5 h-3.5" />
                <span>Request a change</span>
              </button>
              <p className="text-[11px] text-slate-500 px-1 text-center">Our team checks every change before it goes live.</p>
            </div>
          );

          if (profilePage) {
            return (
              <>
                <div className="flex items-center gap-2 pt-1">
                  <button onClick={() => setProfilePage(null)} aria-label="Back to profile" className="p-1 -ml-1 text-slate-700 cursor-pointer">
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <h1 className="text-xl font-black text-slate-900">{pageTitle[profilePage]}</h1>
                </div>
                {['personal', 'documents', 'vehicle', 'bank'].includes(profilePage) && changeStatus}

                {profilePage === 'personal' && (
                  <>
                    <div className="flex flex-col items-center gap-1 py-2">
                      <span className="w-20 h-20 rounded-full bg-[#d11243] text-white text-3xl font-black flex items-center justify-center">{firstName.charAt(0).toUpperCase()}</span>
                      <span className="font-black text-slate-900">{u.name}</span>
                      {u.phone && <span className="text-xs text-slate-500">{u.phone}</span>}
                    </div>
                    {detailRows([['Full name', u.name], ['Email', u.email], ['Mobile number', u.phone], ['Delivery city', u.city]])}
                    {changeNote}
                  </>
                )}

                {profilePage === 'vehicle' && (
                  <>
                    <div className="flex justify-center py-2">
                      <span className="w-20 h-20 rounded-2xl bg-rose-50 text-[#d11243] flex items-center justify-center"><Bike className="w-10 h-10" /></span>
                    </div>
                    {detailRows([['Vehicle type', u.vehicleType], ['Vehicle number', u.vehicleNumber], ['Driving licence number', u.licenseNumber]])}
                    {changeNote}
                  </>
                )}

                {profilePage === 'documents' && (
                  <>
                    <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs">
                      <ShieldCheck className="w-5 h-5 text-[#d11243] shrink-0" />
                      <span className="text-slate-700">
                        <strong className="block text-[#8f0a2c]">{approved ? 'Your documents were checked and approved' : 'Your documents are being checked'}</strong>
                        Keep them up to date to avoid interruptions.
                      </span>
                    </div>
                    <section className={`${card} divide-y divide-slate-100`}>
                      {([
                        ['Driving licence', u.licenseDocId || u.licenseDocUrl, u.licenseNumber],
                        ['Vehicle RC', u.rcDocId || u.rcDocUrl, u.vehicleNumber],
                        ['Selfie photo', u.selfieDocId || u.selfieDocUrl, '']
                      ] as [string, string | undefined, string | undefined][]).map(([label, doc, sub]) => (
                        <div key={label} className="px-4 py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <span className="block text-sm font-bold text-slate-900">{label}</span>
                            {sub && <span className="block text-[11px] text-slate-500 truncate">{sub}</span>}
                          </div>
                          {!doc ? (
                            <span className="text-[11px] font-bold text-slate-400 shrink-0">Not uploaded</span>
                          ) : approved ? (
                            <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-600 shrink-0"><CheckCircle2 className="w-3.5 h-3.5" />Verified</span>
                          ) : (
                            <span className="text-[11px] font-bold text-[#b80f3b] shrink-0">Under review</span>
                          )}
                        </div>
                      ))}
                    </section>
                    {changeNote}
                  </>
                )}

                {profilePage === 'bank' && (
                  <>
                    <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs">
                      <Building2 className="w-5 h-5 text-[#d11243] shrink-0" />
                      <span className="text-slate-700">Your rider pay is sent to this UPI ID.</span>
                    </div>
                    {detailRows([['UPI ID', u.upiId]])}
                    {changeNote}
                  </>
                )}

                {profilePage === 'settings' && (
                  <section className={`${card} divide-y divide-slate-100`}>
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <div>
                        <span className="block text-sm font-bold text-slate-900">Online for orders</span>
                        <span className="block text-[11px] text-slate-500">Receive new delivery offers</span>
                      </div>
                      {OnlineSwitch}
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <div>
                        <span className="block text-sm font-bold text-slate-900">New order sound</span>
                        <span className="block text-[11px] text-slate-500">Ring and vibrate when an order arrives</span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={soundEnabled}
                        aria-label="New order sound"
                        onClick={() => { setSoundEnabled(!soundEnabled); if (!soundEnabled) playOrderChime(); }}
                        className={`relative w-12 h-7 rounded-full transition cursor-pointer shrink-0 ${soundEnabled ? 'bg-[#d11243]' : 'bg-slate-300'}`}
                      >
                        <span className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${soundEnabled ? 'left-6' : 'left-1'}`} />
                      </button>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <div>
                        <span className="block text-sm font-bold text-slate-900">Notifications</span>
                        <span className="block text-[11px] text-slate-500">Order alerts when the app is closed</span>
                      </div>
                      <EnableNotificationsButton />
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <div>
                        <span className="block text-sm font-bold text-slate-900">Location</span>
                        <span className="block text-[11px] text-slate-500">Needed to receive orders near you</span>
                      </div>
                      <span className={`text-xs font-bold shrink-0 ${gpsError || gpsSignalLost ? 'text-rose-600' : lastGpsPing ? 'text-emerald-600' : 'text-slate-500'}`}>
                        {!isOnline ? 'Off while offline' : gpsError ? 'Blocked' : gpsSignalLost ? 'No signal' : lastGpsPing ? 'Working' : 'Finding…'}
                      </span>
                    </div>
                  </section>
                )}

                {profilePage === 'edit' && (
                  <>
                    <p className="text-xs text-slate-500 px-1">Change what you need and send it. Our team checks it, usually within a day. Your current details stay active until then.</p>
                    <section className={`${card} p-4 space-y-3 text-xs`}>
                      <label className="block">
                        <span className="block font-bold text-slate-700 mb-1">Mobile number</span>
                        <input type="tel" inputMode="numeric" value={changeForm.phone || ''} onChange={e => setChangeForm(f => ({ ...f, phone: e.target.value }))}
                          className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#d11243] focus:bg-white" />
                      </label>
                      <label className="block">
                        <span className="block font-bold text-slate-700 mb-1">UPI ID (for your pay)</span>
                        <input type="text" autoCapitalize="none" value={changeForm.upiId || ''} onChange={e => setChangeForm(f => ({ ...f, upiId: e.target.value }))} placeholder="name@okaxis"
                          className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#d11243] focus:bg-white" />
                      </label>
                      <label className="block">
                        <span className="block font-bold text-slate-700 mb-1">Vehicle type</span>
                        <select value={changeForm.vehicleType || ''} onChange={e => setChangeForm(f => ({ ...f, vehicleType: e.target.value }))}
                          className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#d11243] focus:bg-white">
                          <option value="Electric 2-Wheeler (EV)">Electric 2-Wheeler (EV)</option>
                          <option value="Motorcycle (Petrol)">Motorcycle (Petrol)</option>
                          <option value="Scooter">Scooter</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="block font-bold text-slate-700 mb-1">Vehicle number</span>
                        <input type="text" value={changeForm.vehicleNumber || ''} onChange={e => setChangeForm(f => ({ ...f, vehicleNumber: e.target.value.toUpperCase() }))} placeholder="KA-01-EV-4521"
                          className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#d11243] focus:bg-white" />
                      </label>
                      <label className="block">
                        <span className="block font-bold text-slate-700 mb-1">Driving licence number</span>
                        <input type="text" value={changeForm.licenseNumber || ''} onChange={e => setChangeForm(f => ({ ...f, licenseNumber: e.target.value.toUpperCase() }))}
                          className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#d11243] focus:bg-white" />
                      </label>
                      <div>
                        <span className="block font-bold text-slate-700 mb-1">New document photos (if they changed)</span>
                        <div className="grid grid-cols-2 gap-2">
                          {([['licenseDocImage', 'Driving licence'], ['rcDocImage', 'Vehicle RC']] as const).map(([field, label]) => (
                            <label key={field} className={`flex flex-col items-center justify-center gap-1 p-3 rounded-xl border border-dashed cursor-pointer text-center ${changeForm[field] ? 'border-emerald-400 bg-emerald-50 text-emerald-700' : 'border-slate-300 bg-slate-50 text-slate-600'}`}>
                              {changeForm[field] ? <CheckCircle2 className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
                              <span className="font-bold">{changeForm[field] ? `${label} added` : label}</span>
                              <input type="file" accept="image/*" className="hidden" onChange={e => pickDoc(field, e)} />
                            </label>
                          ))}
                        </div>
                      </div>
                    </section>
                    <p className="text-[11px] text-slate-500 px-1">To change your name, email or city, contact BrisketBox support.</p>
                    {changeError && (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>{changeError}</span>
                      </div>
                    )}
                    <button onClick={submitChange} disabled={changeBusy} className={`${brandBtn} w-full py-3 text-sm flex items-center justify-center gap-2 disabled:opacity-50`}>
                      {changeBusy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      <span>Send for approval</span>
                    </button>
                  </>
                )}

                {profilePage === 'help' && (
                  <>
                    <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200">
                      <span className="block text-lg font-black text-[#b80f3b]">Need help?</span>
                      <span className="block text-xs text-slate-700">We're here to help you with orders, pay and your account.</span>
                    </div>
                    <section className={`${card} divide-y divide-slate-100`}>
                      {SUPPORT_EMAIL ? (
                        <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Rider help: ' + (u.name || ''))}`} className="px-4 py-3 flex items-center gap-3">
                          <span className="w-9 h-9 rounded-xl bg-rose-50 text-[#d11243] flex items-center justify-center shrink-0"><Mail className="w-4 h-4" /></span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold text-slate-900">Email support</span>
                            <span className="block text-[11px] text-slate-500 truncate">{SUPPORT_EMAIL}</span>
                          </span>
                          <ChevronRight className="w-4 h-4 text-slate-400" />
                        </a>
                      ) : (
                        <p className="px-4 py-3 text-xs text-slate-500">Contact your BrisketBox operations manager for help.</p>
                      )}
                      <div className="px-4 py-3 flex items-center gap-3">
                        <span className="w-9 h-9 rounded-xl bg-rose-50 text-[#d11243] flex items-center justify-center shrink-0"><AlertCircle className="w-4 h-4" /></span>
                        <span className="min-w-0">
                          <span className="block text-sm font-bold text-slate-900">Problem with a delivery?</span>
                          <span className="block text-[11px] text-slate-500">Open the order in Current and tap "Can't deliver?"</span>
                        </span>
                      </div>
                    </section>
                  </>
                )}
              </>
            );
          }

          const menu: { key: 'personal' | 'documents' | 'vehicle' | 'bank' | 'settings' | 'help' | 'earnings'; label: string; hint: string; icon: React.ReactNode }[] = [
            { key: 'personal', label: 'Personal information', hint: 'Name, mobile number and city', icon: <UserRound className="w-4 h-4" /> },
            { key: 'documents', label: 'Documents', hint: 'Licence, RC and selfie', icon: <FileText className="w-4 h-4" /> },
            { key: 'vehicle', label: 'Vehicle information', hint: 'Vehicle type and number', icon: <Bike className="w-4 h-4" /> },
            { key: 'bank', label: 'Payment details', hint: 'Where your pay is sent', icon: <Building2 className="w-4 h-4" /> },
            { key: 'earnings', label: 'Earnings', hint: 'Daily earnings and history', icon: <Wallet className="w-4 h-4" /> },
            { key: 'settings', label: 'Settings', hint: 'Online, sound and notifications', icon: <Settings className="w-4 h-4" /> },
            { key: 'help', label: 'Help & support', hint: 'Get help with orders and pay', icon: <HelpCircle className="w-4 h-4" /> },
          ];

          return (
            <>
              <div className="flex items-center justify-between pt-1">
                <h1 className="text-xl font-black text-slate-900">Profile</h1>
                <span className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${isOnline ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                  <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                  {isOnline ? 'Online' : 'Offline'}
                </span>
              </div>

              <section className="rounded-2xl bg-[#d11243] text-white p-4 pb-0 shadow-sm">
                <button onClick={() => setProfilePage('personal')} className="w-full flex items-center gap-3 text-left cursor-pointer">
                  <span className="w-14 h-14 rounded-full bg-white text-[#d11243] text-xl font-black flex items-center justify-center shrink-0">{firstName.charAt(0).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-black truncate">{u.name}</span>
                    <span className="flex items-center gap-1 text-xs text-rose-50">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      {u.rating ? `${u.rating} (${u.ratingCount || 0} reviews)` : 'New rider'}
                      {u.city ? ` · ${u.city}` : ''}
                    </span>
                  </span>
                  <ChevronRight className="w-5 h-5 shrink-0" />
                </button>
                <div className="grid grid-cols-2 gap-px mt-4 -mx-4 bg-rose-100 rounded-b-2xl overflow-hidden translate-y-px">
                  <div className="bg-white text-center py-3">
                    <span className="block text-lg font-black text-slate-900">{deliveredOrders.length}</span>
                    <span className="block text-[11px] text-slate-500">Completed deliveries</span>
                  </div>
                  <div className="bg-white text-center py-3">
                    <span className="block text-lg font-black text-slate-900">₹{deliveredOrders.length * RIDER_PAY_PER_DELIVERY}</span>
                    <span className="block text-[11px] text-slate-500">Total earned</span>
                  </div>
                </div>
              </section>

              {changeStatus}

              <h2 className="text-xs font-bold text-slate-500 px-1 pt-1">Account</h2>
              <section className={`${card} divide-y divide-slate-100`}>
                {menu.map(item => (
                  <button
                    key={item.key}
                    onClick={() => (item.key === 'earnings' ? setCurrentScreen('earnings') : setProfilePage(item.key))}
                    className="w-full px-4 py-3 flex items-center gap-3 text-left cursor-pointer hover:bg-slate-50"
                  >
                    <span className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">{item.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-slate-900">{item.label}</span>
                      <span className="block text-[11px] text-slate-500 truncate">{item.hint}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </section>

              <div className="flex gap-2">
                {onBackToStore && (
                  <button onClick={onBackToStore} className={`${outlineBtn} flex-1 py-2.5 text-xs flex items-center justify-center gap-1.5`}>
                    <Store className="w-4 h-4" />
                    <span>Back to store</span>
                  </button>
                )}
                <button onClick={logout} className="flex-1 py-2.5 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 font-bold rounded-xl text-xs transition cursor-pointer flex items-center justify-center gap-1.5">
                  <LogOut className="w-4 h-4" />
                  <span>Sign out</span>
                </button>
              </div>
            </>
          );
        })()}
        </div>
      </main>

      {/* Bottom tab bar */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-md mx-auto grid grid-cols-5 items-end px-2">
          {NAV_ITEMS.map(item => {
            const active = currentScreen === item.key;
            if (item.key === 'current') {
              return (
                <button key={item.key} onClick={() => setCurrentScreen('current')} className="flex flex-col items-center gap-0.5 pb-2 -mt-5 cursor-pointer" aria-label="Current order">
                  <span className={`relative w-14 h-14 rounded-full flex items-center justify-center text-white shadow-lg ring-4 ring-white ${active ? 'bg-[#b80f3b]' : 'bg-[#d11243]'}`}>
                    {item.icon}
                    {activeOrders.length > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-5 h-5 px-1 rounded-full bg-slate-900 text-white text-[11px] font-black flex items-center justify-center">{activeOrders.length}</span>
                    )}
                  </span>
                  <span className={`text-[11px] font-bold ${active ? 'text-[#b80f3b]' : 'text-slate-500'}`}>{item.label}</span>
                </button>
              );
            }
            return (
              <button
                key={item.key}
                onClick={() => { setCurrentScreen(item.key); if (item.key === 'profile') setProfilePage(null); }}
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
      {/* DOORSTEP HANDOVER MODAL (Customer PIN & Cold Box Inspection)              */}
      {/* ========================================================================= */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4">
          <div onClick={() => setSelectedOrder(null)} className="fixed inset-0 bg-black/80 backdrop-blur-sm" />

          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-2xl p-5 text-slate-900 z-10 space-y-4 text-xs shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#d11243]" />
                <h3 className="font-extrabold text-slate-900 text-sm">
                  Verify Handover • #{selectedOrder.orderNumber || selectedOrder.id}
                </h3>
              </div>
              <button onClick={() => setSelectedOrder(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {handoverSuccess ? (
              <div className="pt-4 text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-emerald-50 ring-8 ring-emerald-50/60 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <div>
                  <h4 className="text-lg font-black text-slate-900">Delivery completed</h4>
                  <p className="text-xs text-slate-500">Great job! The order was delivered successfully.</p>
                </div>
                <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 text-left text-xs">
                  <div className="flex justify-between p-3">
                    <span className="font-bold text-slate-900">Order #{selectedOrder.orderNumber || selectedOrder.id}</span>
                    <span className="font-black text-[#b80f3b]">+₹{RIDER_PAY_PER_DELIVERY}</span>
                  </div>
                  {(selectedOrder.paymentMethod?.toLowerCase().includes('cash') || selectedOrder.paymentMethod?.toLowerCase().includes('cod')) && (
                    <div className="flex justify-between p-3 text-slate-600">
                      <span>Cash collected (deposit at hub)</span>
                      <span className="font-bold text-slate-900">₹{Number(cashCollectedInput) || selectedOrder.total}</span>
                    </div>
                  )}
                  <div className="flex justify-between p-3 text-slate-600">
                    <span>Cold box</span>
                    <span className="font-bold text-slate-900">{isReturningBox ? `Returned (${scannedBoxId})` : 'Left with customer'}</span>
                  </div>
                  <div className="flex justify-between p-3">
                    <span className="font-bold text-slate-900">Your earnings</span>
                    <span className="font-black text-slate-900">₹{RIDER_PAY_PER_DELIVERY}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { setSelectedOrder(null); setHandoverSuccess(false); setCashCollectedInput(''); setCurrentScreen('home'); }}
                  className="w-full py-3 bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold rounded-xl transition cursor-pointer"
                >
                  Back to Home
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* PIN Security Lockout Banner */}
                {pinLockoutSeconds > 0 && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>Security Lockout Active</span>
                    </div>
                    <p className="text-[11px] text-rose-700">
                      3 invalid PIN attempts. Please wait <strong className="font-mono text-rose-900 text-xs">{pinLockoutSeconds}s</strong> before retrying.
                    </p>
                  </div>
                )}

                {/* Cash on Delivery (COD) Collection Box */}
                {(selectedOrder.paymentMethod?.toLowerCase().includes('cash') || selectedOrder.paymentMethod?.toLowerCase().includes('cod')) && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#5c071d] flex items-center gap-1.5">
                        <Banknote className="w-4 h-4 text-rose-400" />
                        <span>Cash to Collect (COD):</span>
                      </span>
                      <span className="font-mono font-black text-[#7a0a27] text-base">₹{selectedOrder.total}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-rose-200/80">
                      <div>
                        <label className="text-[11px] text-slate-600 block mb-1">Cash Received (₹)</label>
                        <input
                          type="number"
                          placeholder={String(selectedOrder.total)}
                          value={cashCollectedInput}
                          onChange={(e) => setCashCollectedInput(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-rose-50 border border-rose-300 rounded-lg text-rose-950 font-mono text-xs focus:outline-none focus:border-[#d11243]"
                        />
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] text-slate-600 block mb-1">Change to Return</span>
                        <span className="font-mono font-bold text-emerald-600 text-sm block pt-1">
                          ₹{Math.max(0, (Number(cashCollectedInput) || selectedOrder.total) - selectedOrder.total)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* 4-Digit PIN Input Box */}
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-center space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <label className="font-bold text-slate-700">
                      Customer Handover PIN:
                    </label>
                    <span className="text-[11px] text-gray-500 font-mono">
                      {pinRemainingAttempts < 3 ? `${pinRemainingAttempts} tries remaining` : 'Max 3 attempts'}
                    </span>
                  </div>

                  <div className="flex justify-center gap-2 pt-1">
                    {deliveryPin.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={pinInputRefs[idx]}
                        type="text"
                        maxLength={1}
                        disabled={pinLockoutSeconds > 0}
                        value={digit}
                        onChange={(e) => handlePinChange(idx, e.target.value)}
                        onKeyDown={(e) => handlePinKeyDown(idx, e)}
                        className="w-11 h-12 text-center text-xl font-mono font-black rounded-xl bg-white border-2 border-rose-200 text-slate-900 focus:outline-none focus:border-[#d11243] focus:ring-1 focus:ring-[#d11243] disabled:opacity-40"
                      />
                    ))}
                  </div>

                  {pinError && (
                    <p className="text-[11px] text-rose-600 font-semibold">{pinError}</p>
                  )}

                  
                </div>

                {/* ThermalVault Box Collection */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 flex items-center gap-1.5">
                      <RotateCcw className="w-3.5 h-3.5 text-[#d11243]" />
                      <span>Cold Box Returned?</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsReturningBox(!isReturningBox)}
                      className={`px-3 py-1 rounded-full text-[11px] font-black cursor-pointer border ${
                        isReturningBox
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                          : 'bg-white text-slate-500 border-slate-300'
                      }`}
                    >
                      {isReturningBox ? 'YES (Box Retrieved)' : 'NO (Retained by Customer)'}
                    </button>
                  </div>

                  {isReturningBox && (
                    <div className="text-[11px] text-slate-600 space-y-2 pt-1 border-t border-slate-200">
                      <div className="flex items-center justify-between">
                        <span>Cold Box Tag:</span>
                        <div className="flex items-center gap-2">
                          <strong className="text-slate-900 font-mono">{scannedBoxId}</strong>
                          <button
                            type="button"
                            onClick={startCameraScanner}
                            className="px-2 py-0.5 rounded-lg bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                          >
                            <Camera className="w-3 h-3" />
                            <span>Scan</span>
                          </button>
                        </div>
                      </div>

                      {/* Temperature Compliance Audit Button */}
                      <button
                        type="button"
                        onClick={handleRunCoolerInspection}
                        disabled={isCheckingCooler}
                        className="w-full py-2 px-3 rounded-xl bg-white hover:bg-rose-50 border border-rose-300 text-xs font-bold text-[#8f0a2c] flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <Thermometer className="w-3.5 h-3.5 text-[#d11243]" />
                        <span>{isCheckingCooler ? 'Analyzing Cold Chain Data...' : 'Audit Cold-Chain Box'}</span>
                      </button>

                      {coolerCheckResult && (
                        <div className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                          coolerCheckResult.refundApproved
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                        }`}>
                          <div className="flex justify-between items-center font-bold">
                            <span>Cooler Status: {coolerCheckResult.stage}</span>
                            <span className="font-mono">{coolerCheckResult.finalTemp}°C</span>
                          </div>
                          <p className="text-[11px] leading-relaxed">{coolerCheckResult.message}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isVerifying || pinLockoutSeconds > 0}
                  onClick={handleSubmitHandover}
                  className="w-full py-3 bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold rounded-xl transition cursor-pointer disabled:opacity-50 shadow-md flex items-center justify-center gap-2"
                >
                  {isVerifying ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>Verify PIN & Complete Delivery</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* REAL CAMERA SCANNER MODAL (WebRTC Viewfinder)                            */}
      {/* ========================================================================= */}
      {cameraModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4">
          <div onClick={stopCameraScanner} className="fixed inset-0 bg-black/85 backdrop-blur-md" />

          <div className="relative w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-5 text-gray-100 z-10 space-y-3.5 text-xs shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-rose-400" />
                <h3 className="font-black text-white text-sm">Scan Cold Box Barcode</h3>
              </div>
              <button onClick={stopCameraScanner} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            {/* Video Viewfinder with animated laser scanline */}
            <div className="relative w-full h-56 bg-black rounded-2xl overflow-hidden border border-slate-700 flex items-center justify-center">
              <video
                ref={cameraVideoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />

              {/* Target Scanframe Overlay */}
              <div className="absolute inset-6 border-2 border-dashed border-rose-400/80 rounded-2xl pointer-events-none flex items-center justify-center">
                {/* Red Laser Scanline */}
                <div className="w-full h-0.5 bg-rose-500 shadow-[0_0_8px_#f43f5e] animate-pulse" />
              </div>

              {!isCameraActive && (
                <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-4 text-center space-y-2">
                  <Camera className="w-8 h-8 text-rose-400" />
                  <span className="text-xs font-bold text-slate-800">
                    {cameraError || 'Activating live video stream...'}
                  </span>
                  <button
                    onClick={startCameraScanner}
                    className="px-3 py-1.5 rounded-xl bg-[#b80f3b] text-white font-bold text-[11px]"
                  >
                    Retry Camera
                  </button>
                </div>
              )}
            </div>

            {/* Instant Quick-Select Barcodes (DEV / DEMO MODE ONLY) */}
            {(import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true') && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-[#7a0a27] uppercase font-bold block">1-Tap Tag Emulation (Hub Cold Boxes):</span>
                  <span className="text-[11px] font-bold uppercase tracking-wider bg-rose-200 text-[#5c071d] px-1.5 py-0.2 rounded">SIMULATION / DEMO</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[`${REGION_CONFIG.boxPrefix}-417`, `${REGION_CONFIG.boxPrefix}-182`, `${REGION_CONFIG.boxPrefix}-633`, `${REGION_CONFIG.boxPrefix}-983`].map(tag => (
                    <button
                      key={tag}
                      onClick={() => handleSelectScannedBarcode(tag)}
                      className="p-2 rounded-xl bg-slate-950 border border-slate-700 hover:border-[#d11243] text-left font-mono font-bold text-rose-300 hover:text-white transition cursor-pointer flex items-center justify-between"
                    >
                      <span>{tag}</span>
                      <Check className="w-3 h-3 text-rose-400" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              onClick={stopCameraScanner}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-700 font-bold transition cursor-pointer"
            >
              Close Scanner
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CASH DEPOSIT AT HUB MODAL                                                */}
      {/* ========================================================================= */}
      {isCashDepositModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4">
          <div onClick={() => setIsCashDepositModalOpen(false)} className="fixed inset-0 bg-black/80 backdrop-blur-sm" />

          <div className="relative w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-5 text-slate-900 z-10 space-y-4 text-xs shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Banknote className="w-4 h-4 text-rose-400" />
                <h3 className="font-black text-slate-900 text-sm">Deposit cash at hub</h3>
              </div>
              <button onClick={() => setIsCashDepositModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            <div className="p-4 rounded-xl bg-rose-50/80 border border-rose-200 text-center space-y-1">
              <span className="text-[11px] text-[#7a0a27] uppercase font-bold block">Current Floating Cash in Hand</span>
              <span className="text-3xl font-black font-mono text-[#7a0a27]">₹{cashInHand}</span>
              <span className="text-[11px] text-slate-500 block">Maximum Allowed Holding: ₹2,000</span>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-700 block">Amount to Deposit at {REGION_CONFIG.hubName}</label>
              <input
                type="number"
                placeholder={String(cashInHand)}
                value={depositAmountInput}
                onChange={(e) => setDepositAmountInput(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-mono text-xs focus:outline-none focus:border-[#d11243] focus:bg-white"
              />
            </div>

            <button
              onClick={handleDepositCash}
              disabled={cashInHand <= 0}
              className="w-full py-3 bg-[#d11243] hover:bg-[#b80f3b] text-white font-black rounded-xl transition cursor-pointer disabled:opacity-40 shadow-md flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Confirm Cash Deposit at Depot</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* NEW ORDER OFFER FULL-SCREEN MODAL (SWIGGY / ZOMATO STYLE)                 */}
      {/* ========================================================================= */}
      {activeOffer && (
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-black/90 backdrop-blur-md tab-enter">
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 text-slate-900 z-10 space-y-5 text-xs shadow-2xl">
            {/* Header with audio pulse */}
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-[#d11243] animate-ping" />
                <h3 className="font-black text-lg text-slate-900">New Delivery Offer!</h3>
              </div>

            </div>

            {/* Countdown Bar */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-slate-500">Auto-reject in</span>
                <span className="font-mono text-[#b80f3b] font-black">{offerCountdown}s</span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div 
                  style={{ width: `${(offerCountdown / 30) * 100}%` }}
                  className="h-full bg-[#d11243] transition-all duration-1000 ease-linear rounded-full"
                />
              </div>
            </div>

            {/* Payout Hero */}
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-center space-y-1">
              <span className="text-[11px] text-[#7a0a27] uppercase font-black tracking-wider block">Your Payout for This Delivery</span>
              <div className="text-3xl font-black font-mono text-[#b80f3b]">
                ₹{RIDER_PAY_PER_DELIVERY}
              </div>
              <span className="text-[11px] font-bold text-slate-600 block">
                {/cod|cash/i.test(String(activeOffer.paymentMethod || '')) ? 'Cash on Delivery Collection' : 'Prepaid Online Order'}
              </span>
            </div>

            {/* Route Trip Specs */}
            <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <div className="flex items-start gap-2.5">
                <Store className="w-4 h-4 text-[#b80f3b] shrink-0 mt-0.5" />
                <div>
                  <span className="text-[11px] text-slate-500 font-bold uppercase block">Pickup from</span>
                  <span className="font-extrabold text-slate-900 block">{activeOffer.partnerName || 'Partner shop'}</span>
                </div>
              </div>

              <div className="border-t border-slate-200/80 pt-2 flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#d11243] shrink-0 mt-0.5" />
                <div>
                  <span className="text-[11px] text-slate-500 font-bold uppercase block">Deliver to</span>
                  <span className="font-extrabold text-slate-900 block">{activeOffer.customerName}</span>
                  <span className="text-[11px] text-slate-600">{activeOffer.deliveryAddress}</span>
                </div>
              </div>
            </div>

            {/* Accept / Reject Buttons */}
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => handleRejectOffer(activeOffer.id, 'Declined by rider')}
                className="py-3.5 rounded-xl border border-[#d11243] text-[#b80f3b] hover:bg-rose-50 font-black text-xs transition cursor-pointer text-center"
              >
                Decline
              </button>

              <button
                onClick={() => handleAcceptOffer(activeOffer.id)}
                className="py-3.5 rounded-xl bg-[#d11243] hover:bg-[#b80f3b] text-white font-black text-xs transition cursor-pointer shadow-lg shadow-[#d11243]/30 text-center animate-pulse"
              >
                Accept Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CUSTOMER UNREACHABLE PROTOCOL MODAL                                       */}
      {/* ========================================================================= */}
      {unreachableModalOpen && selectedOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm tab-enter">
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 text-slate-900 z-10 space-y-4 text-xs shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-[#b80f3b]" />
                <h3 className="font-black text-base text-slate-900">Customer Unreachable Protocol</h3>
              </div>
              <button onClick={() => setUnreachableModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 10-Min Timer Banner */}
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-center space-y-1">
              <span className="text-[11px] text-[#7a0a27] uppercase font-black tracking-wider block">Doorstep Waiting Timer</span>
              <div className="text-3xl font-black font-mono text-[#5c071d]">
                {Math.floor(unreachableTimer / 60)}:{(unreachableTimer % 60).toString().padStart(2, '0')}
              </div>
              <span className="text-[11px] text-[#8f0a2c] block">
                {unreachableTimer > 0 ? 'Protocol requires waiting at doorstep before return authorization' : 'Wait time satisfied. You may initiate return.'}
              </span>
            </div>

            {/* Step 1: Call attempt (required) */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">1. Customer Call Attempt (Mandatory)</span>
                {callAttemptMade ? (
                  <span className="text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded flex items-center gap-1">
                    <Check className="w-3 h-3" /> Logged
                  </span>
                ) : (
                  <span className="text-[11px] font-bold bg-rose-100 text-[#7a0a27] px-2 py-0.5 rounded">Pending</span>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                Call the customer through the privacy bridge. The attempt will be logged on the order audit trail.
              </p>
              <button
                onClick={() => handleInitiateCall(selectedOrder.id)}
                className="w-full py-2 bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call Customer Now (Secure Bridge)</span>
              </button>
            </div>

            {/* Step 2: Doorstep Proof Photo */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
              <span className="font-bold text-slate-800 block">2. Doorstep Proof Photo</span>
              <p className="text-[11px] text-slate-500">
                Take a photo of the closed door / location to verify arrival.
              </p>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                ref={unreachableFileInputRef}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const reader = new FileReader();
                    reader.onload = () => setUnreachablePhoto(reader.result as string);
                    reader.readAsDataURL(file);
                  }
                }}
              />
              <button
                onClick={() => unreachableFileInputRef.current?.click()}
                className="w-full py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-slate-500" />
                <span>{unreachablePhoto ? '✓ Doorstep Photo Captured' : 'Capture Doorstep Photo'}</span>
              </button>
            </div>

            {/* Step 3: Unreachable Reason */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 block">Reason for Non-Delivery</label>
              <select
                value={unreachableReason}
                onChange={(e) => setUnreachableReason(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium"
              >
                <option value="Door locked / Customer unanswered">Door locked / Customer unanswered</option>
                <option value="Phone switched off / Out of coverage">Phone switched off / Out of coverage</option>
                <option value="Incorrect address / Inaccessible premises">Incorrect address / Inaccessible premises</option>
                <option value="Customer refused delivery">Customer refused delivery</option>
              </select>
            </div>

            {/* Confirm Return Button */}
            <button
              onClick={handleReturnToHub}
              disabled={!callAttemptMade}
              className="w-full py-3 bg-[#d11243] hover:bg-[#b80f3b] text-white font-black rounded-xl transition cursor-pointer disabled:opacity-50 shadow-md flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Confirm Return to Hub</span>
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
