import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Check, Crown } from 'lucide-react-native';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { RazorpayCheckout, type RazorpayResult } from '../components/RazorpayCheckout';
import { Banner, Button } from '../components/account/ui';
import { api, type MembershipPlan, type MembershipPlanList, type MyMembership } from '../services/api';
import { track } from '../services/analytics';
import { useAuth } from '../context/AuthContext';
import { ob, font } from '../config/onboardingTheme';

type Billing = 'monthly' | 'yearly';
const inr = (n: number) => `₹${Number(n).toLocaleString('en-IN')}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** Membership plans and "my membership". Same rules and prices as the website: the server decides everything. */
export const MembershipScreen: React.FC<{ onRequireLogin: () => void }> = ({ onRequireLogin }) => {
  const { user } = useAuth();
  const [list, setList] = useState<MembershipPlanList | null>(null);
  const [mine, setMine] = useState<MyMembership | null>(null);
  const [billing, setBilling] = useState<Billing>('monthly');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [pay, setPay] = useState<{ keyId: string; razorpayOrderId: string; amount: number; planName: string } | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const load = useCallback(() => {
    setLoadFailed(false);
    api.getMembershipPlans().then(setList).catch(() => setLoadFailed(true));
  }, []);
  const loadMine = useCallback(() => api.getMyMembership().then(setMine).catch(() => setMine(null)), []);
  useEffect(load, [load]);
  useEffect(() => { if (user) loadMine(); else setMine(null); }, [user?.id, loadMine]);

  const plans = list?.plans || [];
  const active = mine?.active || null;
  const onSale = Boolean(list?.salesOpen && list.paymentsAvailable);
  const price = (p: MembershipPlan) => (billing === 'yearly' ? p.yearlyPrice : p.monthlyPrice);

  const start = async (plan: MembershipPlan) => {
    if (!user) return onRequireLogin();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const order = await api.startMembershipCheckout(plan.id, billing);
      setPay({ keyId: order.keyId, razorpayOrderId: order.razorpayOrderId, amount: order.amount, planName: order.planName });
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  const paid = async (r: RazorpayResult) => {
    const name = pay?.planName || 'your plan';
    setPay(null);
    try {
      await api.verifyMembershipPayment({ razorpay_order_id: r.razorpay_order_id, razorpay_payment_id: r.razorpay_payment_id, razorpay_signature: r.razorpay_signature });
      track('membership_purchase');
      await loadMine();
      setNotice(`Welcome to ${name}. Your membership is active.`);
    } catch (err: any) {
      setError(`${err.message} If money left your account, contact support and do not pay again.`);
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    setConfirmCancel(false);
    setBusy(true);
    setError('');
    try {
      await api.cancelMembership();
      await loadMine();
      setNotice('Cancelled. Your benefits stay until the end of the paid period.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const action = (plan: MembershipPlan) => {
    if (plan.monthlyPrice === 0) return <Button kind="ghost" label={active ? 'Included for everyone' : 'Current free plan'} onPress={() => {}} disabled style={styles.off} />;
    if (active && active.planId !== plan.id) return <Button kind="ghost" label="Available when your plan ends" onPress={() => {}} disabled style={styles.off} />;
    if (!onSale) return <Button kind="ghost" label="Opening soon" onPress={() => {}} disabled style={styles.off} />;
    return <Button label={active ? `Renew ${plan.name}` : `Join ${plan.name}`} onPress={() => start(plan)} busy={busy} />;
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: ob.surface }} contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <Crown size={28} color="#C9B18A" />
        <Text style={styles.heroTitle} accessibilityRole="header">Freshness deserves membership.</Text>
        <Text style={styles.heroSub}>More freshness. More convenience. More reasons to enjoy what you love.</Text>
      </View>

      {!!notice && <Banner tone="ok" text={notice} />}
      {!!error && <Banner tone="error" text={error} />}

      {active && (
        <View style={styles.card}>
          <Text style={styles.pill}>{active.cancelledAt ? 'Cancelled, still usable' : 'Active'}</Text>
          <Text style={styles.planName}>{active.planName}</Text>
          <Text style={styles.sub}>{active.billing === 'yearly' ? 'Yearly' : 'Monthly'} · valid until {day(active.expiresAt)}</Text>
          {typeof active.freeDeliveriesLeft === 'number' && <Text style={styles.sub}>{active.freeDeliveriesLeft} free deliveries left this month</Text>}
          {!active.cancelledAt && <Button kind="ghost" label="Cancel membership" onPress={() => setConfirmCancel(true)} busy={busy} />}
        </View>
      )}

      <View style={styles.toggle} accessibilityRole="radiogroup" accessibilityLabel="Billing period">
        {(['monthly', 'yearly'] as const).map((b) => (
          <Pressable key={b} style={[styles.toggleBtn, billing === b && styles.toggleOn]} onPress={() => setBilling(b)} accessibilityRole="radio" accessibilityState={{ checked: billing === b }}>
            <Text style={[styles.toggleText, billing === b && { color: '#ffffff' }]}>{b === 'monthly' ? 'Monthly' : 'Yearly'}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.sub}>
        {billing === 'yearly' ? 'Paying yearly: one payment covers 12 months.' : 'Paying monthly: one payment covers one month.'} Nothing renews automatically.
      </Text>

      {!list && !loadFailed && <ActivityIndicator color={ob.red} style={{ marginTop: 24 }} />}
      {loadFailed && !list && (
        <View style={{ gap: 8 }}>
          <Banner tone="error" text="Could not load the plans. Check your connection." />
          <Button label="Try again" onPress={load} />
        </View>
      )}
      {list && !onSale && <Text style={styles.soon}>Paid memberships are not on sale yet. These are our proposed plans.</Text>}

      {plans.map((plan) => {
        const saved = plan.monthlyPrice * 12 - plan.yearlyPrice;
        return (
          <View key={plan.id} style={[styles.card, plan.popular && styles.popular]}>
            {plan.popular && <Text style={styles.flag}>Most popular</Text>}
            <Text style={styles.planName}>{plan.name}</Text>
            <Text style={styles.sub}>{plan.description}</Text>
            <Text style={styles.price}>
              {plan.monthlyPrice === 0 ? 'Free' : inr(price(plan))}
              {plan.monthlyPrice > 0 && <Text style={styles.per}> a {billing === 'yearly' ? 'year' : 'month'}</Text>}
            </Text>
            {plan.monthlyPrice > 0 && saved > 0 && <Text style={styles.save}>{billing === 'yearly' ? `You save ${inr(saved)} a year` : `Yearly saves ${inr(saved)}`}</Text>}
            <View style={{ gap: 6 }}>
              {plan.benefits.map((b) => (
                <View key={b} style={styles.benefit}>
                  <Check size={16} color={ob.ok} />
                  <Text style={styles.benefitText}>{b}</Text>
                </View>
              ))}
            </View>
            {action(plan)}
          </View>
        );
      })}

      <ConfirmDialog
        visible={confirmCancel}
        title="Cancel your membership?"
        message="Your benefits stay until the end of the period you paid for. You will not be charged again."
        confirmLabel="Cancel membership"
        cancelLabel="Keep it"
        destructive
        onConfirm={cancel}
        onCancel={() => setConfirmCancel(false)}
      />

      {pay && user && (
        <RazorpayCheckout
          visible
          keyId={pay.keyId}
          razorpayOrderId={pay.razorpayOrderId}
          amountInPaise={pay.amount}
          customer={{ name: user.name, email: user.email, contact: user.phone }}
          onSuccess={paid}
          onDismiss={(reason) => {
            setPay(null);
            setBusy(false);
            if (reason && !/cancelled/i.test(reason)) setError(`Payment not completed. ${reason}`);
            else setNotice('Payment window closed. You have not joined yet.');
          }}
        />
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 110, width: '100%', maxWidth: ob.maxWidth, alignSelf: 'center' },
  hero: { backgroundColor: '#0E0D0D', borderRadius: 20, padding: 20, gap: 8 },
  heroTitle: { fontSize: 24, lineHeight: 30, fontFamily: font.extrabold, color: '#F4EFE8' },
  heroSub: { fontSize: 13, lineHeight: 19, fontFamily: font.regular, color: '#B7B0A8' },
  card: { backgroundColor: ob.bg, borderRadius: 18, borderWidth: 1, borderColor: ob.border, padding: 16, gap: 10 },
  popular: { borderColor: ob.red, borderWidth: 2 },
  flag: { alignSelf: 'flex-start', fontSize: 11, fontFamily: font.bold, color: '#ffffff', backgroundColor: ob.red, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' },
  pill: { alignSelf: 'flex-start', fontSize: 12, fontFamily: font.bold, color: ob.ok, backgroundColor: '#ECFDF5', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' },
  planName: { fontSize: 20, lineHeight: 26, fontFamily: font.bold, color: ob.text },
  sub: { fontSize: 13, lineHeight: 19, fontFamily: font.regular, color: ob.muted },
  soon: { fontSize: 13, lineHeight: 19, fontFamily: font.medium, color: '#92400E', backgroundColor: '#FFF7E6', borderRadius: 12, padding: 12 },
  price: { fontSize: 28, lineHeight: 34, fontFamily: font.extrabold, color: ob.text },
  per: { fontSize: 14, fontFamily: font.regular, color: ob.muted },
  save: { fontSize: 12, fontFamily: font.semibold, color: ob.ok },
  benefit: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  benefitText: { flex: 1, fontSize: 13, lineHeight: 19, fontFamily: font.regular, color: ob.text },
  toggle: { flexDirection: 'row', backgroundColor: ob.bg, borderRadius: 99, borderWidth: 1, borderColor: ob.border, padding: 4 },
  toggleBtn: { flex: 1, minHeight: 44, borderRadius: 99, alignItems: 'center', justifyContent: 'center' },
  toggleOn: { backgroundColor: ob.text },
  toggleText: { fontSize: 14, fontFamily: font.semibold, color: ob.text },
  off: { opacity: 0.55 },
});
