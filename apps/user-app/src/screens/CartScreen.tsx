import React, { useEffect, useMemo, useState } from 'react';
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
  // Ordering with a building group: its slot is fixed and its delivery fee applies (no express)
  const group = useActiveGroup();
  const shippingFee = group ? groupShippingFee(group, subtotal) : deliveryFee;
  const [address, setAddress] = useState<string>(user?.address || '');
  const [city, setCity] = useState<string>(user?.city || '');
  const [pincode, setPincode] = useState<string>('');
  const saved = user?.savedAddresses || [];

  // The city and pincode picked in the welcome flow fill the form, unless the person already has them
  useEffect(() => {
    let cancelled = false;
    getDeliveryLocation().then((loc) => {
      if (cancelled || !loc?.serviceable) return;
      setCity((c) => c || loc.city || '');
      setPincode((p) => p || loc.pincode);
    });
    return () => { cancelled = true; };
  }, []);

  // Fill the form from a saved address: the pincode and city are picked out of its text
  const applySaved = (text: string) => {
    const pin = text.match(/\b\d{6}\b/);
    const cityMatch = text.match(/\b(Bengaluru|Bangalore|Kolkata|Mumbai)\b/i);
    setPincode(pin ? pin[0] : '');
    if (cityMatch) setCity(cityMatch[0].toLowerCase() === 'bangalore' ? 'Bengaluru' : cityMatch[0][0].toUpperCase() + cityMatch[0].slice(1).toLowerCase());
    setAddress(text.replace(/\b\d{6}\b/, '').replace(/[,\s]+$/, '').trim());
  };
  // Start from the default saved address when one exists and nothing was typed yet (applied while rendering)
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

  // Delivery time: the server lists the slots it will take; the earliest free one is picked to start with.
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

  // Express delivery, offered when the shops and riders near the pincode can promise it
  // The answer and the customer's choice are both tied to the pincode they were for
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

  // Wallet money is used first, same as the website; what is left is paid by the chosen method.
  const [useWallet, setUseWallet] = useState(true);
  const walletBalance = Number(user?.walletBalance || 0);
  const payable = grandTotal - deliveryFee + shippingFee + expressFee;
  const walletUsed = useWallet && walletBalance > 0 ? Math.min(walletBalance, payable) : 0;
  const toPay = Math.max(0, payable - walletUsed);

  const tipsList = [0, 20, 30, 50];
  const [customTip, setCustomTip] = useState('');
  const instructionsList = ['Leave at door', 'Do not ring bell', 'Call upon arrival'];

  const handlePlaceOrder = async (tipConfirmed = false) => {
    if (items.length === 0) return;
    // Like the website: a tip above ₹100 is confirmed before ordering
    if (tip > 100 && tipConfirmed !== true) {
      Alert.alert('Confirm your tip', `Tip ₹${tip} to your delivery partner?`, [
        { text: 'Change', style: 'cancel' },
        { text: `Yes, tip ₹${tip}`, onPress: () => handlePlaceOrder(true) },
      ]);
      return;
    }

    // Orders need a real customer: the server uses the signed-in account for the name, phone and receipt.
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
      // The server works out every price itself, so only the choices go up, never totals or payment status.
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
          // The wallet covered the whole bill, so there is nothing to pay online.
          clearCart();
          await refreshUser();
          onOrderPlaced(res?.order?.id || res?.orderId);
          return;
        }
        // A development build (Expo Go) must never move real money: only Razorpay test keys are allowed there.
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

  // Razorpay reported a payment: the server checks the signature and the amount before the order counts as paid.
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
          <ShoppingBag size={42} color={theme.colors.textMuted} />
        </View>
        <Text style={styles.emptyTitle}>Your Cart is Empty</Text>
        <Text style={styles.emptySubtitle}>
          Order meat, seafood and eggs from partner butcher shops.
        </Text>
        <Pressable style={styles.shopNowBtn} onPress={onContinueShopping}>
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
            <Truck size={16} color={deliveryFee === 0 ? theme.colors.emerald : theme.colors.primary} />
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
                  backgroundColor: deliveryFee === 0 ? theme.colors.emerald : theme.colors.primary,
                },
              ]}
            />
          </View>
        </View>

        {/* Cart Items List */}
        <View style={styles.card}>
          <Text style={styles.cardHeader}>Selected Cuts ({items.length})</Text>
          {items.map((it, idx) => {
            const img = assetUrl(it.product.imageUrl || it.product.image) || 'https://images.unsplash.com/photo-1604503468506-a8da13d82791?auto=format&fit=crop&w=400&q=80';
            const price = it.unitPrice || it.product.price;
            return (
              <View
                key={`${it.product.id}-${it.selectedWeight}-${idx}`}
                style={[styles.itemRow, idx !== items.length - 1 && styles.itemRowBorder]}
              >
                <Image source={{ uri: img }} style={styles.itemImage} resizeMode="cover" />
                <View style={styles.itemDetails}>
                  <Text style={styles.itemName} numberOfLines={1}>
                    {it.product.name}
                  </Text>
                  <Text style={styles.itemWeight}>
                    {it.selectedWeight} • {it.selectedCutStyle}
                  </Text>
                  <Text style={styles.itemPrice}>₹{price * it.quantity}</Text>
                </View>

                {/* Stepper */}
                <View style={styles.stepperContainer}>
                  <Pressable
                    style={styles.stepperBtn}
                    onPress={() => { updateQuantity(it.product.id, it.selectedWeight || '', -1); haptics.buttonPress(); }}
                  >
                    {it.quantity === 1 ? (
                      <Trash2 size={13} color={theme.colors.danger} />
                    ) : (
                      <Minus size={13} color={theme.colors.primary} strokeWidth={2.5} />
                    )}
                  </Pressable>
                  <Text style={styles.stepperQty}>{it.quantity}</Text>
                  <Pressable
                    style={styles.stepperBtn}
                    onPress={() => { updateQuantity(it.product.id, it.selectedWeight || '', 1); haptics.buttonPress(); }}
                  >
                    <Plus size={13} color={theme.colors.primary} strokeWidth={2.5} />
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>

        {/* 1-Click Coupons */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Tag size={16} color={theme.colors.navy} />
            <Text style={styles.cardHeader}>Offers & Coupons</Text>
          </View>
          <View style={styles.couponRow}>
            {coupons.length === 0 && <Text style={styles.tipSubtext}>No offers right now.</Text>}
            {coupons.map((c) => {
              const active = appliedCoupon === c.code;
              const eligible = subtotal >= c.minOrderValue;
              return (
                <Pressable
                  key={c.code}
                  style={[styles.couponChip, active && styles.couponChipActive, !eligible && !active && { opacity: 0.5 }]}
                  onPress={() => {
                    haptics.buttonPress();
                    if (active) removeCoupon();
                    else if (!applyCoupon(c.code)) Alert.alert('Offer not available yet', c.description);
                  }}
                >
                  <Text style={[styles.couponText, active && styles.couponTextActive]}>{c.code}: {c.description}</Text>
                  {active && <CheckCircle2 size={14} color="#ffffff" />}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Delivery Partner Tip */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Heart size={16} color={theme.colors.primary} />
            <Text style={styles.cardHeader}>Tip your delivery partner</Text>
          </View>
          <Text style={styles.tipSubtext}>100% of the tip goes directly to your delivery partner.</Text>
          <View style={styles.tipRow}>
            {tipsList.map((amt) => {
              const active = tip === amt && !customTip;
              return (
                <Pressable
                  key={amt}
                  style={[styles.tipChip, active && styles.tipChipActive]}
                  onPress={() => { haptics.buttonPress(); setCustomTip(''); setTip(amt); }}
                >
                  <Text style={[styles.tipChipText, active && styles.tipChipTextActive]}>₹{amt}</Text>
                </Pressable>
              );
            })}
            <TextInput
              style={[styles.tipChip, styles.tipCustom, !!customTip && styles.tipChipActive, !!customTip && styles.tipChipTextActive]}
              value={customTip}
              onChangeText={(v) => {
                const digits = v.replace(/[^0-9]/g, '');
                const n = Math.min(200, parseInt(digits || '0', 10));
                setCustomTip(digits ? String(n) : '');
                setTip(digits ? n : 0);
              }}
              placeholder="Custom"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="number-pad"
              maxLength={3}
            />
          </View>
        </View>

        {/* Delivery Instructions */}
        <View style={styles.card}>
          <Text style={styles.cardHeader}>Delivery Instructions</Text>
          <View style={styles.instructionRow}>
            {instructionsList.map((inst) => {
              const active = selectedInstruction === inst;
              return (
                <Pressable
                  key={inst}
                  style={[styles.instructionChip, active && styles.instructionChipActive]}
                  onPress={() => setSelectedInstruction(inst)}
                >
                  <Text
                    style={[
                      styles.instructionText,
                      active && styles.instructionTextActive,
                    ]}
                  >
                    {inst}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Delivery time */}
        {group && (
          <View style={styles.card}>
            <Text style={styles.cardHeader}>Ordering with {group.building}</Text>
            <Text style={styles.tipSubtext}>Delivery {group.slotLabel}. Group delivery fee: {shippingFee === 0 ? 'FREE' : `₹${shippingFee}`}.</Text>
            <Pressable onPress={() => clearActiveGroup()} style={{ marginTop: 8 }}>
              <Text style={{ color: theme.colors.primary, fontWeight: '800', fontSize: 13 }}>Leave this group</Text>
            </Pressable>
          </View>
        )}

        {!group && (slots.length > 0 || express?.available) && (
          <View style={styles.card}>
            <Text style={styles.cardHeader}>Delivery time</Text>
            {express?.available && (
              <View style={[styles.instructionRow, { marginTop: 8 }]}>
                <Pressable style={[styles.instructionChip, isExpress && styles.instructionChipActive]} onPress={() => setMode('express')}>
                  <Text style={[styles.instructionText, isExpress && styles.instructionTextActive]}>Express · {express.minutes} min · +₹{express.fee}</Text>
                </Pressable>
                <Pressable style={[styles.instructionChip, !isExpress && styles.instructionChipActive]} onPress={() => setMode('scheduled')}>
                  <Text style={[styles.instructionText, !isExpress && styles.instructionTextActive]}>Scheduled</Text>
                </Pressable>
              </View>
            )}
            {!isExpress && (<>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 8 }}>
              {days.map((d) => (
                <Pressable key={d} style={[styles.instructionChip, slotDay === d && styles.instructionChipActive]} onPress={() => { setSlotDay(d); const f = slots.find((x) => dayOf(x) === d); if (f) setSlotId(f.id); }}>
                  <Text style={[styles.instructionText, slotDay === d && styles.instructionTextActive]}>{d}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={[styles.instructionRow, { marginTop: 8 }]}>
              {slotsForDay.map((x) => (
                <Pressable key={x.id} style={[styles.instructionChip, slotId === x.id && styles.instructionChipActive]} onPress={() => setSlotId(x.id)}>
                  <Text style={[styles.instructionText, slotId === x.id && styles.instructionTextActive]}>{x.label.replace(/^[^,]+,\s*/, '')}</Text>
                </Pressable>
              ))}
            </View>
            {chosenSlot?.isPreorder && <Text style={styles.tipSubtext}>This is a pre-order: the shop cuts it fresh on the delivery day.</Text>}
            </>)}
            {isExpress && <Text style={styles.tipSubtext}>We aim to deliver within {express?.minutes} minutes of confirming your order.</Text>}
          </View>
        )}

        {/* Wallet */}
        {walletBalance > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardHeader}>BrisketBox Wallet</Text>
            <Pressable style={[styles.couponChip, useWallet && styles.couponChipActive, { marginTop: 8 }]} onPress={() => setUseWallet(!useWallet)}>
              <Text style={[styles.couponText, useWallet && styles.couponTextActive]}>
                {useWallet ? `Using ₹${walletUsed} from your wallet (balance ₹${walletBalance})` : `Use wallet balance ₹${walletBalance}`}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Delivery address */}
        <View style={styles.card}>
          <Text style={styles.cardHeader}>Delivery address</Text>
          {saved.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {saved.map((a) => (
                <Pressable key={a.id} style={styles.savedChip} onPress={() => applySaved(a.text)}>
                  <Text style={styles.savedChipText}>{a.type[0].toUpperCase() + a.type.slice(1)}{a.isDefault ? ' · Default' : ''}</Text>
                  <Text style={styles.savedChipSub} numberOfLines={1}>{a.text}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
          <TextInput style={styles.input} value={address} onChangeText={setAddress} placeholder="Flat, building and street" placeholderTextColor={theme.colors.textMuted} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput style={[styles.input, { flex: 1 }]} value={city} onChangeText={setCity} placeholder="City" placeholderTextColor={theme.colors.textMuted} />
            <TextInput style={[styles.input, { flex: 1 }]} value={pincode} onChangeText={setPincode} placeholder="Pincode" keyboardType="number-pad" maxLength={6} placeholderTextColor={theme.colors.textMuted} />
          </View>
          <Text style={styles.tipSubtext}>We deliver in Bengaluru, Kolkata and Mumbai.</Text>
        </View>

        {/* Payment method */}
        <View style={styles.card}>
          <Text style={styles.cardHeader}>Payment</Text>
          <View style={{ gap: 8, marginTop: 8 }}>
            {([['cod', 'Cash on delivery', 'Pay the rider when your order arrives'], ['online', 'Pay online', 'Card, UPI or net banking through Razorpay']] as const).map(([key, title, sub]) => (
              <Pressable key={key} style={[styles.couponChip, paymentMethod === key && styles.couponChipActive, { alignItems: 'flex-start', flexDirection: 'column', gap: 2 }]} onPress={() => setPaymentMethod(key)}>
                <Text style={[styles.couponText, paymentMethod === key && styles.couponTextActive, { fontSize: 14 }]}>{title}</Text>
                <Text style={[styles.tipSubtext, paymentMethod === key && { color: '#ffffff' }]}>{sub}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Bill Breakdown */}
        <View style={styles.card}>
          <Text style={styles.cardHeader}>Bill Details</Text>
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
              <Text style={styles.billLabel}>Express delivery</Text>
              <Text style={styles.billValue}>₹{expressFee}</Text>
            </View>
          )}
          {walletUsed > 0 && (
            <View style={styles.billRow}>
              <Text style={[styles.billLabel, styles.discountLabel]}>Paid from wallet</Text>
              <Text style={[styles.billValue, styles.discountValue]}>- ₹{walletUsed}</Text>
            </View>
          )}
          <View style={[styles.billRow, styles.grandTotalRow]}>
            <View>
              <Text style={styles.grandTotalLabel}>To Pay</Text>
              <Text style={styles.inclTaxesText}>{toPay === 0 ? 'Fully paid from wallet' : paymentMethod === 'online' ? 'Pay online' : 'Pay cash on delivery'}</Text>
            </View>
            <Text style={styles.grandTotalValue}>₹{toPay}</Text>
          </View>
        </View>
      </ScrollView>

      {/* Sticky Bottom Checkout Action */}
      <View style={styles.checkoutBar}>
        <View style={styles.checkoutLeft}>
          <Text style={styles.checkoutTotalLabel}>{walletUsed > 0 ? 'To pay' : 'Grand Total'}</Text>
          <Text style={styles.checkoutTotalAmount}>₹{toPay}</Text>
        </View>
        <Pressable
          style={[styles.checkoutBtn, isPlacingOrder && styles.checkoutBtnDisabled]}
          onPress={() => { haptics.buttonPressHeavy(); handlePlaceOrder(); }}
          disabled={isPlacingOrder}
        >
          {isPlacingOrder ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <>
              <Text style={styles.checkoutBtnText}>Place order</Text>
              <ArrowRight size={18} color="#ffffff" strokeWidth={2.5} />
            </>
          )}
        </Pressable>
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
    padding: theme.spacing.lg,
    paddingBottom: 110,
    gap: theme.spacing.md,
  },
  progressCard: {
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.md,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  progressText: {
    fontSize: 12,
    fontWeight: theme.typography.weightSemi,
    color: theme.colors.navy,
    flex: 1,
  },
  progressBarTrack: {
    height: 6,
    backgroundColor: theme.colors.surfaceSubtle,
    borderRadius: theme.radius.full,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: theme.radius.full,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadow.card,
  },
  cardHeader: {
    fontSize: 14,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
    marginBottom: 10,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  itemRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  itemImage: {
    width: 50,
    height: 50,
    borderRadius: theme.radius.md,
    marginRight: 12,
  },
  itemDetails: {
    flex: 1,
  },
  itemName: {
    fontSize: 14,
    fontWeight: theme.typography.weightSemi,
    color: theme.colors.navy,
  },
  itemWeight: {
    fontSize: 12,
    color: theme.colors.textMuted,
    marginVertical: 2,
  },
  itemPrice: {
    fontSize: 13,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primaryLight,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  stepperBtn: {
    padding: 6,
  },
  stepperQty: {
    paddingHorizontal: 8,
    fontSize: 13,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.primary,
  },
  depositCard: {
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
  },
  depositTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  depositShield: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  depositContent: {
    flex: 1,
  },
  depositTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  depositTitle: {
    fontSize: 13,
    fontWeight: theme.typography.weightBold,
    color: '#0369a1',
  },
  safeTag: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: theme.radius.sm,
  },
  safeTagText: {
    color: '#15803d',
    fontSize: 9,
    fontWeight: theme.typography.weightBold,
  },
  depositDesc: {
    fontSize: 11,
    color: '#0284c7',
    lineHeight: 16,
  },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
    fontSize: 14,
    color: theme.colors.navy,
    backgroundColor: theme.colors.surface,
  },
  couponRow: {
    gap: 8,
  },
  couponChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  couponChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  couponText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: theme.typography.weightSemi,
    color: theme.colors.navy,
  },
  couponTextActive: {
    color: '#ffffff',
  },
  tipSubtext: {
    fontSize: 11,
    color: theme.colors.textMuted,
    marginBottom: 8,
  },
  tipRow: {
    flexDirection: 'row',
    gap: 10,
  },
  tipChip: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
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
    fontWeight: theme.typography.weightBold,
    color: theme.colors.textSecondary,
  },
  tipChipTextActive: {
    color: theme.colors.primary,
  },
  instructionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  instructionChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  instructionChipActive: {
    backgroundColor: theme.colors.primaryLight,
    borderColor: theme.colors.primary,
  },
  instructionText: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    fontWeight: theme.typography.weightMedium,
  },
  instructionTextActive: {
    color: theme.colors.primary,
    fontWeight: theme.typography.weightBold,
  },
  billRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  billLabel: {
    fontSize: 13,
    color: theme.colors.textSecondary,
  },
  refundableHint: {
    fontSize: 11,
    color: theme.colors.emerald,
    fontWeight: theme.typography.weightSemi,
  },
  billValue: {
    fontSize: 13,
    fontWeight: theme.typography.weightSemi,
    color: theme.colors.navy,
  },
  freeValue: {
    color: theme.colors.emerald,
    fontWeight: theme.typography.weightBold,
  },
  discountLabel: {
    color: theme.colors.emerald,
  },
  discountValue: {
    color: theme.colors.emerald,
    fontWeight: theme.typography.weightBold,
  },
  grandTotalRow: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    alignItems: 'baseline',
  },
  grandTotalLabel: {
    fontSize: 15,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
  },
  inclTaxesText: {
    fontSize: 10,
    color: theme.colors.textMuted,
  },
  grandTotalValue: {
    fontSize: 20,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.primary,
  },
  checkoutBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...theme.shadow.floating,
  },
  checkoutLeft: {},
  checkoutTotalLabel: {
    fontSize: 11,
    color: theme.colors.textMuted,
  },
  checkoutTotalAmount: {
    fontSize: 18,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
  },
  checkoutBtn: {
    backgroundColor: theme.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: theme.radius.lg,
  },
  checkoutBtnDisabled: {
    opacity: 0.7,
  },
  checkoutBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: theme.typography.weightBold,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.xxl,
    backgroundColor: theme.colors.bg,
  },
  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: theme.colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  savedChip: { maxWidth: 220, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceSubtle },
  savedChipText: { fontSize: 12, fontWeight: '800', color: theme.colors.navy },
  savedChipSub: { fontSize: 11, color: theme.colors.textSecondary, marginTop: 1 },
  tipCustom: { minWidth: 76, textAlign: 'center', fontSize: 14, fontWeight: '800', color: theme.colors.navy, paddingVertical: 0 },
  emptyTitle: {
    fontSize: 18,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: theme.colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  shopNowBtn: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: theme.radius.md,
  },
  shopNowText: {
    color: '#ffffff',
    fontWeight: theme.typography.weightBold,
    fontSize: 13,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
