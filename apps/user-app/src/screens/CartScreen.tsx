import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { ArrowLeft, Check, Clock, CreditCard, Heart, MapPin, Snowflake, Truck, Wallet as WalletIcon, Banknote } from 'lucide-react-native';
import { font, ob } from '../config/onboardingTheme';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { api, type CartQuote, type DeliverySlot } from '../services/api';
import { getDeliveryLocation, subscribeDeliveryLocation } from '../services/deliveryLocation';
import { cityForPincode } from '../config/serviceArea';
import { useActiveGroup, clearActiveGroup, groupShippingFee } from '../services/group';
import { RazorpayCheckout, RazorpayResult, isTestKey } from '../components/RazorpayCheckout';
import { track } from '../services/analytics';
import { CartLine } from '../components/cart/CartLine';
import { CouponCard } from '../components/cart/CouponCard';
import { EmptyCart } from '../components/cart/EmptyCart';
import { PriceSummary, type Bill } from '../components/cart/PriceSummary';
import { Recommended } from '../components/cart/Recommended';
import { Card, CardTitle, Chip, PrimaryButton, Pulse, rupees } from '../components/cart/ui';
import { Reveal } from '../components/Motion';
import { haptics } from '../hooks';

interface CartScreenProps {
  onOrderPlaced: (orderId: string) => void;
  onContinueShopping: () => void;
  onRequireLogin: () => void;
}

