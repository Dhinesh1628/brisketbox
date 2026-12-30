import React, { useState, useEffect, useRef } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { 
  X, 
  MapPin, 
  Clock, 
  CreditCard, 
  AlertCircle, 
  Zap, 
  Calendar, 
  Home, 
  Briefcase, 
  Building,
  CheckCircle2,
  Lock,
  ArrowRight,
  RefreshCw,
  Info,
  Banknote,
  Wallet,
  BellOff,
  PhoneOff,
  Shield,
  Bike
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { api, type DeliverySlotsResponse, type DeliverySlotItem } from '../api';
import type { Order, DeliveryAddress } from '../types';
import { useActiveGroup, getActiveGroup, clearActiveGroup, groupShippingFee } from '../utils/activeGroup';
import { isServicePincode, NOT_SERVICEABLE_MESSAGE, cityForPincode, STATE_OF_CITY } from '../utils/serviceArea';

/** Tab a slot belongs to: "Today", "Tomorrow" or a pre-order day such as "Sat, 6 Dec". */
const dayKey = (s: DeliverySlotItem) => s.dayLabel || (s.isToday ? 'Today' : 'Tomorrow');

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOrderSuccess: (order: Order) => void;
  selectedCity: string;
  currentAddress?: DeliveryAddress | null;
  onOpenLocationModal?: () => void;
  /** Lets a guest swap to signing in (for Cash on Delivery, Wallet and saved orders). */
  onSignIn?: () => void;
}

