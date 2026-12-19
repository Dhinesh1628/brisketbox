import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { membershipApi, type MyMembership, type Plan, type PlanList } from '../membershipApi';
import './membership.css';

type Billing = 'monthly' | 'yearly';

const day = (value: string) => new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const inr = (value: number) => `₹${value.toLocaleString('en-IN')}`;
const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({
  behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
});

const Tick: React.FC = () => (
  <svg viewBox="0 0 16 16" className="mb-tick" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
);

const INGREDIENTS = ['sc_mutton_boneless', 'sc_fish_small_prawns', 'sc_chicken_drumsticks', 'sc_fish_rohu', 'sc_eggs_classic_6'];

/** The delivery box, drawn in CSS 3D. It leans a little with the pointer and the scroll. */
const Scene: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let x = 0, y = 0, frame = 0;
    const paint = () => {
      frame = 0;
      el.style.setProperty('--ry', `${x * 14}deg`);
      el.style.setProperty('--rx', `${y * -8 - Math.min(window.scrollY / 60, 8)}deg`);
    };
    const queue = () => { frame ||= requestAnimationFrame(paint); };
    const move = (e: PointerEvent) => { x = e.clientX / window.innerWidth - 0.5; y = e.clientY / window.innerHeight - 0.5; queue(); };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('scroll', queue, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('scroll', queue);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="mb-scene" role="img" aria-label="A BrisketBox cold box with mutton, prawns, chicken, fish and eggs">
      <div className="mb-stage" ref={ref}>
        <div className="mb-shadow" />
        <div className="mb-box">
          <div className="mb-face mb-back" />
          <div className="mb-face mb-left" />
          <div className="mb-face mb-right" />
          <div className="mb-face mb-lid" />
          <div className="mb-face mb-front"><img src="/images/logo-dark.webp" alt="" /></div>
        </div>
        {INGREDIENTS.map((name, i) => (
          <span key={name} className={`mb-food mb-food-${i + 1}`}><img src={`/images/products/w400/${name}.webp`} alt="" /></span>
        ))}
      </div>
    </div>
  );
};

const STEPS = [
  ['01', 'Choose your plan', 'Select the membership that suits your ordering habits.'],
  ['02', 'Enjoy member benefits', 'Eligible delivery benefits, member offers and savings.'],
  ['03', 'Order fresh, anytime', 'Your meat and seafood, delivered to your door.']
];

const FAQ: Array<[string, string]> = [
  ['What is BrisketBox membership?', 'A monthly or yearly plan that gives you extra benefits on your BrisketBox orders.'],
  ['Can I cancel my subscription?', 'Yes, from this page. Nothing renews by itself, and you keep your benefits until the date you have paid up to. For a refund request, contact support.'],
  ['Can I change my membership plan?', 'You can pick a different plan once your current one ends. You can renew the same plan at any time and the new period is added on.'],
  ['When does my membership become active?', 'As soon as your payment is confirmed. A renewal starts when the current period ends.'],
  ['Are all orders eligible for free delivery?', 'No. Each paid plan has a minimum order value and a number of free deliveries every 30 days. After that the usual fee applies. Express delivery fees and rider tips are not included.'],
  ['Can I use coupons with membership benefits?', 'Yes. A member discount and a valid coupon both apply, up to the value of the food in your order.'],
  ['What happens when my membership expires?', 'Your account goes back to Starter. Your orders and details stay as they are, and you are not charged.']
];

