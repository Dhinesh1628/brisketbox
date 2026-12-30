import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { membershipApi, type MyMembership, type Plan, type PlanList } from '../membershipApi';
import { Hero3D } from '../components/membership/Hero3D';
import { Calculator } from '../components/membership/Calculator';
import { Account } from '../components/membership/Account';
import { day, Emblem, inr, Money, Reveal, Tick, type Tier } from '../components/membership/parts';
import { track } from '../utils/analytics';
import './membership.css';

type Billing = 'monthly' | 'yearly';

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({
  behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
});
const tierOf = (p: Plan): Tier => (p.monthlyPrice === 0 ? 'free' : p.popular ? 'popular' : 'premium');

const STEPS = [
  ['01', 'Choose your plan', 'Pick the membership that suits how often you order.'],
  ['02', 'Unlock membership benefits', 'Free deliveries and your member discount apply at checkout by themselves.'],
  ['03', 'Enjoy fresh deliveries', 'Choose a slot and your meat and seafood arrive in a cold box.']
];

const SHOWCASE = [
  { title: 'Freshly prepared meat', text: 'Partner butcher shops prepare your order for the slot you pick.', image: '/images/hero_banner_meat.webp', to: '/category/chicken', cta: 'Shop chicken and mutton' },
  { title: 'Seafood selection', text: 'Fish, prawns, crab and squid, in the pack sizes you choose.', image: '/images/products/w600/sc_fish_small_prawns.webp', to: '/category/seafood', cta: 'Shop seafood' },
  { title: 'Insulated packaging', text: 'Your order is packed in a cold box and handed over against your delivery PIN.', image: '/images/membership/box-open.webp', to: '/delivery', cta: 'How delivery works' },
  { title: 'Convenient ordering', text: 'Order online, pick a time, and follow it to your door.', image: '/images/products/w600/sc_chicken_curry_small.webp', to: '/catalog', cta: 'Browse the catalogue' }
];

const FAQ: Array<[string, string]> = [
  ['What is BrisketBox membership?', 'A monthly or yearly plan that gives you extra benefits on your BrisketBox orders.'],
  ['Can I cancel my membership?', 'Yes, from this page. Nothing renews by itself, and you keep your benefits until the date you have paid up to. For a refund request, contact support.'],
  ['What happens when it expires?', 'Your account goes back to Starter. Your orders and details stay as they are, and you are not charged.'],
  ['Which orders get free delivery?', 'Each paid plan has a minimum order value and a number of free deliveries every 30 days. After that the usual fee applies. Express delivery fees and rider tips are not included. Orders of ₹499 or more are delivered free for everyone.'],
  ['How does the member discount work?', 'It is taken off the price of the food at checkout, up to the limit shown for your plan. A valid coupon applies as well, up to the value of the food.'],
  ['How does a yearly membership work?', 'You pay once for twelve months. The free deliveries are counted per 30 days; unused ones do not carry over. It does not renew by itself.'],
  ['My payment went through but I am not a member.', 'Do not pay again. Reload this page after a few minutes. If it still does not show, contact support with the payment reference from your bank or UPI app.'],
  ['Can I change my plan?', 'You can pick a different plan once your current one ends. You can renew the same plan at any time and the new period is added on.'],
  ['When does my membership become active?', 'As soon as your payment is confirmed. A renewal starts when the current period ends.']
];