export const CartScreen: React.FC<CartScreenProps> = ({
  onOrderPlaced,
  onContinueShopping,
  onRequireLogin,
}) => {
  const {
    items,
    updateQuantity,
    removeItem,
    maxQuantity,
    applyServerLines,
    totalItemCount,
    clearCart,
    subtotal,
    deliveryFee,
    discount,
    member,
    memberDiscount,
    memberFreeDelivery,
    tip,
    grandTotal,
    appliedCoupon,
    setTip,
    amountNeededForFreeDelivery,
    freeDeliveryProgress,
  } = useCart();

  const { user, refreshUser } = useAuth();
  const group = useActiveGroup();
  const shippingFee = group ? groupShippingFee(group, subtotal) : deliveryFee;
  const [address, setAddress] = useState<string>(user?.address || '');
  const [city, setCity] = useState<string>(user?.city || '');
  const [pincode, setPincode] = useState<string>('');
  const saved = user?.savedAddresses || [];

  useEffect(() => {
    let cancelled = false;
    getDeliveryLocation().then((loc) => {
      if (cancelled || !loc?.serviceable) return;
      setCity((c) => c || loc.city || '');
      setPincode((p) => p || loc.pincode);
    });
    const unsub = subscribeDeliveryLocation((loc) => {
      if (!loc.serviceable) return;
      setCity(loc.city || '');
      setPincode(loc.pincode);
    });
    return () => { cancelled = true; unsub(); };
  }, []);

  const applySaved = (text: string) => {
    const pin = text.match(/\b\d{6}\b/);
    const cityMatch = text.match(/\b(Bengaluru|Bangalore|Kolkata|Mumbai)\b/i);
    setPincode(pin ? pin[0] : '');
    if (cityMatch) setCity(cityMatch[0].toLowerCase() === 'bangalore' ? 'Bengaluru' : cityMatch[0][0].toUpperCase() + cityMatch[0].slice(1).toLowerCase());
    setAddress(text.replace(/\b\d{6}\b/, '').replace(/[,\s]+$/, '').trim());
  };

  useEffect(() => {
    if (!user?.savedAddresses) return;
    const def = user.savedAddresses.find((a) => a.isDefault);
    if (def) {
      setAddress((cur) => {
        if (cur.trim()) return cur;
        const pinMatch = def.text.match(/\b\d{6}\b/);
        const cityMatch = def.text.match(/\b(Bengaluru|Bangalore|Kolkata|Mumbai)\b/i);
        if (pinMatch) setPincode(pinMatch[0]);
        if (cityMatch) setCity(cityMatch[0].toLowerCase() === 'bangalore' ? 'Bengaluru' : cityMatch[0][0].toUpperCase() + cityMatch[0].slice(1).toLowerCase());
        return def.text.replace(/\b\d{6}\b/, '').replace(/[,\s]+$/, '').trim();
      });
    }
  }, [user?.savedAddresses]);

  const [selectedInstruction, setSelectedInstruction] = useState<string>('Leave at door');
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'online'>('cod');
  const [paySession, setPaySession] = useState<{ keyId: string; razorpayOrderId: string; amount: number; orderId: string; customer: any } | null>(null);

  const [slots, setSlots] = useState<DeliverySlot[]>([]);
  const [slotId, setSlotId] = useState('');
  const [slotDay, setSlotDay] = useState('');
  const [slotsState, setSlotsState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [slotsTry, setSlotsTry] = useState(0);
  useEffect(() => {
    api.getDeliverySlots()
      .then((d) => {
        const open = (d?.slots || []).filter((x) => !x.isFull && !x.isPastCutoff);
        setSlots(open);
        setSlotsState('ready');
        const first = d?.nextAvailableSlot || open[0];
        if (first) { setSlotId(first.id); setSlotDay(first.dayLabel || (first.isToday ? 'Today' : 'Tomorrow')); }
      })
      .catch(() => setSlotsState('error'));
  }, [slotsTry]);
  const dayOf = (x: DeliverySlot) => x.dayLabel || (x.isToday ? 'Today' : 'Tomorrow');
  const days = useMemo(() => Array.from(new Set(slots.map(dayOf))), [slots]);
  const slotsForDay = useMemo(() => slots.filter((x) => dayOf(x) === slotDay), [slots, slotDay]);
  const chosenSlot = slots.find((x) => x.id === slotId);

  type ExpressInfo = { available: boolean; fee: number; minutes: number; reason: string | null };
  const [expressResult, setExpressResult] = useState<{ pin: string; info: ExpressInfo | null } | null>(null);
  const [expressChosenFor, setExpressChosenFor] = useState<string | null>(null);
  const pin = pincode.trim();
  const pinValid = /^[0-9]{6}$/.test(pin);
  const express = pinValid && expressResult?.pin === pin ? expressResult.info : null;
  useEffect(() => {
    if (!pinValid) return;
    let live = true;
    api.getExpress(pin)
      .then((e) => { if (live) setExpressResult({ pin, info: e }); })
      .catch(() => { if (live) setExpressResult({ pin, info: null }); });
    return () => { live = false; };
  }, [pin, pinValid]);
  const setMode = (m: 'scheduled' | 'express') => setExpressChosenFor(m === 'express' ? pin : null);
  const isExpress = !group && expressChosenFor === pin && !!express?.available;
  const expressFee = isExpress ? Number(express?.fee || 0) : 0;

  const lines = items.map((it) => ({ productId: it.product.id, selectedWeight: it.selectedWeight || '', quantity: it.quantity }));
  const cartKey = JSON.stringify([lines, appliedCoupon, user?.id]);
  useEffect(() => {
    api.resetCheckoutAttempt();
  }, [cartKey]);
  const [checked, setChecked] = useState<{ key: string; quote: CartQuote | null } | null>(null);
  useEffect(() => {
    if (!lines.length) return;
    let live = true;
    const timer = setTimeout(() => {
      api.quoteCart(lines, appliedCoupon)
        .then((q) => {
          if (!live) return;
          applyServerLines(q.lines);
          setChecked({ key: cartKey, quote: q });
        })
        .catch(() => { if (live) setChecked({ key: cartKey, quote: null }); });
    }, 350);
    return () => { live = false; clearTimeout(timer); };
    // cartKey covers lines, the coupon and who is signed in
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey, applyServerLines]);
  const quote = checked?.key === cartKey ? checked.quote : null;
  const checking = items.length > 0 && checked?.key !== cartKey;
  const couponDiscount = quote ? quote.discount : discount;
  const couponError = appliedCoupon && quote ? quote.couponError : null;
  const stockProblem = items.some((it) => it.quantity > maxQuantity(it.product.id, it.selectedWeight || ''));

  const [useWallet, setUseWallet] = useState(true);
  const walletBalance = Number(user?.walletBalance || 0);
  const payable = grandTotal - deliveryFee + shippingFee + expressFee + discount - couponDiscount;
  const walletUsed = useWallet && walletBalance > 0 ? Math.min(walletBalance, payable) : 0;
  const toPay = Math.max(0, payable - walletUsed);

  const tipsList = [0, 20, 30, 50];
  const [customTip, setCustomTip] = useState('');
  const instructionsList = ['Leave at door', 'Do not ring bell', 'Call upon arrival'];

  const [step, setStep] = useState<'cart' | 'delivery' | 'payment'>('cart');
  const [changingSlot, setChangingSlot] = useState(false);
  const [addressError, setAddressError] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const pinCity = pinValid ? cityForPincode(pin) : null;
  const addressOk = address.trim().length >= 6 && !!city.trim() && pinValid && pinCity !== null;
  useEffect(() => {
    if (items.length === 0 && step !== 'cart') setStep('cart');
  }, [items.length, step]);

  // Android's Back button goes to the previous checkout step
  useEffect(() => {
    if (Platform.OS !== 'android' || step === 'cart') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep(step === 'payment' ? 'delivery' : 'cart');
      return true;
    });
    return () => sub.remove();
  }, [step]);

  const handlePlaceOrder = async (tipConfirmed = false) => {
    if (items.length === 0 || stockProblem) return;
    setOrderError(null);
    if (tip > 100 && tipConfirmed !== true) {
      const question = `Tip ₹${tip} to your delivery partner?`;
      // Alert with buttons does nothing on the web
      if (Platform.OS === 'web') {
        if ((globalThis as any).confirm(question)) handlePlaceOrder(true);
        return;
      }
      Alert.alert('Confirm your tip', question, [
        { text: 'Change', style: 'cancel' },
        { text: `Yes, tip ₹${tip}`, onPress: () => handlePlaceOrder(true) },
      ]);
      return;
    }
    if (!user) {
      onRequireLogin();
      return;
    }
    if (!addressOk) {
      setStep('delivery');
      setAddressError(true);
      return;
    }

    track('begin_checkout');
    setIsPlacingOrder(true);
    try {
      const fullAddress = `${address.trim()}, ${city.trim()} ${pincode.trim()}`;
      const orderPayload = {
        items: items.map((it) => ({
          productId: it.product.id,
          quantity: it.quantity,
          selectedCutStyle: it.selectedCutStyle || it.product.cutStyle,
          selectedWeight: it.selectedWeight || it.product.unit || '500g',
          unitPrice: it.unitPrice || it.product.price,
        })),
        deliveryAddress: fullAddress,
        addressDetails: { street: address.trim(), city: city.trim(), pincode: pincode.trim() },
        city: city.trim(),
        deliveryType: isExpress ? 'express' : 'scheduled',
        ...(group ? { deliverySlotId: group.slotId, deliverySlot: group.slotLabel, groupCode: group.code } : (!isExpress && chosenSlot ? { deliverySlotId: chosenSlot.id, deliverySlot: chosenSlot.label } : {})),
        useWallet: walletUsed > 0,
        deliveryNotes: selectedInstruction,
        couponCode: couponError ? null : appliedCoupon,
        tipAmount: tip,
        paymentMethod: paymentMethod === 'online' ? 'razorpay' : 'cod',
      };

      if (paymentMethod === 'online') {
        const res = await api.createPaymentOrder(orderPayload);
        if (res?.isWalletPaid) {
          clearCart();
          await refreshUser();
          onOrderPlaced(res?.order?.id || res?.orderId);
          return;
        }
        if (__DEV__ && !isTestKey(res?.keyId)) {
          setOrderError('Test builds cannot take live payments: the server is using live keys. Choose cash on delivery.');
          return;
        }
        setPaySession({
          keyId: res.keyId,
          razorpayOrderId: res.razorpayOrderId,
          amount: res.amount,
          orderId: res.orderId,
          customer: res.customer || {},
        });
        return;
      }

      const res = await api.createOrder(orderPayload);
      const createdOrderId = res?.id || res?.order?.id || res?.orderNumber;
      clearCart();
      if (walletUsed > 0) await refreshUser();
      onOrderPlaced(createdOrderId);
    } catch (err: any) {
      setOrderError(err.message || 'Unable to place the order. Please try again.');
    } finally {
      setIsPlacingOrder(false);
    }
  };

  const handlePaid = async (r: RazorpayResult) => {
    const session = paySession;
    setPaySession(null);
    if (!session) return;
    setIsPlacingOrder(true);
    try {
      const res = await api.verifyPayment({ orderId: session.orderId, ...r });
      clearCart();
      if (walletUsed > 0) await refreshUser();
      onOrderPlaced(res?.order?.id || session.orderId);
    } catch (err: any) {
      setOrderError(`Payment could not be confirmed. ${err.message || 'Please contact support'}. If money was taken it will be refunded.`);
    } finally {
      setIsPlacingOrder(false);
    }
  };

  if (items.length === 0) return <EmptyCart onShop={onContinueShopping} />;

  const bill: Bill = {
    subtotal, delivery: shippingFee, discount: couponDiscount, coupon: appliedCoupon,
    memberDiscount, memberPlan: member?.planName || null,
    tip, express: expressFee, wallet: walletUsed, total: toPay,
  };
  const steps = ['Cart', 'Delivery', 'Payment', 'Confirmation'];
  const stepIndex = step === 'cart' ? 0 : step === 'delivery' ? 1 : 2;

  const next = () => {
    haptics.buttonPressHeavy();
    if (step === 'cart') return setStep('delivery');
    if (step === 'delivery') {
      if (!addressOk) return setAddressError(true);
      setAddressError(false);
      return setStep('payment');
    }
    handlePlaceOrder();
  };
  const ctaLabel = step === 'cart' ? 'Proceed to Checkout →' : step === 'delivery' ? 'Continue to Payment →' : 'Place Order →';

  const slotPicker = (
    <View style={{ gap: 8 }}>
      {express?.available && (
        <View style={styles.wrapRow}>
          <Chip label={`Express · ${express.minutes} min · +${rupees(express.fee)}`} active={isExpress} onPress={() => setMode('express')} style={{ flex: 1 }} />
          <Chip label="Scheduled" active={!isExpress} onPress={() => setMode('scheduled')} style={{ flex: 1 }} />
        </View>
      )}
      {isExpress ? (
        <Text style={styles.sub}>We aim to deliver within {express?.minutes} minutes of confirming your order.</Text>
      ) : slotsState === 'loading' ? (
        <Text style={styles.sub}>Loading delivery slots…</Text>
      ) : slotsState === 'error' ? (
        <Pressable onPress={() => { setSlotsState('loading'); setSlotsTry((n) => n + 1); }} style={styles.link} accessibilityRole="button">
          <Text style={styles.linkText}>Couldn&apos;t load delivery slots. Try again</Text>
        </Pressable>
      ) : slots.length === 0 ? (
        <Text style={styles.sub}>No delivery slots are open right now.</Text>
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {days.map((d) => (
              <Chip key={d} label={d} active={slotDay === d} onPress={() => { setSlotDay(d); const f = slots.find((x) => dayOf(x) === d); if (f) setSlotId(f.id); }} />
            ))}
          </ScrollView>
          <View style={styles.wrapRow}>
            {slotsForDay.map((x) => (
              <Chip key={x.id} label={x.label.replace(/^[^,]+,\s*/, '')} active={slotId === x.id} onPress={() => setSlotId(x.id)} />
            ))}
          </View>
          {chosenSlot?.isPreorder && <Text style={styles.sub}>This is a pre-order: the shop cuts it fresh on the delivery day.</Text>}
        </>
      )}
    </View>
  );

  const slotSummary = group
    ? group.slotLabel
    : isExpress
      ? `Express · about ${express?.minutes} minutes`
      : chosenSlot
        ? `${dayOf(chosenSlot)} · ${chosenSlot.label.replace(/^[^,]+,\s*/, '')}`
        : slotsState === 'loading' ? 'Loading delivery slots…' : 'No slot selected';

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView key={step} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.headerRow}>
          {step !== 'cart' && (
            <Pressable onPress={() => setStep(step === 'payment' ? 'delivery' : 'cart')} style={styles.back} accessibilityRole="button" accessibilityLabel="Previous step">
              <ArrowLeft size={22} color={ob.text} />
            </Pressable>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.heading} accessibilityRole="header">{step === 'cart' ? 'Your Cart' : step === 'delivery' ? 'Delivery' : 'Payment'}</Text>
            <Text style={styles.sub}>
              {step === 'cart' ? 'Your selected fresh cuts. ' : ''}{totalItemCount} {totalItemCount === 1 ? 'item' : 'items'}
            </Text>
          </View>
          {step === 'cart' && (
            <Pressable onPress={onContinueShopping} style={styles.link} accessibilityRole="button">
              <Text style={styles.linkText}>Continue Shopping</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.steps} accessible accessibilityLabel={`Step ${stepIndex + 1} of 4: ${steps[stepIndex]}`}>
          {steps.map((label, i) => (
            <View key={label} style={styles.step}>
              <View style={[styles.stepDot, i <= stepIndex && styles.stepDotOn]}>
                {i < stepIndex ? <Check size={12} color="#FFFFFF" strokeWidth={3} /> : <Text style={[styles.stepNum, i <= stepIndex && { color: '#FFFFFF' }]}>{i + 1}</Text>}
              </View>
              <Text style={[styles.stepLabel, i === stepIndex && styles.stepLabelOn]} numberOfLines={1}>{label}</Text>
            </View>
          ))}
        </View>

        {step === 'cart' && (
          <>
            {!group && (
              <Card>
                <CardTitle
                  icon={<Truck size={18} color={deliveryFee === 0 ? ob.ok : ob.redText} />}
                  title={deliveryFee === 0
                    ? (memberFreeDelivery ? `Free delivery unlocked with ${member?.planName || 'membership'}.` : 'You have unlocked FREE delivery.')
                    : `Add ${rupees(amountNeededForFreeDelivery)} more for FREE delivery`}
                />
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${Math.round(freeDeliveryProgress * 100)}%`, backgroundColor: deliveryFee === 0 ? ob.ok : ob.red }]} />
                </View>
              </Card>
            )}

            {items.map((it) => (
              <Reveal key={`${it.product.id}-${it.selectedWeight}`} delay={0} rise={8}>
                <CartLine
                  item={it}
                  max={maxQuantity(it.product.id, it.selectedWeight || '')}
                  onChange={(delta) => updateQuantity(it.product.id, it.selectedWeight || '', delta)}
                  onRemove={() => removeItem(it.product.id, it.selectedWeight || '')}
                />
              </Reveal>
            ))}

            <Card>
              <CardTitle icon={<Snowflake size={18} color={ob.redText} />} title={group ? `Group Order: ${group.building}` : 'Chilled Delivery'} />
              <Text style={styles.sub}>Your order is prepared and packed to maintain the required chilled temperature.</Text>
              <View style={styles.slotRow}>
                <Clock size={16} color={ob.muted} />
                <Text style={styles.slotText}>{slotSummary}</Text>
                {!group && (
                  <Pressable onPress={() => setChangingSlot(!changingSlot)} style={styles.link} accessibilityRole="button" accessibilityState={{ expanded: changingSlot }}>
                    <Text style={styles.linkText}>{changingSlot ? 'Done' : 'Change Slot'}</Text>
                  </Pressable>
                )}
              </View>
              {changingSlot && !group && slotPicker}
              {group && (
                <Pressable onPress={() => clearActiveGroup()} style={styles.link} accessibilityRole="button">
                  <Text style={styles.linkText}>Leave this group</Text>
                </Pressable>
              )}
            </Card>

            <CouponCard discount={couponDiscount} serverError={couponError} />
            <PriceSummary bill={bill} checking={checking} />
            <Recommended />
          </>
        )}

        {step === 'delivery' && (
          <>
            <Card>
              <CardTitle icon={<MapPin size={18} color={ob.redText} />} title="Delivery Address" />
              {saved.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {saved.map((a) => (
                    <Pressable key={a.id} style={styles.savedChip} onPress={() => applySaved(a.text)} accessibilityRole="button">
                      <Text style={styles.savedTitle}>{a.type[0].toUpperCase() + a.type.slice(1)}{a.isDefault ? ' · Default' : ''}</Text>
                      <Text style={styles.sub} numberOfLines={1}>{a.text}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
              <TextInput style={styles.input} value={address} onChangeText={setAddress} placeholder="Flat, building and street" placeholderTextColor={ob.muted} accessibilityLabel="Street address" />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput style={[styles.input, styles.half]} value={city} onChangeText={setCity} placeholder="City" placeholderTextColor={ob.muted} accessibilityLabel="City" />
                <TextInput style={[styles.input, styles.half]} value={pincode} onChangeText={setPincode} placeholder="Pincode" keyboardType="number-pad" maxLength={6} placeholderTextColor={ob.muted} accessibilityLabel="Pincode" />
              </View>
              {addressError && !addressOk ? (
                <Text style={styles.error} accessibilityLiveRegion="polite">
                  {pinValid && pinCity === null
                    ? 'Sorry, we do not deliver to this pincode yet. We deliver in Bengaluru, Kolkata and Mumbai.'
                    : 'Enter your street address, city and 6-digit pincode.'}
                </Text>
              ) : (
                <Text style={styles.sub}>We deliver in Bengaluru, Kolkata and Mumbai.</Text>
              )}
            </Card>

            <Card>
              <CardTitle icon={<Clock size={18} color={ob.redText} />} title="Delivery Time" />
              {group ? <Text style={styles.sub}>Group delivery {group.slotLabel}.</Text> : slotPicker}
            </Card>

            <Card>
              <CardTitle icon={<MapPin size={18} color={ob.redText} />} title="Delivery Instructions" />
              <View style={styles.wrapRow}>
                {instructionsList.map((inst) => (
                  <Chip key={inst} label={inst} active={selectedInstruction === inst} onPress={() => setSelectedInstruction(inst)} />
                ))}
              </View>
            </Card>

            <Card>
              <CardTitle icon={<Heart size={18} color={ob.redText} />} title="Tip your delivery partner" />
              <Text style={styles.sub}>100% goes directly to your delivery partner. Custom tip is capped at ₹200.</Text>
              <View style={styles.wrapRow}>
                {tipsList.map((amt) => (
                  <Chip key={amt} label={rupees(amt)} active={tip === amt && !customTip} onPress={() => { haptics.buttonPress(); setCustomTip(''); setTip(amt); }} />
                ))}
                <TextInput
                  style={[styles.input, styles.tipInput]}
                  value={customTip}
                  onChangeText={(v) => {
                    const digits = v.replace(/[^0-9]/g, '');
                    const n = Math.min(200, parseInt(digits || '0', 10));
                    setCustomTip(digits ? String(n) : '');
                    setTip(digits ? n : 0);
                  }}
                  placeholder="Custom"
                  placeholderTextColor={ob.muted}
                  keyboardType="number-pad"
                  maxLength={3}
                  accessibilityLabel="Custom tip amount"
                />
              </View>
            </Card>
          </>
        )}

        {step === 'payment' && (
          <>
            {walletBalance > 0 && (
              <Card>
                <CardTitle icon={<WalletIcon size={18} color={ob.redText} />} title="BrisketBox Wallet" />
                <Chip
                  label={useWallet ? `✓ Using ${rupees(walletUsed)} of your ${rupees(walletBalance)} balance` : `Use wallet balance ${rupees(walletBalance)}`}
                  active={useWallet}
                  onPress={() => setUseWallet(!useWallet)}
                />
              </Card>
            )}
            <Card>
              <CardTitle icon={<CreditCard size={18} color={ob.redText} />} title="Payment Method" />
              {([
                ['cod', 'Cash on Delivery', 'Pay the rider when your order arrives', Banknote],
                ['online', 'Pay Online', 'Card, UPI or net banking via Razorpay', CreditCard],
              ] as const).map(([key, title, sub, Icon]) => (
                <Pressable
                  key={key}
                  style={[styles.pay, paymentMethod === key && styles.payOn]}
                  onPress={() => setPaymentMethod(key)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: paymentMethod === key }}
                >
                  <Icon size={20} color={ob.redText} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.savedTitle}>{title}</Text>
                    <Text style={styles.sub}>{sub}</Text>
                  </View>
                  <View style={[styles.radio, paymentMethod === key && styles.radioOn]} />
                </Pressable>
              ))}
            </Card>
            <Card>
              <CardTitle icon={<MapPin size={18} color={ob.redText} />} title="Delivering to" />
              <Text style={styles.sub}>{address}, {city} {pincode}</Text>
              <Text style={styles.sub}>{slotSummary}</Text>
            </Card>
            <PriceSummary bill={bill} checking={checking} />
          </>
        )}
      </ScrollView>

      <View style={styles.bar}>
        {!!orderError && <Text style={styles.error} accessibilityLiveRegion="assertive">{orderError}</Text>}
        {stockProblem && <Text style={styles.error}>Some items are over the available stock. Fix them in your cart.</Text>}
        <View style={styles.barRow}>
          <View>
            <Pulse style={styles.barTotal}>{rupees(toPay)}</Pulse>
            <Text style={styles.sub}>{totalItemCount} {totalItemCount === 1 ? 'item' : 'items'}</Text>
          </View>
          <PrimaryButton label={ctaLabel} onPress={next} loading={isPlacingOrder} disabled={stockProblem} style={{ flex: 1 }} />
        </View>
      </View>

      {paySession && (
        <RazorpayCheckout
          visible
          keyId={paySession.keyId}
          razorpayOrderId={paySession.razorpayOrderId}
          amountInPaise={paySession.amount}
          customer={paySession.customer}
          onSuccess={handlePaid}
          onDismiss={(reason) => {
            setPaySession(null);
            if (reason && !/cancelled/i.test(reason)) setOrderError(`Payment not completed. ${reason}`);
          }}
        />
      )}
    </KeyboardAvoidingView>
  );
};

const column = { width: '100%', maxWidth: ob.maxWidth, alignSelf: 'center' } as const;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ob.surface },
  content: { ...column, padding: 16, gap: 12, paddingBottom: 24 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  back: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  heading: { fontFamily: font.extrabold, fontSize: 24, color: ob.text },
  sub: { fontFamily: font.regular, fontSize: 12, lineHeight: 17, color: ob.muted },
  error: { fontFamily: font.semibold, fontSize: 12, color: ob.error },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontFamily: font.bold, fontSize: 13, color: ob.redText },
  steps: { flexDirection: 'row', backgroundColor: ob.bg, borderRadius: 14, borderWidth: 1, borderColor: ob.border, paddingVertical: 10 },
  step: { flex: 1, alignItems: 'center', gap: 4 },
  stepDot: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: ob.border, alignItems: 'center', justifyContent: 'center' },
  stepDotOn: { backgroundColor: ob.red, borderColor: ob.red },
  stepNum: { fontFamily: font.bold, fontSize: 12, color: ob.muted },
  stepLabel: { fontFamily: font.medium, fontSize: 12, color: ob.muted },
  stepLabelOn: { fontFamily: font.bold, color: ob.text },
  track: { height: 6, borderRadius: 3, backgroundColor: ob.surface, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  slotText: { flex: 1, minWidth: 0, fontFamily: font.semibold, fontSize: 13, color: ob.text },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  savedChip: { minHeight: 44, maxWidth: 220, borderWidth: 1, borderColor: ob.border, borderRadius: 12, padding: 10, gap: 2, justifyContent: 'center' },
  savedTitle: { fontFamily: font.bold, fontSize: 13, color: ob.text },
  input: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: ob.border, paddingHorizontal: 12, fontFamily: font.medium, fontSize: 16, color: ob.text, backgroundColor: ob.bg },
  half: { flex: 1, minWidth: 0 },
  tipInput: { width: 92, textAlign: 'center' },
  pay: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: ob.border, borderRadius: 12, padding: 12 },
  payOn: { borderColor: ob.red, backgroundColor: '#FDECF0' },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: ob.muted },
  radioOn: { borderWidth: 5, borderColor: ob.red },
  bar: { backgroundColor: ob.bg, borderTopWidth: 1, borderTopColor: ob.border, paddingHorizontal: 16, paddingVertical: 10, gap: 6 },
  barRow: { ...column, flexDirection: 'row', alignItems: 'center', gap: 14 },
  barTotal: { fontFamily: font.extrabold, fontSize: 19, color: ob.text },
});
