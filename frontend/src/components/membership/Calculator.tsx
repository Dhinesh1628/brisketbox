import React, { useState } from 'react';
import type { Plan } from '../../membershipApi';
import { inr, Money, Reveal } from './parts';

/** Delivery is free for everyone from this order value (the server's rule, as in the cart). */
export const FREE_FOR_ALL = 499;

export interface Estimate {
  regularFees: number;
  memberFees: number;
  freeUsed: number;
  discount: number;
  cost: number;
  net: number;
}

/** One month of ordering, with and without a plan. */
export function estimate(plan: Plan, billing: 'monthly' | 'yearly', orders: number, orderValue: number, fee: number): Estimate {
  const charge = orderValue >= FREE_FOR_ALL ? 0 : fee;
  const eligible = charge > 0 && plan.freeDeliveryMin !== null && orderValue >= plan.freeDeliveryMin;
  const freeUsed = eligible ? Math.min(orders, plan.freeDeliveries ?? orders) : 0;
  const regularFees = orders * charge;
  const memberFees = regularFees - freeUsed * charge;
  const discount = orders * Math.min(Math.round(orderValue * plan.discountPercent / 100), plan.maxDiscount);
  const cost = billing === 'yearly' ? Math.round(plan.yearlyPrice / 12) : plan.monthlyPrice;
  return { regularFees, memberFees, freeUsed, discount, cost, net: regularFees - memberFees + discount - cost };
}

export const Calculator: React.FC<{ plans: Plan[]; billing: 'monthly' | 'yearly' }> = ({ plans, billing }) => {
  const paid = plans.filter(p => p.monthlyPrice > 0);
  const [orders, setOrders] = useState(4);
  const [orderValue, setOrderValue] = useState(350);
  const [fee, setFee] = useState(40);
  const [planId, setPlanId] = useState('');
  const plan = paid.find(p => p.id === planId) || paid.find(p => p.popular) || paid[0];
  if (!plan) return null;

  const result = estimate(plan, billing, orders, orderValue, fee);
  const food = orders * orderValue;
  const regular = food + result.regularFees;
  const member = food - result.discount + result.memberFees + result.cost;
  const widest = Math.max(regular, member, 1);
  const saving = result.net >= 0;

  const reason = orderValue >= FREE_FOR_ALL
    ? `Orders of ${inr(FREE_FOR_ALL)} or more already ship free for everyone, so membership adds no delivery saving at this order value.`
    : plan.freeDeliveryMin !== null && orderValue < plan.freeDeliveryMin
      ? `${plan.name} gives free delivery from ${inr(plan.freeDeliveryMin)}, so orders of ${inr(orderValue)} still pay the fee.`
      : plan.freeDeliveries !== null && orders > plan.freeDeliveries
        ? `${plan.name} includes ${plan.freeDeliveries} free deliveries a month; the other ${orders - plan.freeDeliveries} pay the fee.`
        : `${result.freeUsed} of your ${orders} deliveries would be free.`;

  return (
    <Reveal className="mb-section" aria-labelledby="mb-calc-title">
      <h2 id="mb-calc-title">See how much you could save.</h2>
      <p className="mb-muted mb-intro">Put in the way you usually order. We compare a month of regular ordering with the same month as a member.</p>
      <div className="mb-calc">
        <div className="mb-inputs">
          <div className="mb-segment" role="group" aria-label="Plan to compare">
            {paid.map(p => (
              <button key={p.id} type="button" aria-pressed={p.id === plan.id} onClick={() => setPlanId(p.id)}>{p.name}</button>
            ))}
          </div>
          <label>Orders a month <output>{orders}</output>
            <input type="range" min={0} max={20} value={orders} onChange={e => setOrders(Number(e.target.value))} />
          </label>
          <label>Average order value <output>{inr(orderValue)}</output>
            <input type="range" min={100} max={1000} step={10} value={orderValue} onChange={e => setOrderValue(Number(e.target.value))} />
          </label>
          <label>Delivery charge per order (₹)
            <input type="number" min={0} max={200} value={fee} onChange={e => setFee(Math.min(200, Math.max(0, Number(e.target.value) || 0)))} />
          </label>
        </div>

        <div className="mb-result">
          <p className="mb-muted">{saving ? 'Estimated net saving a month' : 'Extra you would pay a month'}</p>
          <p className={`mb-big ${saving ? 'mb-good' : 'mb-bad'}`} data-testid="calc-net"><Money value={Math.abs(result.net)} /></p>
          {billing === 'yearly' && <p className="mb-muted">About {inr(Math.abs(result.net) * 12)} over a year.</p>}

          <div className="mb-bars">
            {([['Regular ordering', regular, 'mb-bar-regular'], [`With ${plan.name}`, member, 'mb-bar-member']] as const).map(([label, total, tone]) => (
              <div key={label}>
                <p><span>{label}</span><strong><Money value={total} /></strong></p>
                <div className="mb-track"><div className={tone} style={{ transform: `scaleX(${total / widest})` }} /></div>
              </div>
            ))}
          </div>

          <dl>
            <div><dt>Delivery saving</dt><dd data-testid="calc-delivery"><Money value={result.regularFees - result.memberFees} /></dd></div>
            <div><dt>Member discount</dt><dd><Money value={result.discount} /></dd></div>
            <div><dt>Membership price{billing === 'yearly' ? ' (yearly, per month)' : ''}</dt><dd>− <Money value={result.cost} /></dd></div>
          </dl>
          <p className="mb-muted" aria-live="polite">{reason}</p>
          <p className="mb-fine">An estimate. It assumes every order is the same size and excludes express fees, tips and coupons. Totals include the food at your average order value.{billing === 'yearly' ? ' A yearly plan is one payment in advance.' : ''}</p>
        </div>
      </div>
    </Reveal>
  );
};