export const MembershipPage: React.FC<{ onOpenAuth: () => void; onNavigate?: (path: string) => void }> = ({ onOpenAuth, onNavigate }) => {
  const { user } = useAuth();
  const root = useRef<HTMLDivElement>(null);
  const [list, setList] = useState<PlanList | null>(null);
  const [mine, setMine] = useState<MyMembership | null>(null);
  const [billing, setBilling] = useState<Billing>('monthly');
  const [selected, setSelected] = useState('');
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = () => membershipApi.plans().then(data => { setList(data); setError(''); }).catch(err => setError(err.message));
  const loadMine = () => membershipApi.mine().then(setMine).catch(() => setMine(null));
  useEffect(() => { load(); }, []);
  useEffect(() => { if (user) loadMine(); else setMine(null); }, [user?.id]);

  // the comparison headings stick just under the site header, whatever its height
  useEffect(() => {
    const place = () => {
      const header = document.querySelector('header');
      root.current?.style.setProperty('--mb-top', `${Math.max(0, header?.getBoundingClientRect().bottom || 0)}px`);
    };
    place();
    window.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    return () => { window.removeEventListener('scroll', place); window.removeEventListener('resize', place); };
  }, []);

  // each step lights up as it is scrolled past
  useEffect(() => {
    const items = root.current?.querySelectorAll<HTMLElement>('.mb-steps li');
    if (!items) return;
    const watcher = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) setStep(s => Math.max(s, Number((e.target as HTMLElement).dataset.step))); });
    }, { rootMargin: '0px 0px -30% 0px', threshold: 1 });
    items.forEach((li, i) => setTimeout(() => watcher.observe(li), i * 450));
    return () => watcher.disconnect();
  }, []);

  const plans = list?.plans || [];
  const active = mine?.active || null;
  const chosen = plans.find(p => p.id === selected);
  const price = (p: Plan) => billing === 'yearly' ? p.yearlyPrice : p.monthlyPrice;
  const onSale = Boolean(list?.salesOpen && list.paymentsAvailable);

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
            track('membership_purchase', { transaction_id: response.razorpay_payment_id, value: order.amount / 100, currency: 'INR' });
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
      return true;
    } catch (err: any) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const action = (plan: Plan) => {
    if (plan.monthlyPrice === 0) {
      return <button type="button" className="mb-btn mb-ghost" disabled>{active ? 'Included for everyone' : 'Current free plan'}</button>;
    }
    if (active && active.planId !== plan.id) return <button type="button" className="mb-btn mb-ghost" disabled>Available when your plan ends</button>;
    if (!onSale) return <button type="button" className="mb-btn mb-ghost" disabled>Opening soon</button>;
    const verb = active ? `Renew ${plan.name}` : plan.name === 'Meat Lover' ? 'Become a Meat Lover' : `Join ${plan.name}`;
    return (
      <button type="button" className={`mb-btn${tierOf(plan) === 'premium' ? ' mb-metal' : ''}`} disabled={busy} onClick={() => { setSelected(plan.id); pay(plan); }}>
        {busy && selected === plan.id ? 'Opening payment…' : `${verb} · ${inr(price(plan))}/${billing === 'yearly' ? 'year' : 'month'}`}
      </button>
    );
  };

  type Value = (p: Plan) => React.ReactNode;
  // a perk no plan offers yet is left out rather than shown as three dashes
  const optional = (label: string, key: 'priorityDelivery' | 'combos' | 'earlyAccess'): Array<[string, Value]> =>
    plans.some(p => p[key]) ? [[label, p => p[key]]] : [];
  const groups: Array<[string, Array<[string, Value]>]> = [
    ['Delivery', [
      ['Delivery charges', p => p.freeDeliveryMin === null ? 'Free from ₹499, else ₹40' : `Free from ${inr(p.freeDeliveryMin)}`],
      ['Free deliveries a month', p => p.freeDeliveryMin === null ? false : p.freeDeliveries ?? 'No limit'],
      ...optional('Priority delivery slots', 'priorityDelivery'),
      ['Order tracking', () => true]
    ]],
    ['Savings', [
      ['Member discount', p => p.discountPercent ? `${p.discountPercent}% up to ${inr(p.maxDiscount)}` : false],
      ['Coupons', () => true],
      ...optional('Special combos', 'combos'),
      ...optional('Early access to deals', 'earlyAccess')
    ]],
    ['Service', [['Customer support', () => true]]]
  ];

  return (
    <div className="mb" data-testid="membership-page" data-loading={!list && !error ? 'true' : undefined} ref={root}>
      <header className="mb-hero">
        <div className="mb-copy">
          <p className="mb-tagline">Freshness Sealed with Flavour.</p>
          <h1>Freshness deserves membership.</h1>
          <p className="mb-lede">More freshness. More convenience. More reasons to enjoy what you love.</p>
          <div className="mb-actions">
            <button type="button" className="mb-btn" onClick={() => scrollTo('mb-plans')}>Explore memberships</button>
            <button type="button" className="mb-btn mb-ghost" onClick={() => scrollTo('mb-how')}>How membership works</button>
          </div>
        </div>
        <Hero3D />
      </header>

      {mine && <Account mine={mine} busy={busy} onCancel={cancel} />}

      <section className="mb-section" id="mb-plans" aria-labelledby="mb-plans-title">
        <div className="mb-head">
          <h2 id="mb-plans-title">Choose your membership.</h2>
          <div className="mb-toggle" role="group" aria-label="Billing period" data-billing={billing}>
            {(['monthly', 'yearly'] as const).map(b => (
              <button key={b} type="button" aria-pressed={billing === b} onClick={() => setBilling(b)}>{b === 'monthly' ? 'Monthly' : 'Yearly'}</button>
            ))}
          </div>
        </div>
        <p className="mb-muted">
          {billing === 'yearly' ? 'Paying yearly: one payment covers 12 months.' : 'Paying monthly: one payment covers one month.'} Nothing renews automatically.
        </p>
        {!list && !error && <p role="status" className="mb-muted">Loading plans…</p>}
        {error && !list && <p role="alert" className="mb-error">{error} <button type="button" className="mb-link" onClick={load}>Try again</button></p>}
        {list && !onSale && <p className="mb-note">Paid memberships are not on sale yet. These are our proposed plans.</p>}
        <p role="status" className="mb-success">{notice}</p>
        {error && list && <p role="alert" className="mb-error">{error}</p>}

        {plans.length > 0 && (
          <nav className="mb-glance" aria-label="Plans at a glance">
            {plans.map(p => (
              <button key={p.id} type="button" onClick={() => { setSelected(p.id); scrollTo(`mb-plan-${p.id}`); }}>
                <span>{p.name}</span>
                <strong>{p.monthlyPrice === 0 ? 'Free' : <Money value={price(p)} />}</strong>
              </button>
            ))}
          </nav>
        )}

        <div className="mb-plans">
          {plans.map(plan => {
            const saved = plan.monthlyPrice * 12 - plan.yearlyPrice;
            const tier = tierOf(plan);
            return (
              <article key={plan.id} id={`mb-plan-${plan.id}`} className={`mb-plan mb-tier-${tier}${selected === plan.id ? ' mb-selected' : ''}`}>
                {plan.popular && <p className="mb-flag">Most popular</p>}
                <Emblem tier={tier} />
                <h3>
                  <button type="button" aria-pressed={selected === plan.id} onClick={() => setSelected(plan.id)}>{plan.name}</button>
                </h3>
                <p className="mb-muted mb-desc">{plan.description}</p>
                <p className="mb-price">
                  {plan.monthlyPrice === 0 ? <strong>Free</strong> : <><strong><Money value={price(plan)} /></strong> <span>a {billing === 'yearly' ? 'year' : 'month'}</span></>}
                </p>
                <p className="mb-saving">
                  {plan.monthlyPrice > 0 && saved > 0 && (billing === 'yearly' ? `You save ${inr(saved)} a year` : `Yearly saves ${inr(saved)}`)}
                </p>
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

      <Calculator plans={plans} billing={billing} />

      {plans.length > 0 && (
        <section className="mb-section" aria-labelledby="mb-compare-title">
          <h2 id="mb-compare-title">Side by side.</h2>
          <table className="mb-table">
            <thead><tr><th scope="col"><span className="sr-only">Feature</span></th>{plans.map(p => <th key={p.id} scope="col" className={p.popular ? 'mb-col' : ''}>{p.name}</th>)}</tr></thead>
            {groups.map(([group, rows]) => (
              <tbody key={group}>
                <tr className="mb-group"><th scope="rowgroup" colSpan={plans.length + 1}>{group}</th></tr>
                {rows.map(([label, value]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    {plans.map(p => {
                      const v = value(p);
                      return <td key={p.id} className={p.popular ? 'mb-col' : ''}>{v === true ? <><Tick /><span className="sr-only">Yes</span></> : v === false ? <><span aria-hidden="true">–</span><span className="sr-only">No</span></> : v}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </section>
      )}

      <Reveal className="mb-section" id="mb-how" aria-labelledby="mb-how-title">
        <h2 id="mb-how-title">How membership works.</h2>
        <ol className="mb-steps" style={{ '--progress': step / (STEPS.length - 1) } as React.CSSProperties}>
          {STEPS.map(([number, title, body], i) => (
            <li key={number} data-step={i} className={i <= step ? 'mb-on' : ''}>
              <button type="button" aria-current={step === i ? 'step' : undefined} onClick={() => setStep(i)}>
                <span className="mb-number">{number}</span>
                <span className="mb-step-title">{title}</span>
                <span className="mb-muted">{body}</span>
              </button>
            </li>
          ))}
        </ol>
      </Reveal>

      <Reveal className="mb-section" aria-labelledby="mb-show-title">
        <h2 id="mb-show-title">What arrives at your door.</h2>
        <div className="mb-showcase">
          {SHOWCASE.map(item => (
            <figure key={item.title}>
              <img src={item.image} alt="" loading="lazy" decoding="async" />
              <figcaption>
                <strong>{item.title}</strong>
                <span>{item.text}</span>
                <a
                  href={item.to}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                    if (onNavigate) {
                      e.preventDefault();
                      onNavigate(item.to);
                    }
                  }}
                >
                  {item.cta}
                </a>
              </figcaption>
            </figure>
          ))}
        </div>
      </Reveal>

      <Reveal className="mb-section mb-faq" aria-labelledby="mb-faq-title">
        <h2 id="mb-faq-title">Questions, answered plainly.</h2>
        <div>
          {FAQ.map(([q, a]) => (
            <details key={q}><summary>{q}</summary><p>{a}</p></details>
          ))}
          <p className="mb-muted">Something else? <a
            className="mb-link"
            href="/contact"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
              if (onNavigate) {
                e.preventDefault();
                onNavigate('/contact');
              }
            }}
          >Contact support</a>.</p>
        </div>
      </Reveal>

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

      <Reveal className="mb-section mb-final">
        <h2>Good food deserves better benefits.</h2>
        <p className="mb-lede">Make every order a little more rewarding with BrisketBox.</p>
        <button type="button" className="mb-btn" onClick={() => scrollTo('mb-plans')}>Explore memberships</button>
      </Reveal>
    </div>
  );
};

export default MembershipPage;