const Calculator: React.FC<{ plans: Plan[]; billing: Billing }> = ({ plans, billing }) => {
  const paid = plans.filter(p => p.monthlyPrice > 0);
  const [orders, setOrders] = useState(4);
  const [fee, setFee] = useState(40);
  const [planId, setPlanId] = useState('');
  const plan = paid.find(p => p.id === planId) || paid[0];
  if (!plan) return null;
  const limit = plan.freeDeliveries ?? Infinity;
  const savings = plan.freeDeliveryMin === null ? 0 : Math.min(orders, limit) * fee;
  const cost = billing === 'yearly' ? Math.round(plan.yearlyPrice / 12) : plan.monthlyPrice;
  const net = savings - cost;
  const needed = fee > 0 ? Math.ceil(cost / fee) : 0;

  return (
    <section className="mb-section mb-calc" aria-labelledby="mb-calc-title">
      <div>
        <h2 id="mb-calc-title">See how much you could save.</h2>
        <p className="mb-muted">Delivery is already free for everyone on orders of ₹499 or more, so count only the smaller ones.</p>
        <label>Orders a month under ₹499 <output>{orders}</output>
          <input type="range" min={0} max={20} value={orders} onChange={e => setOrders(Number(e.target.value))} />
        </label>
        <label>Delivery charge per order (₹)
          <input type="number" min={0} max={200} value={fee} onChange={e => setFee(Math.min(200, Math.max(0, Number(e.target.value) || 0)))} />
        </label>
        <label>Plan
          <select value={plan.id} onChange={e => setPlanId(e.target.value)}>
            {paid.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      </div>
      <dl aria-live="polite">
        <div><dt>Delivery you would save a month</dt><dd>{inr(savings)}</dd></div>
        <div><dt>Membership cost a month{billing === 'yearly' ? ' (yearly plan)' : ''}</dt><dd>{inr(cost)}</dd></div>
        <div className="mb-net"><dt>{net >= 0 ? 'Estimated net saving' : 'Extra you would pay'}</dt><dd key={net}>{inr(Math.abs(net))}</dd></div>
        <p className="mb-muted">
          {needed > 0 && needed <= limit && `On delivery alone, ${plan.name} pays for itself from ${needed} eligible orders a month. `}
          {orders > limit && `${plan.name} includes ${limit} free deliveries a month. `}
          An estimate: savings depend on each order being eligible{plan.freeDeliveryMin ? ` (₹${plan.freeDeliveryMin} or more)` : ''} and on its actual value. Member discounts are not counted.
        </p>
      </dl>
    </section>
  );
};

export const MembershipPage: React.FC<{ onOpenAuth: () => void }> = ({ onOpenAuth }) => {
  const { user } = useAuth();
  const [list, setList] = useState<PlanList | null>(null);
  const [mine, setMine] = useState<MyMembership | null>(null);
  const [billing, setBilling] = useState<Billing>('monthly');
  const [selected, setSelected] = useState('');
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = () => membershipApi.plans().then(data => { setList(data); setError(''); }).catch(err => setError(err.message));
  const loadMine = () => membershipApi.mine().then(setMine).catch(() => setMine(null));
  useEffect(() => { load(); }, []);
  useEffect(() => { if (user) loadMine(); else setMine(null); }, [user?.id]);

  const plans = list?.plans || [];
  const active = mine?.active || null;
  const chosen = plans.find(p => p.id === selected);
  const price = (p: Plan) => billing === 'yearly' ? p.yearlyPrice : p.monthlyPrice;

  const pay = async (plan: Plan) => {
    if (!user) return onOpenAuth();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (!(window as any).Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          script.onload = () => resolve();
          script.onerror = () => { script.remove(); reject(new Error('Could not load the payment window. Check your connection.')); };
          document.body.appendChild(script);
        });
      }
      const order = await membershipApi.checkout(plan.id, billing);
      const rzp = new (window as any).Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.razorpayOrderId,
        name: 'BrisketBox',
        description: `${order.planName} membership, ${billing}`,
        prefill: { name: user.name, email: user.email, contact: user.phone },
        theme: { color: '#d11243' },
        modal: { ondismiss: () => { setBusy(false); setNotice('Payment window closed. You have not joined yet.'); } },
        handler: async (response: Record<string, string>) => {
          try {
            await membershipApi.verify(response);
            await loadMine();
            setNotice(`Welcome to ${order.planName}. Your membership is active.`);
            scrollTo('mb-status');
          } catch (err: any) {
            setError(`${err.message} If money left your account, contact support and do not pay again.`);
          } finally {
            setBusy(false);
          }
        }
      });
      rzp.on('payment.failed', (r: any) => { setBusy(false); setError(r.error?.description || 'The payment did not go through.'); });
      rzp.open();
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  const cancel = async () => {
    setBusy(true);
    setError('');
    try {
      await membershipApi.cancel();
      await loadMine();
      setNotice('Cancelled. Your benefits stay until the end of the paid period.');
      setConfirmCancel(false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const onSale = Boolean(list?.salesOpen && list.paymentsAvailable);

  const action = (plan: Plan) => {
    if (plan.monthlyPrice === 0) {
      return <button type="button" className="mb-btn mb-ghost" disabled>{active ? 'Included for everyone' : 'Current free plan'}</button>;
    }
    if (active && active.planId !== plan.id) return <button type="button" className="mb-btn mb-ghost" disabled>Available when your plan ends</button>;
    if (!onSale) return <button type="button" className="mb-btn mb-ghost" disabled>Opening soon</button>;
    const verb = active ? `Renew ${plan.name}` : plan.name === 'Meat Lover' ? 'Become a Meat Lover' : `Join ${plan.name}`;
    return (
      <button type="button" className="mb-btn" disabled={busy} onClick={() => { setSelected(plan.id); pay(plan); }}>
        {busy && selected === plan.id ? 'Opening payment…' : `${verb} · ${inr(price(plan))}/${billing === 'yearly' ? 'year' : 'month'}`}
      </button>
    );
  };

  const rows: Array<[string, (p: Plan) => React.ReactNode]> = [
    ['Delivery charges', p => p.freeDeliveryMin === null ? 'Free from ₹499, else ₹40' : `Free from ₹${p.freeDeliveryMin}`],
    ['Free deliveries a month', p => p.freeDeliveryMin === null ? false : p.freeDeliveries ?? 'No limit'],
    ['Member discount', p => p.discountPercent ? `${p.discountPercent}% up to ₹${p.maxDiscount}` : false],
    // shown only once some plan really offers it
    ...([['Priority delivery slots', 'priorityDelivery'], ['Special combos', 'combos'], ['Early access to deals', 'earlyAccess']] as const)
      .filter(([, key]) => plans.some(p => p[key]))
      .map(([label, key]): [string, (p: Plan) => React.ReactNode] => [label, p => p[key]]),
    ['Coupons', () => true],
    ['Customer support', () => true],
    ['Order tracking', () => true]
  ];

  return (
    <div className="mb" data-testid="membership-page">
      <header className="mb-hero">
        <div>
          <p className="mb-tagline">Freshness Sealed with Flavour.</p>
          <h1>Freshness deserves membership.</h1>
          <p className="mb-lede">More freshness. More convenience. More reasons to enjoy what you love.</p>
          <div className="mb-actions">
            <button type="button" className="mb-btn" onClick={() => scrollTo('mb-plans')}>Explore memberships</button>
            <button type="button" className="mb-btn mb-ghost" onClick={() => scrollTo('mb-how')}>How membership works</button>
          </div>
        </div>
        <Scene />
      </header>

      {active && (
        <section className="mb-section mb-status" id="mb-status" aria-label="Your membership">
          <div>
            <p className="mb-muted">Your membership</p>
            <h2>{active.planName}</h2>
            <p>{active.cancelledAt ? 'Cancelled. Benefits end on' : 'Active until'} {day(active.expiresAt)}.</p>
            {typeof active.freeDeliveriesLeft === 'number' && <p className="mb-muted">{active.freeDeliveriesLeft} of {active.freeDeliveries} free deliveries left this month.</p>}
          </div>
          {!active.cancelledAt && (confirmCancel ? (
            <div className="mb-actions">
              <span className="mb-muted">Cancel {active.planName}?</span>
              <button type="button" className="mb-btn" disabled={busy} onClick={cancel}>{busy ? 'Cancelling…' : 'Yes, cancel'}</button>
              <button type="button" className="mb-btn mb-ghost" onClick={() => setConfirmCancel(false)}>Keep it</button>
            </div>
          ) : (
            <button type="button" className="mb-btn mb-ghost" onClick={() => setConfirmCancel(true)}>Cancel membership</button>
          ))}
        </section>
      )}

      <section className="mb-section" id="mb-plans" aria-labelledby="mb-plans-title">
        <div className="mb-head">
          <h2 id="mb-plans-title">Choose your membership.</h2>
          <div className="mb-toggle" role="group" aria-label="Billing period">
            {(['monthly', 'yearly'] as const).map(b => (
              <button key={b} type="button" aria-pressed={billing === b} onClick={() => setBilling(b)}>{b === 'monthly' ? 'Monthly' : 'Yearly'}</button>
            ))}
          </div>
        </div>
        <p className="mb-muted">
          {billing === 'yearly' ? 'One payment covers 12 months.' : 'One payment covers one month.'} Nothing renews automatically.
        </p>
        {!list && !error && <p role="status" className="mb-muted">Loading plans…</p>}
        {error && !list && <p role="alert" className="mb-error">{error} <button type="button" className="mb-link" onClick={load}>Try again</button></p>}
        {list && !onSale && <p className="mb-note">Paid memberships are not on sale yet. These are our proposed plans.</p>}
        <p role="status" className="mb-success">{notice}</p>
        {error && list && <p role="alert" className="mb-error">{error}</p>}

        <div className="mb-plans">
          {plans.map(plan => {
            const saved = plan.monthlyPrice * 12 - plan.yearlyPrice;
            return (
              <article key={plan.id} className={`mb-plan${plan.popular ? ' mb-popular' : ''}${selected === plan.id ? ' mb-selected' : ''}`}>
                <p className="mb-flag">{plan.popular ? 'Most popular' : ''}</p>
                <h3>
                  <button type="button" aria-pressed={selected === plan.id} onClick={() => setSelected(plan.id)}>{plan.name}</button>
                </h3>
                <p className="mb-muted">{plan.description}</p>
                <p className="mb-price" key={billing}>
                  {plan.monthlyPrice === 0 ? <strong>Free</strong> : <><strong>{inr(price(plan))}</strong> <span>a {billing === 'yearly' ? 'year' : 'month'}</span></>}
                </p>
                <p className="mb-saving">{billing === 'yearly' && saved > 0 ? `You save ${inr(saved)} a year` : ''}</p>
                <ul>{plan.benefits.map(b => <li key={b}><Tick />{b}</li>)}</ul>
                {action(plan)}
              </article>
            );
          })}
        </div>
        {chosen && chosen.monthlyPrice > 0 && (
          <p className="mb-muted" role="status">
            Selected: {chosen.name}, {inr(price(chosen))} for {billing === 'yearly' ? '12 months' : 'one month'}.
          </p>
        )}
      </section>

      {plans.length > 0 && (
        <section className="mb-section" aria-labelledby="mb-compare-title">
          <h2 id="mb-compare-title">Side by side.</h2>
          <div className="mb-table">
            <table>
              <thead><tr><th scope="col"><span className="sr-only">Feature</span></th>{plans.map(p => <th key={p.id} scope="col">{p.name}</th>)}</tr></thead>
              <tbody>
                {rows.map(([label, value]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    {plans.map(p => {
                      const v = value(p);
                      return <td key={p.id}>{v === true ? <><Tick /><span className="sr-only">Yes</span></> : v === false ? <><span aria-hidden="true">–</span><span className="sr-only">No</span></> : v}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="mb-section" id="mb-how" aria-labelledby="mb-how-title">
        <h2 id="mb-how-title">How membership works.</h2>
        <ol className="mb-steps" style={{ '--progress': step / (STEPS.length - 1) } as React.CSSProperties}>
          {STEPS.map(([number, title, body], i) => (
            <li key={number} className={i <= step ? 'mb-on' : ''}>
              <button type="button" aria-current={step === i ? 'step' : undefined} onClick={() => setStep(i)} onMouseEnter={() => setStep(i)}>
                <span className="mb-number">{number}</span>
                <span className="mb-step-title">{title}</span>
                <span className="mb-muted">{body}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>

      <Calculator plans={plans} billing={billing} />

      <section className="mb-section mb-faq" aria-labelledby="mb-faq-title">
        <h2 id="mb-faq-title">Questions.</h2>
        {FAQ.map(([q, a]) => (
          <details key={q}><summary>{q}</summary><p>{a}</p></details>
        ))}
      </section>

      {mine && mine.history.length > 0 && (
        <section className="mb-section" aria-labelledby="mb-history-title">
          <h2 id="mb-history-title">Your payments.</h2>
          <ul className="mb-history">
            {mine.history.map(h => (
              <li key={h.id}><span>{h.planName}, {h.billing}</span><span>{day(h.createdAt)}</span><span>{inr(h.amount)}</span></li>
            ))}
          </ul>
        </section>
      )}

      <section className="mb-section mb-final">
        <h2>Good food deserves better benefits.</h2>
        <p className="mb-lede">Make every order a little more rewarding with BrisketBox.</p>
        <button type="button" className="mb-btn" onClick={() => scrollTo('mb-plans')}>Explore memberships</button>
      </section>
    </div>
  );
};

export default MembershipPage;