declare global {
  interface Window {
    Razorpay?: any;
  }
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  onOrderSuccess,
  selectedCity,
  currentAddress,
  onOpenLocationModal,
  onSignIn
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(isOpen, modalRef, onClose);
  const { items, subtotal, shippingFee, couponCode, couponDiscount, total, clearCart, memberDiscount, memberFreeDelivery } = useCart();
  const { user, refreshUser } = useAuth();

  // Contact Info State
  const [fullName, setFullName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');

  // Address State - pre-filled from customer's current selected address or user profile
  const [addressType, setAddressType] = useState<'home' | 'work' | 'other'>(
    (currentAddress?.tag?.toLowerCase() as any) || 'home'
  );
  const [flatNo, setFlatNo] = useState(currentAddress?.flatNo || '');
  const [building, setBuilding] = useState(currentAddress?.building || '');
  const [street, setStreet] = useState(
    currentAddress ? [currentAddress.street, currentAddress.area].filter(Boolean).join(', ') : ''
  );
  const [typedCity, setCity] = useState(currentAddress?.city || selectedCity || '');
  const [typedState, setState] = useState(currentAddress?.state || 'Karnataka');
  const [pincode, setPincode] = useState(currentAddress?.pincode || '');
  // A delivery-area pincode fixes the city and state, so the written address can't contradict it.
  const pinCity = cityForPincode(pincode);
  const city = pinCity || typedCity;
  const state = pinCity ? STATE_OF_CITY[pinCity] || typedState : typedState;

  // Sync with currentAddress when it changes
  useEffect(() => {
    if (currentAddress) {
      if (currentAddress.flatNo) setFlatNo(currentAddress.flatNo);
      if (currentAddress.building) setBuilding(currentAddress.building);
      if (currentAddress.street || currentAddress.area) {
        setStreet([currentAddress.street, currentAddress.area].filter(Boolean).join(', '));
      }
      if (currentAddress.city) setCity(currentAddress.city);
      if (currentAddress.state) setState(currentAddress.state);
      if (currentAddress.pincode) setPincode(currentAddress.pincode);
      if (currentAddress.tag) setAddressType(currentAddress.tag.toLowerCase() as any);
    }
  }, [currentAddress]);

  // Delivery Slot State (Dynamic from GET /api/delivery/slots)
  const [slotsData, setSlotsData] = useState<DeliverySlotsResponse | null>(null);
  const [slotsLoading, setSlotsLoading] = useState<boolean>(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [slotMode, setSlotMode] = useState<'express' | 'scheduled'>('scheduled');
  // Express (fixed fee, delivered within N minutes) is offered only when the server says it can be met.
  const [expressInfo, setExpressInfo] = useState<{ available: boolean; fee: number; minutes: number; reason: string | null } | null>(null);
  // Building group order: the group fixes the slot (so no express) and the delivery fee is lower.
  const activeGroup = useActiveGroup();
  const expressAvailable = Boolean(expressInfo?.available) && !activeGroup;
  const [scheduledDay, setScheduledDay] = useState<string>('Today');
  const [selectedSlotTime, setSelectedSlotTime] = useState('');
  const [selectedSlotId, setSelectedSlotId] = useState('');

  // Express is checked for the shops and riders of the delivery city (once the pincode is known).
  const expressPin = isServicePincode(pincode) ? pincode.replace(/\D/g, '') : '';
  useEffect(() => {
    if (!isOpen) return;
    api.getExpressAvailability(expressPin || undefined)
      .then(info => {
        setExpressInfo(info);
        // Express costs extra, so it is only ever the customer's own choice.
        if (!info.available || getActiveGroup()) setSlotMode('scheduled');
      })
      .catch(() => { setExpressInfo(null); setSlotMode('scheduled'); });
  }, [isOpen, expressPin]);

  useEffect(() => {
    if (activeGroup) setSlotMode('scheduled');
  }, [activeGroup]);

  const fetchSlots = () => {
    setSlotsLoading(true);
    setSlotsError(null);
    api.getDeliverySlots()
      .then((data) => {
        setSlotsData(data);
        const first = data.nextAvailableSlot || data.slots[0];
        setScheduledDay(first ? dayKey(first) : 'Today');
        if (data.nextAvailableSlot) {
          setSelectedSlotId(data.nextAvailableSlot.id);
          setSelectedSlotTime(data.nextAvailableSlot.label);
        }
      })
      .catch((err) => {
        setSlotsError(err?.message || 'Unable to load delivery slots. Please try again.');
      })
      .finally(() => setSlotsLoading(false));
  };

  useEffect(() => {
    if (isOpen) {
      fetchSlots();
    }
  }, [isOpen]);

  // Swiggy 1-Tap Delivery Notes State
  const deliveryPills = [
    { id: 'nobell', icon: BellOff, label: "Don't ring the bell" },
    { id: 'door', icon: Home, label: 'Leave at door' },
    { id: 'nocall', icon: PhoneOff, label: 'Avoid calling' },
    { id: 'guard', icon: Shield, label: 'Leave with security guard' }
  ];
  const [selectedInstructionPills, setSelectedInstructionPills] = useState<string[]>([]);
  const [customNotes, setCustomNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'razorpay' | 'cod'>('razorpay');
  // A guest (no account) pays online only: Cash on Delivery and Wallet need an account.
  const isGuest = !user;

  // Delivery Partner Tip State (Capped at ₹200)
  const [tipAmount, setTipAmount] = useState<number>(0);
  const [customTipInput, setCustomTipInput] = useState<string>('');
  const [customTipConfirmed, setCustomTipConfirmed] = useState<boolean>(false);

  // BrisketBox In-App Vault Wallet State & Calculations
  const [useWallet, setUseWallet] = useState<boolean>(true);
  const userWalletBalance = user?.walletBalance || 0;
  const isWalletEligible = userWalletBalance > 0;
  const expressFee = slotMode === 'express' && expressAvailable ? (expressInfo?.fee || 0) : 0;
  // Same rule as the server: group orders pay the group fee (still free above ₹499).
  const deliveryFee = memberFreeDelivery ? 0 : activeGroup ? groupShippingFee(activeGroup, subtotal) : shippingFee;
  const orderTotal = total - shippingFee + deliveryFee;
  const grossPayableWithTip = orderTotal + tipAmount + expressFee;
  const walletDeduction = (useWallet && isWalletEligible) ? Math.min(userWalletBalance, grossPayableWithTip) : 0;
  const finalPayable = Math.max(0, grossPayableWithTip - walletDeduction);
  const isFullyWalletPaid = walletDeduction > 0 && finalPayable === 0;

  // Processing & Verification States
  const [checkoutStep, setCheckoutStep] = useState<1 | 2 | 3>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [groupProblem, setGroupProblem] = useState(false);
  const [paymentFailedModal, setPaymentFailedModal] = useState<{ reason: string; orderId?: string } | null>(null);

  // Sync with user data if user logs in or profile changes (without overwriting an already chosen address)
  useEffect(() => {
    if (user) {
      if (!fullName) setFullName(user.name || '');
      if (!email) setEmail(user.email || '');
      if (user.phone && !phone) setPhone(user.phone);
      if (user.address && !street) setStreet(user.address);
      if (user.city && !typedCity) setCity(user.city);
    }
  }, [user]);

  // Load Razorpay Checkout Script dynamically
  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if (window.Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  if (!isOpen) return null;

  // One tab per day that still has slots: Today, Tomorrow, then pre-order days ("Sat, 6 Dec").
  const availableDays: string[] = [...new Set((slotsData?.slots || []).map(dayKey))];
  const eventForDay = (day: string) => (slotsData?.slots || []).find(s => dayKey(s) === day && s.event)?.event || null;

  const filteredSlots = (slotsData?.slots || []).filter(s => dayKey(s) === scheduledDay);
  const chosenScheduledSlot = (slotsData?.slots || []).find(s => s.id === selectedSlotId) || null;

  const deliveryInstructionOptions = [
    'Leave with security guard',
    'Do not ring bell (Baby sleeping)',
    'Call upon arrival at gate',
    'Contactless box drop-off at doorstep'
  ];

  const validateForm = (): boolean => {
    if (!fullName.trim()) {
      setError('Please enter your full name');
      return false;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please provide a valid email address for invoice and tracking');
      return false;
    }
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    if (cleanPhone.length < 10) {
      setError('Please enter a valid 10-digit mobile number');
      return false;
    }
    if (!flatNo.trim() || !street.trim()) {
      setError('Please complete the delivery address with flat/house number and street or area');
      return false;
    }
    const cleanPin = pincode.replace(/[^0-9]/g, '');
    if (cleanPin.length !== 6) {
      setError('Please enter a valid 6-digit postal pincode');
      return false;
    }
    if (!isServicePincode(cleanPin)) {
      setError(`${NOT_SERVICEABLE_MESSAGE} Please check the pincode, or use an address in one of these cities.`);
      return false;
    }
    return true;
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) {
      setCheckoutStep(1);
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setPaymentFailedModal(null);

    if (tipAmount > 100 && !customTipConfirmed) {
      setError(`Please confirm your tip of ₹${tipAmount} before proceeding.`);
      setIsSubmitting(false);
      return;
    }

    const fullAddress = `${flatNo}, ${building}, ${street}, ${city}, ${state} - ${pincode} (${addressType.toUpperCase()})`;
    const isExpressOrder = slotMode === 'express' && expressAvailable;
    const chosenSlot = isExpressOrder
      ? null
      : (slotsData?.slots?.find(s => s.id === selectedSlotId) || slotsData?.nextAvailableSlot);

    // A group order always uses the group's slot (the server enforces this too).
    const deliverySlotId = activeGroup
      ? activeGroup.slotId
      : (isExpressOrder ? undefined : (chosenSlot?.id || selectedSlotId || slotsData?.nextAvailableSlot?.id));
    const computedSlot = activeGroup
      ? activeGroup.slotLabel
      : isExpressOrder
        ? `Express · within ${expressInfo?.minutes} min`
        : (chosenSlot?.label || selectedSlotTime || slotsData?.nextAvailableSlot?.label || 'Scheduled Delivery');

    const instructionsSummary = selectedInstructionPills.join(' • ');
    const finalNotes = customNotes.trim() 
      ? (instructionsSummary ? `${instructionsSummary}. Notes: ${customNotes.trim()}` : customNotes.trim())
      : (instructionsSummary || 'Leave at door');

    const addressDetails = {
      fullName: fullName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      flatNo: flatNo.trim(),
      building: building.trim(),
      street: street.trim(),
      city: city.trim(),
      state: state.trim(),
      pincode: pincode.trim(),
      instructions: finalNotes
    };

    const orderPayload = {
      items: items.map(item => ({
        productId: item.product.id,
        quantity: item.quantity,
        selectedCutStyle: item.selectedCutStyle,
        selectedWeight: item.selectedWeight || '500g',
        unitPrice: item.unitPrice || item.product.price
      })),
      deliveryAddress: fullAddress,
      addressDetails,
      deliverySlotId,
      deliverySlot: computedSlot,
      deliveryType: (isExpressOrder ? 'express' : 'scheduled') as 'express' | 'scheduled',
      deliveryNotes: finalNotes,
      city,
      couponCode: couponCode || null,
      couponDiscount: couponDiscount || 0,
      paymentMethod: (isGuest ? 'razorpay' : paymentMethod) as 'razorpay' | 'cod',
      tipAmount,
      useWallet: useWallet && isWalletEligible,
      ...(activeGroup ? { groupCode: activeGroup.code } : {})
    };

    try {
      // 1. Create Order on backend (server calculates prices using MongoDB product records)
      const res = await api.createPaymentOrder(orderPayload);

      // A1) Handle 100% Wallet Paid (₹0 out-of-pocket, 1-second instant confirmation bypassing gateway!)
      if (res.isWalletPaid) {
        clearCart();
        await refreshUser();
        onOrderSuccess(res.order);
        onClose();
        return;
      }

      // A2) Handle Cash on Delivery (with or without partial wallet deduction)
      if ((!isGuest && paymentMethod === 'cod') || res.isCod) {
        clearCart();
        await refreshUser();
        onOrderSuccess(res.order);
        onClose();
        return;
      }

      // B) Handle Razorpay Online Payment
      const isScriptLoaded = await loadRazorpayScript();
      if (!isScriptLoaded && !res.isDemoKey) {
        throw new Error('Failed to load secure Razorpay checkout gateway. Please check your connection.');
      }

      // If Razorpay window exists and real keys, open Standard Checkout Modal
      if (window.Razorpay && !res.isDemoKey) {
        const options = {
          key: res.keyId,
          amount: res.amount,
          currency: res.currency,
          name: 'BrisketBox',
          description: `Order #${res.orderNumber} - Fresh Cuts`,
          image: '/images/logo.webp',
          order_id: res.razorpayOrderId,
          prefill: {
            name: fullName,
            email,
            contact: phone
          },
          theme: {
            color: '#d11243'
          },
          modal: {
            ondismiss: () => {
              setIsSubmitting(false);
              setPaymentFailedModal({
                reason: 'Payment was cancelled or closed before completion. You can retry with Razorpay or switch to Cash on Delivery.',
                orderId: res.orderId
              });
            }
          },
          handler: async (response: any) => {
            // NEVER trust frontend callbacks alone! Verify actual signature and capture status with backend!
            setVerifyingPayment(true);
            try {
              const verifyRes = await api.verifyPayment({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                orderId: res.orderId
              });

              if (verifyRes.success) {
                clearCart();
                await refreshUser();
                onOrderSuccess(verifyRes.order);
                onClose();
              } else {
                throw new Error(verifyRes.message || 'Signature verification failed.');
              }
            } catch (vErr: any) {
              setPaymentFailedModal({
                reason: vErr.message || 'Payment signature could not be verified by BrisketBox security server.',
                orderId: res.orderId
              });
            } finally {
              setVerifyingPayment(false);
              setIsSubmitting(false);
            }
          }
        };

        const rzp = new window.Razorpay(options);
        rzp.on('payment.failed', (resp: any) => {
          setIsSubmitting(false);
          setPaymentFailedModal({
            reason: resp.error?.description || 'Your bank declined the transaction. Please try another card, UPI ID, or netbanking account.',
            orderId: res.orderId
          });
        });
        rzp.open();
      } else {
        // Test Simulation Mode (when running test mode without live banking credentials)
        setVerifyingPayment(true);
        const testPaymentId = `pay_test_${Math.floor(10000000 + Math.random() * 90000000)}`;
        
        // Simulating realistic payment gateway verification delay (800ms)
        setTimeout(async () => {
          try {
            const verifyRes = await api.verifyPayment({
              razorpay_order_id: res.razorpayOrderId,
              razorpay_payment_id: testPaymentId,
              razorpay_signature: 'VALID_RAZORPAY_TEST_SIGNATURE',
              orderId: res.orderId,
              isTestSimulation: true
            });

            clearCart();
            await refreshUser();
            onOrderSuccess(verifyRes.order);
            onClose();
          } catch (tErr: any) {
            setPaymentFailedModal({
              reason: tErr.message || 'Payment verification simulation encountered an issue.',
              orderId: res.orderId
            });
          } finally {
            setVerifyingPayment(false);
            setIsSubmitting(false);
          }
        }, 800);
      }

    } catch (err: any) {
      console.error('Checkout error:', err);
      setError(err.message || 'Error processing checkout. Please try again.');
      setGroupProblem(Boolean(err.groupError));
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-3 sm:p-5">
      {/* Backdrop */}
      <div onClick={onClose} className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity" />

      {/* Modal Container */}
      <div 
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkout-title"
        tabIndex={-1}
        className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-2xl p-5 sm:p-7 text-gray-900 dark:text-gray-100 z-10 max-h-[92vh] overflow-y-auto focus:outline-none"
      >
        
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <h2 id="checkout-title" className="text-lg font-black text-gray-950 dark:text-white">Checkout</h2>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 text-[11px] font-extrabold border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                <Lock className="w-3 h-3 text-emerald-600" />
                <span>Secure checkout</span>
              </span>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              {city ? `Delivering to ${city}` : 'Fast doorstep delivery'}
            </p>
          </div>
          <button 
            onClick={onClose} 
            className="min-h-[44px] min-w-[44px] rounded-full bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 flex items-center justify-center text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition cursor-pointer focus-visible:ring-2 focus-visible:ring-[#d11243]"
            aria-label="Close checkout dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Guest note: ordering without an account is fine, with a few limits */}
        {isGuest && (
          <div data-testid="guest-checkout-note" className="mt-4 p-3 rounded-xl bg-neutral-50 dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 text-xs text-neutral-700 dark:text-neutral-300 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="flex-1 min-w-[200px]">
              You are checking out as a guest. Pay online with UPI, card or netbanking, and we will show your order status on this device.
            </span>
            {onSignIn && (
              <button
                type="button"
                onClick={onSignIn}
                className="shrink-0 min-h-[44px] px-3 rounded-lg border border-neutral-300 dark:border-slate-600 font-bold text-neutral-900 dark:text-white cursor-pointer hover:bg-white dark:hover:bg-slate-700"
              >
                Sign in instead
              </button>
            )}
          </div>
        )}

        {/* Error Callout */}
        {error && (
          <div className="mt-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            <span className="flex-1">{error}</span>
            {groupProblem && activeGroup && (
              <button
                type="button"
                onClick={() => { clearActiveGroup(); setGroupProblem(false); setError(null); setCheckoutStep(2); }}
                className="shrink-0 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-red-200 dark:border-red-900 font-bold cursor-pointer"
              >
                Leave group
              </button>
            )}
          </div>
        )}

        {/* Payment Failed / Retry Callout */}
        {paymentFailedModal && (
          <div className="mt-4 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-xs space-y-2">
            <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-extrabold">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              <span>Payment didn't go through. Please try again.</span>
            </div>
            <p className="text-amber-800 dark:text-amber-300 text-[11px] leading-relaxed">
              {paymentFailedModal.reason}
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={handleCheckoutSubmit}
                className="px-3.5 py-1.5 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-gray-900 font-bold text-xs flex items-center gap-1.5 hover:opacity-90 cursor-pointer shadow-xs"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Try Again</span>
              </button>
              {!isGuest && (
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod('cod');
                    setPaymentFailedModal(null);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-700 text-white font-bold text-xs flex items-center gap-1 hover:bg-emerald-800 cursor-pointer"
                >
                  <Banknote className="w-3.5 h-3.5" />
                  <span>Pay with Cash on Delivery</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Verifying Overlay */}
        {verifyingPayment && (
          <div className="my-6 p-6 rounded-2xl bg-neutral-50 border border-neutral-200 text-neutral-900 text-center space-y-3">
            <div className="w-12 h-12 rounded-full border-4 border-emerald-500 border-t-transparent animate-spin mx-auto" />
            <h4 className="font-extrabold text-sm text-neutral-900">Your payment is being checked. Please wait...</h4>
            <p className="text-xs text-neutral-500 max-w-sm mx-auto">
              Please do not close or refresh this page.
            </p>
          </div>
        )}

        {/* 3-Step Progress Indicator */}
        <div className="mt-4 flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-3">
          {[
            { step: 1, title: 'Contact & Address' },
            { step: 2, title: 'Delivery Slot' },
            { step: 3, title: 'Payment' }
          ].map((s, idx) => {
            const isCurrent = checkoutStep === s.step;
            const isDone = checkoutStep > s.step;
            return (
              <React.Fragment key={s.step}>
                {idx > 0 && (
                  <div className={`flex-1 h-0.5 mx-2 transition-colors ${
                    checkoutStep >= s.step ? 'bg-[#d11243]' : 'bg-gray-200 dark:bg-slate-700'
                  }`} />
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (isDone) {
                      setCheckoutStep(s.step as 1 | 2 | 3);
                    }
                  }}
                  disabled={!isDone && !isCurrent}
                  className={`flex items-center gap-2 text-xs font-bold transition min-h-[36px] ${
                    isCurrent
                      ? 'text-[#d11243] font-black'
                      : isDone
                      ? 'text-gray-900 dark:text-gray-200 cursor-pointer hover:underline'
                      : 'text-gray-400 dark:text-gray-500 cursor-not-allowed'
                  }`}
                >
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black shrink-0 transition-colors ${
                    isCurrent
                      ? 'bg-[#d11243] text-white shadow-xs'
                      : isDone
                      ? 'bg-emerald-600 text-white'
                      : 'bg-gray-100 dark:bg-slate-800 text-gray-500 border border-gray-200 dark:border-slate-700'
                  }`}>
                    {isDone ? '✓' : s.step}
                  </span>
                  <span className="hidden sm:inline">{s.title}</span>
                </button>
              </React.Fragment>
            );
          })}
        </div>

        <form onSubmit={handleCheckoutSubmit} className="mt-5 space-y-6 text-xs">
          {/* STEP 1: CONTACT DETAILS & DELIVERY ADDRESS */}
          {checkoutStep === 1 && (
            <div className="space-y-6 animate-fade-in">
              {/* Section 1: Customer Contact Details */}
              <div className="space-y-3">
                <label className="text-xs font-black uppercase text-gray-900 dark:text-white flex items-center gap-1.5">
                  <span>1. Contact Details</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-gray-600 dark:text-gray-300 text-[11px] font-bold mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Your Full Name"
                      className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs font-medium text-gray-900 dark:text-white focus:outline-none focus:border-[#d11243]"
                    />
                  </div>

                  <div>
                    <label className="block text-gray-600 dark:text-gray-300 text-[11px] font-bold mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="e.g. name@example.com"
                      className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs font-medium text-gray-900 dark:text-white focus:outline-none focus:border-[#d11243]"
                    />
                  </div>

                  <div>
                    <label className="block text-gray-600 dark:text-gray-300 text-[11px] font-bold mb-1">
                      Mobile Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs font-medium text-gray-900 dark:text-white focus:outline-none focus:border-[#d11243]"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Delivery Address */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-black uppercase text-gray-900 dark:text-white flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-gray-500" />
                    <span>2. Delivery Address</span>
                  </label>

                  <div className="flex items-center gap-2">
                    {onOpenLocationModal && (
                      <button
                        type="button"
                        onClick={onOpenLocationModal}
                        className="text-[11px] font-bold text-gray-700 dark:text-gray-300 hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <span>Change / Saved Addresses</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}

                    <div className="flex gap-1.5">
                      {[
                        { id: 'home', label: 'Home', icon: Home },
                        { id: 'work', label: 'Work', icon: Briefcase },
                        { id: 'other', label: 'Other', icon: Building }
                      ].map(item => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setAddressType(item.id as any)}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold flex items-center gap-1 transition ${
                              addressType === item.id
                                ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900'
                                : 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            <Icon className="w-3 h-3" />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-gray-600 dark:text-gray-300 text-[11px] font-bold mb-1">
                      Flat / House / Villa Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={flatNo}
                      onChange={(e) => setFlatNo(e.target.value)}
                      placeholder="e.g. Flat 101, Block A"
                      className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs font-medium text-gray-900 dark:text-white focus:outline-none focus:border-[#d11243]"
                    />
                  </div>

                  <div>
                    <label className="block text-gray-600 dark:text-gray-300 text-[11px] font-bold mb-1">
                      Apartment / Building Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={building}
                      onChange={(e) => setBuilding(e.target.value)}
                      placeholder="e.g. Sunrise Apartments"
                      className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs font-medium text-gray-900 dark:text-white focus:outline-none focus:border-[#d11243]"
                    />
                  </div>

                  <div>
                    <label className="block text-gray-600 dark:text-gray-300 text-[11px] font-bold mb-1">
                      Street / Area / Landmark *
                    </label>
                    <input
                      type="text"
                      required
                      value={street}
                      onChange={(e) => setStreet(e.target.value)}
                      placeholder="e.g. Outer Ring Road, Doddanekkundi"
                      className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs font-medium text-gray-900 dark:text-white focus:outline-none focus:border-[#d11243]"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-gray-600 dark:text-gray-300 text-[11px] font-bold mb-1">
                        City
                      </label>
                      <input
                        type="text"
                        value={city}
                        readOnly={Boolean(pinCity)}
                        aria-label="City"
                        title={pinCity ? 'Filled in from your pincode' : undefined}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full px-2.5 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs font-bold text-gray-800 dark:text-gray-200"
                      />
                    </div>
                    <div>
                      <label className="block text-gray-600 dark:text-gray-300 text-[11px] font-bold mb-1">
                        State
                      </label>
                      <input
                        type="text"
                        value={state}
                        readOnly={Boolean(pinCity)}
                        aria-label="State"
                        title={pinCity ? 'Filled in from your pincode' : undefined}
                        onChange={(e) => setState(e.target.value)}
                        className="w-full px-2.5 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs font-bold text-gray-800 dark:text-gray-200"
                      />
                    </div>
                    <div>
                      <label className="block text-gray-600 dark:text-gray-300 text-[11px] font-bold mb-1">
                        Pincode *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value)}
                        placeholder="560037"
                        className="w-full px-2.5 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-xs font-medium text-gray-900 dark:text-white focus:outline-none focus:border-[#d11243]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Step 1 Continue CTA */}
              <div className="pt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (validateForm()) {
                      setError(null);
                      setCheckoutStep(2);
                    }
                  }}
                  className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#d11243] hover:bg-[#b80f3b] text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer shadow-md transition active:scale-98 min-h-[44px]"
                >
                  <span>Continue to Delivery Slot</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: DELIVERY SLOT & INSTRUCTIONS */}
          {checkoutStep === 2 && (
            <div className="space-y-6 animate-fade-in">
              {/* Delivery Slot Picker */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black uppercase text-gray-900 dark:text-white flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-gray-500" />
                    <span>Choose Delivery Time</span>
                  </label>
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">Arrives Fresh</span>
                </div>

                {activeGroup && (
                  <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-xs space-y-1.5">
                    <div className="font-bold text-emerald-900 dark:text-emerald-200">Ordering with {activeGroup.building}</div>
                    <p className="text-emerald-900/80 dark:text-emerald-200/80">
                      Delivered with your neighbours' orders, {activeGroup.slotLabel}. Delivery fee ₹{activeGroup.deliveryFee} (free above ₹{activeGroup.freeDeliveryAbove}). Your address must be in pincode {activeGroup.pincode}.
                    </p>
                    <button
                      type="button"
                      onClick={() => { clearActiveGroup(); setGroupProblem(false); }}
                      className="font-bold underline text-emerald-900 dark:text-emerald-200 cursor-pointer"
                    >
                      Leave group and pick my own time
                    </button>
                  </div>
                )}

                {!activeGroup && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Express Delivery Card */}
                  <button
                      type="button"
                    onClick={() => { if (expressAvailable) setSlotMode('express'); }}
                    disabled={!expressAvailable}
                    aria-pressed={slotMode === 'express' && expressAvailable}
                    className={`block w-full text-left p-3.5 rounded-xl border transition relative ${
                      !expressAvailable
                        ? 'border-gray-200 dark:border-slate-800 bg-gray-50 dark:bg-slate-900 opacity-60 cursor-not-allowed'
                        : slotMode === 'express'
                          ? 'border-[#d11243] bg-gray-50 dark:bg-slate-800 ring-1 ring-[#d11243] cursor-pointer'
                          : 'border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-800/80 hover:border-gray-300 dark:hover:border-slate-700 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-black text-xs text-gray-950 dark:text-white">
                        <Zap className="w-4 h-4 text-gray-900 dark:text-white" />
                        <span>Express{expressInfo ? ` · ${expressInfo.minutes} min` : ''}</span>
                      </div>
                      <span className="text-[11px] font-extrabold bg-gray-900 dark:bg-white text-white dark:text-gray-900 px-1.5 py-0.5 rounded">
                        {expressInfo ? (expressInfo.fee > 0 ? `+₹${expressInfo.fee}` : 'Free') : 'Fastest'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 leading-snug">
                      {expressAvailable
                        ? `Packed now and delivered within ${expressInfo?.minutes} minutes in chilled packaging.`
                        : (expressInfo?.reason || 'Express delivery is not available right now.')}
                    </p>
                  </button>

                  {/* Scheduled Delivery Card */}
                  <button
                      type="button"
                    onClick={() => setSlotMode('scheduled')}
                    aria-pressed={slotMode === 'scheduled'}
                    className={`block w-full text-left p-3.5 rounded-xl border cursor-pointer transition relative ${
                      slotMode === 'scheduled'
                        ? 'border-[#d11243] bg-gray-50 dark:bg-slate-800 ring-1 ring-[#d11243]'
                        : 'border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-800/80 hover:border-gray-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-bold text-xs text-gray-950 dark:text-white">
                        <Calendar className="w-4 h-4 text-gray-600 dark:text-gray-300" />
                        <span>Schedule for Later</span>
                      </div>
                      <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400">Flexible</span>
                    </div>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 leading-snug">
                      Pick a time today or pre-book up to a week ahead.
                    </p>
                  </button>
                </div>
                )}

                {!activeGroup && slotMode === 'scheduled' && (
                  <div className="p-3.5 bg-gray-50 dark:bg-slate-800/60 rounded-xl border border-gray-200 dark:border-slate-700 space-y-3">
                    <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
                      {availableDays.map(day => {
                        const event = eventForDay(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => setScheduledDay(day)}
                            className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                              scheduledDay === day
                                ? 'bg-gray-950 dark:bg-white text-white dark:text-gray-900'
                                : 'bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700'
                            }`}
                          >
                            {day}{event ? ` · ${event}` : ''}
                          </button>
                        );
                      })}
                    </div>
                    {slotsLoading ? (
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 py-2">
                        Loading delivery slots...
                      </p>
                    ) : slotsError ? (
                      <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-center justify-between gap-2 text-xs">
                        <span className="text-amber-900 dark:text-amber-200 font-medium">{slotsError}</span>
                        <button
                          type="button"
                          onClick={fetchSlots}
                          className="px-3 min-h-[36px] rounded-lg bg-amber-900 text-white font-bold text-xs cursor-pointer shrink-0"
                        >
                          Retry
                        </button>
                      </div>
                    ) : (
                      <>
                        {!slotsData?.hasTodaySlots && (
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            Today's ordering cut-off has passed.
                          </p>
                        )}
                        {chosenScheduledSlot?.isPreorder && (
                          <p className="text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg px-2.5 py-1.5">
                            Pre-order{chosenScheduledSlot.event ? ` for ${chosenScheduledSlot.event}` : ''}: the shop cuts it fresh on the delivery day, not before.
                          </p>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {filteredSlots.length === 0 ? (
                            <p className="text-xs text-neutral-500 dark:text-neutral-400 col-span-2 py-2">
                              No more delivery slots available for {scheduledDay}.
                            </p>
                          ) : (
                            filteredSlots.map(slot => {
                              const isSelected = selectedSlotTime === slot.label || selectedSlotId === slot.id;
                              return (
                                <button
                                  type="button"
                                  key={slot.id}
                                  aria-pressed={isSelected}
                                  onClick={() => {
                                    setSelectedSlotId(slot.id);
                                    setSelectedSlotTime(slot.label);
                                  }}
                                  className={`p-2.5 min-h-[44px] rounded-lg border text-left cursor-pointer text-xs transition ${
                                    isSelected
                                      ? 'border-[#d11243] bg-white dark:bg-slate-800 font-bold text-gray-950 dark:text-white ring-1 ring-[#d11243]'
                                      : 'border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-gray-700 dark:text-gray-300 hover:border-gray-300 dark:hover:border-slate-600'
                                  }`}
                                >
                                  <div className="font-bold text-gray-900 dark:text-white">{slot.startTime} - {slot.endTime}</div>
                                  <div className="text-[11px] text-gray-500 dark:text-gray-400 flex items-center justify-between mt-0.5">
                                    <span>{slot.label.split(', ').slice(-1)[0] || slot.label}</span>
                                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{slot.availableCapacity} slots left</span>
                                  </div>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Delivery Instructions */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between">
                  <label className="block text-gray-700 dark:text-gray-300 text-[11px] font-bold">
                    Delivery Instructions
                  </label>
                  <span className="text-[11px] text-gray-400">Tap to select / deselect</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {deliveryPills.map(opt => {
                    const isSelected = selectedInstructionPills.includes(opt.label);
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSelectedInstructionPills(prev => 
                            prev.includes(opt.label)
                              ? prev.filter(p => p !== opt.label)
                              : [...prev, opt.label]
                          );
                        }}
                        className={`px-3 py-2 rounded-xl text-left text-[11px] font-bold transition flex items-center gap-2 cursor-pointer border ${
                          isSelected
                            ? 'bg-gray-100 dark:bg-slate-800 border-gray-400 dark:border-slate-600 text-gray-900 dark:text-white'
                            : 'bg-gray-50 dark:bg-slate-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-slate-700 hover:bg-gray-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="Add other instructions (e.g. Landmark, gate number)"
                  className="w-full mt-1.5 px-3 py-1.5 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-[#d11243]"
                />
              </div>

              {/* Delivery Partner Tip */}
              <div className="p-3.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 space-y-2 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 flex items-center justify-center shrink-0">
                      <Bike className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-xs text-gray-900 dark:text-white">
                          Tip your delivery partner
                        </span>
                        {tipAmount > 0 && (
                          <span className="px-1.5 py-0.2 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 font-black text-[11px]">
                            ₹{tipAmount} added
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        100% of your tip goes directly to your partner.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-0.5">
                  {[
                    { amount: 0, label: '₹0' },
                    { amount: 20, label: '₹20' },
                    { amount: 30, label: '₹30' },
                    { amount: 50, label: '₹50' }
                  ].map(t => (
                    <button
                      key={t.amount}
                      type="button"
                      onClick={() => {
                        setTipAmount(t.amount);
                        setCustomTipInput('');
                        setCustomTipConfirmed(false);
                        setError(null);
                      }}
                      className={`flex-1 min-h-[44px] py-2 px-2 rounded-xl text-xs font-black transition cursor-pointer border ${
                        tipAmount === t.amount && !customTipInput
                          ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 border-gray-900 dark:border-white shadow-xs'
                          : 'bg-gray-50 dark:bg-slate-900 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-slate-700 hover:bg-gray-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}

                  <div className="relative w-24">
                    <input
                      type="number"
                      min="0"
                      max="200"
                      placeholder="Custom"
                      value={customTipInput}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (val > 200) {
                          setCustomTipInput('200');
                          setTipAmount(200);
                        } else {
                          setCustomTipInput(e.target.value);
                          setTipAmount(isNaN(val) || val < 0 ? 0 : val);
                        }
                        setCustomTipConfirmed(false);
                      }}
                      className={`w-full py-1.5 px-2.5 rounded-xl text-xs font-bold bg-gray-50 dark:bg-slate-900 border text-center focus:outline-none focus:border-[#d11243] text-gray-900 dark:text-white ${
                        customTipInput
                          ? 'border-[#d11243] ring-1 ring-[#d11243]'
                          : 'border-gray-200 dark:border-slate-700'
                      }`}
                    />
                  </div>
                </div>

                {/* Custom Tip Confirmation over ₹100 */}
                {tipAmount > 100 && (
                  <div className="p-2.5 rounded-xl bg-neutral-50 dark:bg-slate-900 border border-neutral-300 dark:border-slate-700 flex items-center justify-between gap-2 mt-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="text-xs text-neutral-800 dark:text-neutral-200">
                        Confirm custom tip of <strong>₹{tipAmount}</strong> to rider?
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomTipConfirmed(true);
                        setError(null);
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition min-h-[32px] ${
                        customTipConfirmed
                          ? 'bg-emerald-700 text-white'
                          : 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 hover:opacity-90'
                      }`}
                    >
                      {customTipConfirmed ? '✓ Confirmed' : 'Confirm Tip'}
                    </button>
                  </div>
                )}
              </div>

              {/* Step 2 Navigation Buttons */}
              <div className="pt-4 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setCheckoutStep(1)}
                  className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition min-h-[44px]"
                >
                  <span>← Back to Address</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (tipAmount > 100 && !customTipConfirmed) {
                      setError(`Please confirm your custom tip of ₹${tipAmount} to your delivery partner before continuing.`);
                      return;
                    }
                    setError(null);
                    setCheckoutStep(3);
                  }}
                  className="px-6 py-3 rounded-xl bg-[#d11243] hover:bg-[#b80f3b] text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer shadow-md transition active:scale-98 min-h-[44px]"
                >
                  <span>Continue to Payment</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: PAYMENT METHOD & SUMMARY */}
          {checkoutStep === 3 && (
            <div className="space-y-6 animate-fade-in">
              {/* BrisketBox Wallet Card */}
              <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/40 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 flex items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0">
                      <Wallet className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="font-extrabold text-xs text-gray-900 dark:text-white flex items-center gap-1.5">
                        <span>Pay using BrisketBox Wallet</span>
                        <span className="px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-900/80 text-emerald-800 dark:text-emerald-200 text-[11px] rounded font-bold">
                          Available: ₹{userWalletBalance}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-600 dark:text-gray-300">
                        {userWalletBalance > 0
                          ? 'Available wallet store credit.'
                          : 'Available wallet balance.'}
                      </p>
                    </div>
                  </div>

                  {userWalletBalance > 0 && (
                    <label className="flex items-center gap-2 cursor-pointer select-none bg-white dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 shadow-2xs">
                      <input
                        type="checkbox"
                        checked={useWallet}
                        onChange={(e) => setUseWallet(e.target.checked)}
                        className="w-4 h-4 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500 cursor-pointer"
                      />
                      <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        {useWallet ? 'Applied' : 'Use'}
                      </span>
                    </label>
                  )}
                </div>

                {useWallet && userWalletBalance > 0 && (
                  <div className="pt-2 border-t border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-between text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    <span>Wallet Discount Deducted:</span>
                    <span>-₹{walletDeduction}</span>
                  </div>
                )}
                {isFullyWalletPaid && (
                  <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1 bg-white/70 dark:bg-slate-900/70 p-2 rounded-lg border border-emerald-300/60">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Full amount covered by your wallet! You pay ₹0.</span>
                  </div>
                )}
              </div>

              {/* Choose Payment Method */}
              {!isFullyWalletPaid ? (
                <div className="space-y-3">
                  <label className="text-xs font-black uppercase text-gray-900 dark:text-white flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-gray-500" />
                    <span>Choose Payment Method (₹{finalPayable})</span>
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Online Payment (UPI, Cards, NetBanking) */}
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('razorpay')}
                      aria-pressed={paymentMethod === 'razorpay'}
                      className={`block w-full text-left p-3.5 rounded-xl border cursor-pointer transition relative ${
                        paymentMethod === 'razorpay'
                          ? 'border-[#d11243] bg-gray-50 dark:bg-slate-800 ring-1 ring-[#d11243]'
                          : 'border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-800/80 hover:border-gray-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 font-black text-xs text-gray-950 dark:text-white">
                          <Zap className="w-4 h-4 text-emerald-600" />
                          <span>Pay Online</span>
                        </div>
                        <span className="text-[11px] font-extrabold bg-emerald-600 text-white px-2 py-0.5 rounded-full">
                          Fast & Safe
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-600 dark:text-gray-300 mt-1.5">
                        UPI (Google Pay, PhonePe, Paytm), Cards, or NetBanking.
                      </p>
                      <div className="flex items-center gap-2 mt-2 pt-2 border-t border-gray-200/60 dark:border-slate-700/60 text-[11px] text-gray-500 dark:text-gray-400">
                        <Lock className="w-3 h-3 text-emerald-600" />
                        <span>100% Safe Payment</span>
                      </div>
                    </button>

                    {/* Cash on Delivery (accounts only) */}
                    {!isGuest && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cod')}
                      aria-pressed={paymentMethod === 'cod'}
                      className={`block w-full text-left p-3.5 rounded-xl border cursor-pointer transition relative ${
                        paymentMethod === 'cod'
                          ? 'border-[#d11243] bg-gray-50 dark:bg-slate-800 ring-1 ring-[#d11243]'
                          : 'border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-800/80 hover:border-gray-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 font-bold text-xs text-gray-950 dark:text-white">
                          <Banknote className="w-4 h-4 text-gray-700 dark:text-gray-300" />
                          <span>Cash on Delivery</span>
                        </div>
                        <span className="text-[11px] font-bold text-gray-500">Pay at Door</span>
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1.5">
                        Pay with cash or scan UPI QR code when your order arrives.
                      </p>
                      <div className="flex items-center gap-2 mt-2 pt-2 border-t border-gray-200/60 dark:border-slate-700/60 text-[11px] text-gray-500 dark:text-gray-400">
                        <Info className="w-3 h-3 text-gray-600 dark:text-gray-400" />
                        <span>Exact cash or UPI recommended</span>
                      </div>
                    </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700/70 rounded-xl flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    <Wallet className="w-4 h-4 text-emerald-600" />
                    <span>Payment: Paid using BrisketBox Wallet</span>
                  </div>
                  <span className="text-[11px] font-black text-emerald-700 dark:text-emerald-300">₹0 to pay</span>
                </div>
              )}

              {/* Delivery & Policy Recap */}
              <div className="p-3 rounded-xl bg-white dark:bg-slate-800/90 border border-gray-200 dark:border-slate-700 space-y-1.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-gray-500 dark:text-gray-400 shrink-0">Delivering to:</span>
                  <span className="font-bold text-gray-900 dark:text-white text-right">
                    {[flatNo, building, street, city, pincode].filter(Boolean).join(', ')}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-gray-500 dark:text-gray-400 shrink-0">Delivery slot:</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400 text-right">
                    {slotMode === 'express' && expressAvailable
                      ? `Express (${expressInfo?.minutes} min)`
                      : activeGroup
                        ? `Building group (${activeGroup.slotLabel})`
                        : selectedSlotTime || 'Next available slot'}
                  </span>
                </div>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 pt-1 border-t border-gray-100 dark:border-slate-700/70">
                  0–4°C cold-chain sealed · Honest-Weight refund guarantee · Free cancellation before cutting begins.
                </p>
              </div>

              {/* Order Summary */}
              <div className="p-3.5 bg-gray-50 dark:bg-slate-800/70 rounded-xl border border-gray-200 dark:border-slate-700 space-y-2">
                <div className="space-y-1.5 pb-2 border-b border-gray-200 dark:border-slate-700">
                  {items.map(item => {
                    const itemPrice = typeof item.unitPrice === 'number' && item.unitPrice > 0 ? item.unitPrice : item.product.price;
                    const packWeight = item.selectedWeight || item.product.netWeight || item.product.unit || '500g';
                    return (
                      <div key={item.id || `${item.product.id}_${packWeight}`} className="flex items-center justify-between text-[11px]">
                        <div className="flex items-center gap-1.5 truncate max-w-[70%]">
                          <span className="font-bold text-gray-900 dark:text-white truncate">{item.product.name}</span>
                          <span className="px-1.5 py-0.2 rounded bg-gray-200 dark:bg-slate-700 text-gray-700 dark:text-gray-300 font-extrabold text-[11px] shrink-0">
                            {packWeight}
                          </span>
                          <span className="text-gray-400 shrink-0">×{item.quantity}</span>
                        </div>
                        <span className="font-bold text-gray-900 dark:text-white">₹{itemPrice * item.quantity}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="flex justify-between text-gray-600 dark:text-gray-300">
                  <span>Item Total ({items.length} items):</span>
                  <span className="font-bold text-gray-900 dark:text-white">₹{subtotal}</span>
                </div>

                {memberDiscount > 0 && <div className="flex justify-between"><span>Member discount</span><span>-₹{memberDiscount}</span></div>}
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-bold">
                    <span>Coupon Applied ({couponCode}):</span>
                    <span>-₹{couponDiscount}</span>
                  </div>
                )}
                
                <div className="flex justify-between text-gray-600 dark:text-gray-300">
                  <span>Delivery Fee{activeGroup ? ' (building group)' : ''}:</span>
                  <span>{deliveryFee === 0 ? <strong className="text-emerald-700 dark:text-emerald-400">FREE</strong> : `₹${deliveryFee}`}</span>
                </div>

                {expressFee > 0 && (
                  <div className="flex justify-between text-gray-600 dark:text-gray-300">
                    <span>Express delivery ({expressInfo?.minutes} min):</span>
                    <span>+₹{expressFee}</span>
                  </div>
                )}

                {tipAmount > 0 && (
                  <div className="flex justify-between text-gray-700 dark:text-gray-200 font-bold">
                    <span className="flex items-center gap-1.5">
                      <Bike className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Delivery Partner Tip:</span>
                    </span>
                    <span>+₹{tipAmount}</span>
                  </div>
                )}

                {walletDeduction > 0 && (
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-bold bg-emerald-100/70 dark:bg-emerald-900/40 p-2 rounded-lg border border-emerald-300 dark:border-emerald-700">
                    <span className="flex items-center gap-1.5">
                      <Wallet className="w-4 h-4 text-emerald-600" />
                      <span>BrisketBox Wallet:</span>
                    </span>
                    <span>-₹{walletDeduction}</span>
                  </div>
                )}
                
                <div className="border-t border-gray-200 dark:border-slate-700 pt-2 flex justify-between items-center text-sm font-black text-gray-950 dark:text-white">
                  <span>Total Amount:</span>
                  <span className="text-xl font-black text-[#d11243]">₹{finalPayable}</span>
                </div>
              </div>

              {/* Step 3 Navigation & Pay CTA */}
              <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setCheckoutStep(2)}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-300 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition min-h-[44px]"
                >
                  <span>← Back to Delivery</span>
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || verifyingPayment}
                  className={`w-full sm:flex-1 py-3.5 px-4 rounded-xl text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer shadow-md hover:shadow-lg transition disabled:opacity-50 active:scale-98 min-h-[44px] ${
                    isFullyWalletPaid
                      ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/30'
                      : 'bg-[#d11243] hover:bg-[#b80f3b]'
                  }`}
                >
                  {isSubmitting || verifyingPayment ? (
                    <span className="flex items-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>{verifyingPayment ? 'Checking payment...' : 'Placing your order...'}</span>
                    </span>
                  ) : isFullyWalletPaid ? (
                    <span className="flex items-center gap-2">
                      <Wallet className="w-4 h-4" />
                      <span>Place Order (Paid with Wallet)</span>
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  ) : paymentMethod === 'razorpay' ? (
                    <span className="flex items-center gap-2">
                      <span>Pay Now • ₹{finalPayable}</span>
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <span>Place Order (Pay ₹{finalPayable} on Delivery)</span>
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  )}
                </button>
              </div>
            </div>
          )}
        </form>

      </div>
    </div>
  );
};
