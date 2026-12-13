import React, { useEffect, useMemo, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Image,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Easing,
} from 'react-native';
import {
  Trash2,
  Plus,
  Minus,
  Tag,
  CheckCircle2,
  Truck,
  ShoppingBag,
  ArrowRight,
  Heart,
  MapPin,
  CreditCard,
  Wallet as WalletIcon,
  Clock,
  Sparkles,
} from 'lucide-react-native';
import { theme } from '../theme';
import { assetUrl } from '../config';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { api, type DeliverySlot } from '../services/api';
import { getDeliveryLocation } from '../services/deliveryLocation';
import { useActiveGroup, clearActiveGroup, groupShippingFee } from '../services/group';
import { RazorpayCheckout, RazorpayResult, isTestKey } from '../components/RazorpayCheckout';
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
    clearCart,
    subtotal,
    deliveryFee,
    discount,
    tip,
    grandTotal,
    coupons,
    appliedCoupon,
    applyCoupon,
    removeCoupon,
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
    return () => { cancelled = true; };
  }, []);

  const applySaved = (text: string) => {
    const pin = text.match(/\b\d{6}\b/);
    const cityMatch = text.match(/\b(Bengaluru|Bangalore|Kolkata|Mumbai)\b/i);
    setPincode(pin ? pin[0] : '');
    if (cityMatch) setCity(cityMatch[0].toLowerCase() === 'bangalore' ? 'Bengaluru' : cityMatch[0][0].toUpperCase() + cityMatch[0].slice(1).toLowerCase());
    setAddress(text.replace(/\b\d{6}\b/, '').replace(/[,\s]+$/, '').trim());
  };

  const [defaultFrom, setDefaultFrom] = useState<unknown>(null);
  if (user?.savedAddresses && user.savedAddresses !== defaultFrom) {
    setDefaultFrom(user.savedAddresses);
    const def = user.savedAddresses.find((a) => a.isDefault);
    if (def && !address.trim()) applySaved(def.text);
  }

  const [selectedInstruction, setSelectedInstruction] = useState<string>('Leave at door');
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'online'>('cod');
  const [paySession, setPaySession] = useState<{ keyId: string; razorpayOrderId: string; amount: number; orderId: string; customer: any } | null>(null);

  const [slots, setSlots] = useState<DeliverySlot[]>([]);
  const [slotId, setSlotId] = useState('');
  const [slotDay, setSlotDay] = useState('');
  useEffect(() => {
    api.getDeliverySlots()
      .then((d) => {
        const open = (d?.slots || []).filter((x) => !x.isFull && !x.isPastCutoff);
        setSlots(open);
        const first = d?.nextAvailableSlot || open[0];
        if (first) { setSlotId(first.id); setSlotDay(first.dayLabel || (first.isToday ? 'Today' : 'Tomorrow')); }
      })
      .catch(() => {});
  }, []);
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

  const [useWallet, setUseWallet] = useState(true);
  const walletBalance = Number(user?.walletBalance || 0);
  const payable = grandTotal - deliveryFee + shippingFee + expressFee;
  const walletUsed = useWallet && walletBalance > 0 ? Math.min(walletBalance, payable) : 0;
  const toPay = Math.max(0, payable - walletUsed);

  const tipsList = [0, 20, 30, 50];
  const [customTip, setCustomTip] = useState('');
  const instructionsList = ['Leave at door', 'Do not ring bell', 'Call upon arrival'];

  // Simple fade-in animation for checkout bar
  const [showCheckoutBar, setShowCheckoutBar] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShowCheckoutBar(true), 300);
    return () => clearTimeout(timer);
  }, []);

  const handlePlaceOrder = async (tipConfirmed = false) => {
    if (items.length === 0) return;
    if (tip > 100 && tipConfirmed !== true) {
      Alert.alert('Confirm your tip', `Tip ₹${tip} to your delivery partner?`, [
        { text: 'Change', style: 'cancel' },
        { text: `Yes, tip ₹${tip}`, onPress: () => handlePlaceOrder(true) },
      ]);
      return;
    }
    if (!user) {
      Alert.alert('Sign in to order', 'Please sign in or create an account to place your order.');
      onRequireLogin();
      return;
    }
    if (address.trim().length < 6 || !city.trim() || !/^[0-9]{6}$/.test(pincode.trim())) {
      Alert.alert('Delivery address', 'Please enter your street address, city and 6-digit pincode.');
      return;
    }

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
        couponCode: appliedCoupon,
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
          Alert.alert('Test builds cannot take live payments', 'The server is using live payment keys. Choose cash on delivery, or switch the server to Razorpay test keys.');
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
      Alert.alert('Could not place the order', err.message || 'Unable to place order. Please try again.');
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
      Alert.alert('Payment could not be confirmed', (err.message || 'Please contact support') + '. If money was taken it will be refunded.');
    } finally {
      setIsPlacingOrder(false);
    }
  };

  if (items.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIconCircle}>
          <ShoppingBag size={48} color={theme.colors.textTertiary} />
        </View>
        <Text style={styles.emptyTitle}>Your Cart is Empty</Text>
        <Text style={styles.emptySubtitle}>
          Order fresh meat, seafood and eggs from partner butcher shops.
        </Text>
        <Pressable style={styles.shopNowBtn} onPress={onContinueShopping}>
          <ShoppingBag size={16} color={theme.colors.textOnPrimary} strokeWidth={2.5} />
          <Text style={styles.shopNowText}>Explore Cuts</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {/* Free Delivery Milestone Progress */}
        <View style={styles.progressCard}>
          <View style={styles.progressRow}>
            <View style={[styles.progressIcon, { backgroundColor: deliveryFee === 0 ? theme.colors.successLight : theme.colors.primaryLight }]}>
              <Truck size={18} color={deliveryFee === 0 ? theme.colors.success : theme.colors.primary} strokeWidth={2.5} />
            </View>
            <Text style={styles.progressText}>
              {deliveryFee === 0
                ? 'You have unlocked FREE delivery.'
                : `Add ₹${amountNeededForFreeDelivery} more for FREE Delivery`}
            </Text>
          </View>
          <View style={styles.progressBarTrack}>
            <View
              style={[
                styles.progressBarFill,
                {
                  width: `${Math.round(freeDeliveryProgress * 100)}%`,
                  backgroundColor: deliveryFee === 0 ? theme.colors.success : theme.colors.primary,
                },
              ]}
            />
          </View>
        </View>

        {/* Cart Items */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <ShoppingBag size={18} color={theme.colors.primary} strokeWidth={2.5} />
            <Text style={styles.cardHeader}>Selected Cuts ({items.length})</Text>
          </View>
          {items.map((it, idx) => {
            const img = assetUrl(it.product.imageUrl || it.product.image);
            const price = it.unitPrice || it.product.price;
            return (
              <View key={`${it.product.id}-${it.selectedWeight}-${idx}`} style={[styles.itemRow, idx !== items.length - 1 && styles.itemRowBorder]}>
                <Image source={{ uri: img }} style={styles.itemImage} resizeMode="cover" />
                <View style={styles.itemDetails}>
                  <Text style={styles.itemName} numberOfLines={1}>{it.product.name}</Text>
                  <View style={styles.itemMetaRow}>
                    <Text style={styles.itemMeta}>{it.selectedWeight}</Text>
                    <View style={styles.metaDot} />
                    <Text style={styles.itemMeta}>{it.selectedCutStyle}</Text>
                  </View>
                  <Text style={styles.itemPrice}>₹{price * it.quantity}</Text>
                </View>

                {/* Premium Stepper */}
                <View style={styles.stepperContainer}>
                  <Pressable
                    style={styles.stepperBtn}
                    onPress={() => { updateQuantity(it.product.id, it.selectedWeight || '', -1); haptics.buttonPress(); }}
                    hitSlop={8}
                  >
                    {it.quantity === 1 ? (
                      <Trash2 size={16} color={theme.colors.danger} strokeWidth={2.5} />
                    ) : (
                      <Minus size={16} color={theme.colors.primary} strokeWidth={2.5} />
                    )}
                  </Pressable>
                  <Text style={styles.stepperQty}>{it.quantity}</Text>
                  <Pressable
                    style={styles.stepperBtn}
                    onPress={() => { updateQuantity(it.product.id, it.selectedWeight || '', 1); haptics.buttonPress(); }}
                    hitSlop={8}
                  >
                    <Plus size={16} color={theme.colors.primary} strokeWidth={2.5} />
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>

        {/* 1-Click Coupons */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Tag size={18} color={theme.colors.primary} strokeWidth={2.5} />
            <Text style={styles.cardHeader}>Offers &amp; Coupons</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.couponRow}>
            {coupons.length === 0 ? (
              <Text style={styles.tipSubtext}>No offers available right now.</Text>
            ) : (
              coupons.map((c) => {
                const active = appliedCoupon === c.code;
                const eligible = subtotal >= c.minOrderValue;
                return (
                  <Pressable
                    key={c.code}
                    style={[styles.couponChip, active && styles.couponChipActive, !eligible && !active && styles.couponChipDisabled]}
                    onPress={() => {
                      haptics.buttonPress();
                      if (active) removeCoupon();
                      else if (!applyCoupon(c.code)) Alert.alert('Offer not available yet', c.description);
                    }}
                    disabled={!eligible && !active}
                    hitSlop={8}
                  >
                    <Text style={[styles.couponText, active && styles.couponTextActive]}>
                      {c.code}: {c.description}
                    </Text>
                    {active && <View style={styles.checkCircle}><CheckCircle2 size={16} color="#ffffff" strokeWidth={2.5} /></View>}
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>

        {/* Tip */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Heart size={18} color={theme.colors.primary} strokeWidth={2.5} />
            <Text style={styles.cardHeader}>Tip your delivery partner</Text>
          </View>
          <Text style={styles.tipSubtext}>100% goes directly to your delivery partner.</Text>
          <View style={styles.tipRow}>
            {tipsList.map((amt) => {
              const active = tip === amt && !customTip;
              return (
                <Pressable
                  key={amt}
                  style={[styles.tipChip, active && styles.tipChipActive]}
                  onPress={() => { haptics.buttonPress(); setCustomTip(''); setTip(amt); }}
                  hitSlop={8}
                >
                  <Text style={[styles.tipChipText, active && styles.tipChipTextActive]}>₹{amt}</Text>
                </Pressable>
              );
            })}
            <TextInput
              style={[
                styles.tipChip,
                styles.tipCustom,
                !!customTip && styles.tipChipActive,
                { textAlign: 'center' },
              ]}
              value={customTip}
              onChangeText={(v) => {
                const digits = v.replace(/[^0-9]/g, '');
                const n = Math.min(200, parseInt(digits || '0', 10));
                setCustomTip(digits ? String(n) : '');
                setTip(digits ? n : 0);
              }}
              placeholder="Custom"
              placeholderTextColor={theme.colors.textTertiary}
              keyboardType="number-pad"
              maxLength={3}
            />
          </View>
        </View>

        {/* Delivery Instructions */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <MapPin size={18} color={theme.colors.primary} strokeWidth={2.5} />
            <Text style={styles.cardHeader}>Delivery Instructions</Text>
          </View>
          <View style={styles.instructionRow}>
            {instructionsList.map((inst) => {
              const active = selectedInstruction === inst;
              return (
                <Pressable
                  key={inst}
                  style={[styles.instructionChip, active && styles.instructionChipActive]}
                  onPress={() => setSelectedInstruction(inst)}
                  hitSlop={8}
                >
                  <Text style={[styles.instructionText, active && styles.instructionTextActive]}>{inst}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Delivery Time */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Clock size={18} color={theme.colors.primary} strokeWidth={2.5} />
            <Text style={styles.cardHeader}>{group ? `Group Order: ${group.building}` : 'Delivery Time'}</Text>
          </View>
          {group ? (
            <>
              <Text style={styles.tipSubtext}>Delivery {group.slotLabel}. Group fee: {shippingFee === 0 ? 'FREE' : `₹${shippingFee}`}.</Text>
              <Pressable onPress={() => clearActiveGroup()} style={{ marginTop: 8 }} hitSlop={8}>
                <Text style={{ color: theme.colors.primary, fontWeight: '800', fontSize: 13 }}>Leave this group</Text>
              </Pressable>
            </>
          ) : (
            <>
              {express?.available && (
                <View style={[styles.instructionRow, { marginTop: 8 }]}>
                  <Pressable
                    style={[styles.instructionChip, isExpress && styles.instructionChipActive, { flex: 1 }]}
                    onPress={() => setMode('express')}
                    hitSlop={8}
                  >
                    <Text style={[styles.instructionText, isExpress && styles.instructionTextActive]}>Express · {express.minutes} min · +₹{express.fee}</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.instructionChip, !isExpress && styles.instructionChipActive, { flex: 1 }]}
                    onPress={() => setMode('scheduled')}
                    hitSlop={8}
                  >
                    <Text style={[styles.instructionText, !isExpress && styles.instructionTextActive]}>Scheduled</Text>
                  </Pressable>
                </View>
              )}
              {!isExpress && (
                <>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 8 }}>
                    {days.map((d) => (
                      <Pressable
                        key={d}
                        style={[styles.instructionChip, slotDay === d && styles.instructionChipActive]}
                        onPress={() => { setSlotDay(d); const f = slots.find((x) => dayOf(x) === d); if (f) setSlotId(f.id); }}
                        hitSlop={8}
                      >
                        <Text style={[styles.instructionText, slotDay === d && styles.instructionTextActive]}>{d}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                  <View style={[styles.instructionRow, { marginTop: 8 }]}>
                    {slotsForDay.map((x) => (
                      <Pressable
                        key={x.id}
                        style={[styles.instructionChip, slotId === x.id && styles.instructionChipActive]}
                        onPress={() => setSlotId(x.id)}
                        hitSlop={8}
                      >
                        <Text style={[styles.instructionText, slotId === x.id && styles.instructionTextActive]}>{x.label.replace(/^[^,]+,\s*/, '')}</Text>
                      </Pressable>
                    ))}
                  </View>
                  {chosenSlot?.isPreorder && <Text style={styles.tipSubtext}>This is a pre-order: the shop cuts it fresh on the delivery day.</Text>}
                </>
              )}
              {isExpress && <Text style={styles.tipSubtext}>We aim to deliver within {express?.minutes} minutes of confirming your order.</Text>}
            </>
          )}
        </View>

        {/* Wallet */}
        {walletBalance > 0 && (
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <WalletIcon size={18} color={theme.colors.primary} strokeWidth={2.5} />
              <Text style={styles.cardHeader}>BrisketBox Wallet</Text>
            </View>
            <Pressable
              style={[styles.walletToggle, useWallet && styles.walletToggleActive]}
              onPress={() => setUseWallet(!useWallet)}
              hitSlop={8}
            >
              <Text style={[styles.walletToggleText, useWallet && styles.walletToggleTextActive]}>
                {useWallet ? `Using ₹${walletUsed} from wallet (balance ₹${walletBalance})` : `Use wallet balance ₹${walletBalance}`}
              </Text>
              <View style={[styles.walletArrow, { transform: [{ rotate: useWallet ? '180deg' : '0deg' }] }]}>
                <ArrowRight size={16} color={useWallet ? theme.colors.textOnPrimary : theme.colors.textTertiary} strokeWidth={2.5} />
              </View>
            </Pressable>
          </View>
        )}

        {/* Delivery Address */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <MapPin size={18} color={theme.colors.primary} strokeWidth={2.5} />
            <Text style={styles.cardHeader}>Delivery Address</Text>
          </View>
          {saved.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {saved.map((a) => (
                <Pressable
                  key={a.id}
                  style={styles.savedChip}
                  onPress={() => applySaved(a.text)}
                  hitSlop={8}
                >
                  <Text style={styles.savedChipText}>{a.type[0].toUpperCase() + a.type.slice(1)}{a.isDefault ? ' · Default' : ''}</Text>
                  <Text style={styles.savedChipSub} numberOfLines={1}>{a.text}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
          <TextInput style={styles.input} value={address} onChangeText={setAddress} placeholder="Flat, building and street" placeholderTextColor={theme.colors.textTertiary} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput style={[styles.input, { flex: 1 }]} value={city} onChangeText={setCity} placeholder="City" placeholderTextColor={theme.colors.textTertiary} />
            <TextInput style={[styles.input, { flex: 1 }]} value={pincode} onChangeText={setPincode} placeholder="Pincode" keyboardType="number-pad" maxLength={6} placeholderTextColor={theme.colors.textTertiary} />
          </View>
          <Text style={styles.tipSubtext}>We deliver in Bengaluru, Kolkata and Mumbai.</Text>
        </View>

        {/* Payment Method */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <CreditCard size={18} color={theme.colors.primary} strokeWidth={2.5} />
            <Text style={styles.cardHeader}>Payment Method</Text>
          </View>
          <View style={{ gap: 10, marginTop: 8 }}>
            {([
              ['cod', 'Cash on Delivery', 'Pay the rider when your order arrives'],
              ['online', 'Pay Online', 'Card, UPI or net banking via Razorpay'],
            ] as const).map(([key, title, sub]) => (
              <Pressable
                key={key}
                style={[
                  styles.paymentChip,
                  paymentMethod === key && styles.paymentChipActive,
                ]}
                onPress={() => setPaymentMethod(key)}
                hitSlop={8}
              >
                <View style={styles.paymentChipIcon}>
                  {key === 'cod' ? (
                    <ShoppingBag size={20} color={paymentMethod === key ? theme.colors.textOnPrimary : theme.colors.primary} strokeWidth={2.5} />
                  ) : (
                    <CreditCard size={20} color={paymentMethod === key ? theme.colors.textOnPrimary : theme.colors.primary} strokeWidth={2.5} />
                  )}
                </View>
                <View style={styles.paymentChipContent}>
                  <Text style={[styles.paymentChipTitle, paymentMethod === key && styles.paymentChipTitleActive]}>{title}</Text>
                  <Text style={[styles.paymentChipSub, paymentMethod === key && styles.paymentChipSubActive]}>{sub}</Text>
                </View>
                <View style={[styles.paymentChipRadio, paymentMethod === key && styles.paymentChipRadioActive]} />
              </Pressable>
            ))}
          </View>
        </View>

        {/* Bill Breakdown */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Sparkles size={18} color={theme.colors.primary} strokeWidth={2.5} />
            <Text style={styles.cardHeader}>Bill Details</Text>
          </View>
          <View style={styles.billSection}>
            <View style={styles.billRow}>
              <Text style={styles.billLabel}>Item Total</Text>
              <Text style={styles.billValue}>₹{subtotal}</Text>
            </View>
            <View style={styles.billRow}>
              <Text style={styles.billLabel}>Delivery Partner Fee</Text>
              <Text style={[styles.billValue, shippingFee === 0 && styles.freeValue]}>
                {shippingFee === 0 ? 'FREE' : `₹${shippingFee}`}
              </Text>
            </View>
            {discount > 0 && (
              <View style={styles.billRow}>
                <Text style={[styles.billLabel, styles.discountLabel]}>Coupon Discount ({appliedCoupon})</Text>
                <Text style={[styles.billValue, styles.discountValue]}>- ₹{discount}</Text>
              </View>
            )}
            {tip > 0 && (
              <View style={styles.billRow}>
                <Text style={styles.billLabel}>Delivery Partner Tip</Text>
                <Text style={styles.billValue}>₹{tip}</Text>
              </View>
            )}
            {expressFee > 0 && (
              <View style={styles.billRow}>
                <Text style={styles.billLabel}>Express Delivery</Text>
                <Text style={styles.billValue}>₹{expressFee}</Text>
              </View>
            )}
            {walletUsed > 0 && (
              <View style={styles.billRow}>
                <Text style={[styles.billLabel, styles.discountLabel]}>Paid from Wallet</Text>
                <Text style={[styles.billValue, styles.discountValue]}>- ₹{walletUsed}</Text>
              </View>
            )}
            <View style={[styles.billRow, styles.grandTotalRow]}>
              <View>
                <Text style={styles.grandTotalLabel}>To Pay</Text>
                <Text style={styles.inclTaxesText}>
                  {toPay === 0 ? 'Fully paid from wallet' : paymentMethod === 'online' ? 'Pay online securely' : 'Pay cash on delivery'}
                </Text>
              </View>
              <Text style={styles.grandTotalValue}>₹{toPay}</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Sticky Bottom Checkout Bar */}
      <Animated.View
        style={[
          styles.checkoutBar,
          {
            opacity: showCheckoutBar ? 1 : 0,
            transform: [{ translateY: showCheckoutBar ? 0 : 50 }],
          },
        ]}
      >
        <View style={styles.checkoutLeft}>
          <Text style={styles.checkoutTotalLabel}>{walletUsed > 0 ? 'To pay' : 'Grand Total'}</Text>
          <Text style={styles.checkoutTotalAmount}>₹{toPay}</Text>
        </View>
        <Pressable
          style={[styles.checkoutBtn, isPlacingOrder && styles.checkoutBtnDisabled]}
          onPress={() => { haptics.buttonPressHeavy(); handlePlaceOrder(); }}
          disabled={isPlacingOrder}
          hitSlop={8}
        >
          {isPlacingOrder ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <>
              <Text style={styles.checkoutBtnText}>Place Order</Text>
              <ArrowRight size={20} color="#ffffff" strokeWidth={2.5} />
            </>
          )}
        </Pressable>
      </Animated.View>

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
            if (reason && !/cancelled/i.test(reason)) Alert.alert('Payment not completed', reason);
          }}
        />
      )}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 140,
    gap: 14,
  },
  // Progress Card
  progressCard: {
    backgroundColor: theme.colors.surface,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadow.level2,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  progressIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.textPrimary,
    flex: 1,
  },
  progressBarTrack: {
    height: 6,
    backgroundColor: theme.colors.surfaceSubtle,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 999,
  },
  // Cards
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadow.level1,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  cardHeader: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.textPrimary,
    letterSpacing: -0.2,
  },
  // Items
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  itemRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  itemImage: {
    width: 60,
    height: 60,
    borderRadius: 12,
    marginRight: 14,
    backgroundColor: theme.colors.surfaceSubtle,
  },
  itemDetails: {
    flex: 1,
    minWidth: 0,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.textPrimary,
    marginBottom: 4,
  },
  itemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  itemMeta: {
    fontSize: 12,
    color: theme.colors.textTertiary,
  },
  metaDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: theme.colors.textTertiary,
  },
  itemPrice: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  // Premium Stepper
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primaryLight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    paddingHorizontal: 4,
    paddingVertical: 3,
    minWidth: 100,
    ...theme.shadow.level1,
  },
  stepperBtn: {
    padding: 8,
  },
  stepperQty: {
    paddingHorizontal: 14,
    fontSize: 15,
    fontWeight: '800',
    color: theme.colors.primary,
  },
  // Inputs
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 8,
    fontSize: 14,
    color: theme.colors.textPrimary,
    backgroundColor: theme.colors.surface,
  },
  // Coupons
  couponRow: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 4,
  },
  couponChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
    minWidth: 160,
  },
  couponChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  couponChipDisabled: {
    opacity: 0.5,
  },
  couponText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  couponTextActive: {
    color: theme.colors.textOnPrimary,
  },
  checkCircle: {
    marginLeft: 4,
  },
  // Tip
  tipSubtext: {
    fontSize: 11,
    color: theme.colors.textTertiary,
    marginBottom: 8,
    lineHeight: 16,
  },
  tipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  tipChip: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  tipChipActive: {
    backgroundColor: theme.colors.primaryLight,
    borderColor: theme.colors.primary,
  },
  tipChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textSecondary,
  },
  tipChipTextActive: {
    color: theme.colors.primary,
  },
  tipCustom: {
    minWidth: 84,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
    color: theme.colors.textPrimary,
    paddingVertical: 0,
  },
  // Instructions
  instructionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  instructionChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  instructionChipActive: {
    backgroundColor: theme.colors.primaryLight,
    borderColor: theme.colors.primary,
  },
  instructionText: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    fontWeight: '600',
  },
  instructionTextActive: {
    color: theme.colors.primary,
    fontWeight: '700',
  },
  // Bill
  billSection: {
    gap: 6,
  },
  billRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  billLabel: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    fontWeight: '500',
  },
  billValue: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.textPrimary,
  },
  freeValue: {
    color: theme.colors.success,
    fontWeight: '700',
  },
  discountLabel: {
    color: theme.colors.success,
  },
  discountValue: {
    color: theme.colors.success,
    fontWeight: '700',
  },
  grandTotalRow: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  grandTotalLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  inclTaxesText: {
    fontSize: 11,
    color: theme.colors.textTertiary,
    marginTop: 2,
  },
  grandTotalValue: {
    fontSize: 22,
    fontWeight: '800',
    color: theme.colors.primary,
    letterSpacing: -0.3,
  },
  // Checkout Bar
  checkoutBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...theme.shadow.level5,
  },
  checkoutLeft: {
    flex: 1,
  },
  checkoutTotalLabel: {
    fontSize: 11,
    color: theme.colors.textTertiary,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  checkoutTotalAmount: {
    fontSize: 20,
    fontWeight: '800',
    color: theme.colors.textPrimary,
    letterSpacing: -0.3,
    marginTop: 2,
  },
  checkoutBtn: {
    backgroundColor: theme.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 14,
    minWidth: 160,
    ...theme.shadow.primary,
  },
  checkoutBtnDisabled: {
    opacity: 0.6,
  },
  checkoutBtnText: {
    color: theme.colors.textOnPrimary,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  // Empty State
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    backgroundColor: theme.colors.bg,
  },
  emptyIconCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: theme.colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    ...theme.shadow.level1,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: theme.colors.textPrimary,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    color: theme.colors.textTertiary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
    paddingHorizontal: 24,
  },
  shopNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    ...theme.shadow.primary,
  },
  shopNowText: {
    color: theme.colors.textOnPrimary,
    fontWeight: '700',
    fontSize: 14,
  },
  // Saved Addresses
  savedChip: {
    maxWidth: 240,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSubtle,
  },
  savedChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  savedChipSub: {
    fontSize: 11,
    color: theme.colors.textTertiary,
    marginTop: 2,
  },
  // Wallet Toggle
  walletToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    padding: 14,
    backgroundColor: theme.colors.surfaceSubtle,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  walletToggleActive: {
    backgroundColor: theme.colors.primaryLight,
    borderColor: theme.colors.primary,
  },
  walletToggleText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    flex: 1,
  },
  walletToggleTextActive: {
    color: theme.colors.primary,
  },
  walletArrow: {
    marginLeft: 8,
  },
  // Payment Chip
  paymentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    backgroundColor: theme.colors.surfaceSubtle,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  paymentChipActive: {
    backgroundColor: theme.colors.primaryLight,
    borderColor: theme.colors.primary,
  },
  paymentChipIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: theme.colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentChipContent: {
    flex: 1,
    gap: 2,
  },
  paymentChipTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  paymentChipTitleActive: {
    color: theme.colors.primary,
  },
  paymentChipSub: {
    fontSize: 11,
    color: theme.colors.textTertiary,
  },
  paymentChipSubActive: {
    color: 'rgba(255,255,255,0.9)',
  },
  paymentChipRadio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentChipRadioActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primary,
  },
});