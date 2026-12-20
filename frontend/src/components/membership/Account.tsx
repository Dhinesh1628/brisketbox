import React, { useState } from 'react';
import type { MembershipRecord, MyMembership } from '../../membershipApi';
import { day, inr, Reveal } from './parts';

/** What this member actually bought: a later change to the plan does not alter it. */
function entitlements(m: MembershipRecord): string[] {
  const list: string[] = [];
  if (typeof m.freeDeliveryMin === 'number') {
    list.push(`${typeof m.freeDeliveries === 'number' ? `${m.freeDeliveries} free deliveries a month` : 'Free delivery'} on orders of ${inr(m.freeDeliveryMin)} or more`);
  }
  if (m.discountPercent) list.push(`${m.discountPercent}% member discount, up to ${inr(m.maxDiscount || 0)} an order`);
  list.push('Coupons apply as well');
  return list;
}

interface Props {
  mine: MyMembership;
  busy: boolean;
  onCancel: () => Promise<boolean>;
}

export const Account: React.FC<Props> = ({ mine, busy, onCancel }) => {
  const [confirming, setConfirming] = useState(false);
  const { active, history } = mine;
  const now = Date.now();
  const next = history.find(h => new Date(h.startsAt).getTime() > now);
  const ended = !active && history.find(h => new Date(h.expiresAt).getTime() <= now);

  if (!active && !ended) return null;

  if (!active && ended) {
    return (
      <Reveal className="mb-section mb-account" id="mb-status" aria-label="Your membership">
        <p><span className="mb-pill">Expired</span></p>
        <h2>{ended.planName}</h2>
        <p className="mb-muted">Your membership ended on {day(ended.expiresAt)}. You are on Starter and have not been charged again.</p>
      </Reveal>
    );
  }

  const m = active!;
  const left = m.freeDeliveriesLeft;
  return (
    <Reveal className="mb-section mb-account" id="mb-status" aria-label="Your membership">
      <div className="mb-account-head">
        <div>
          <p><span className={`mb-pill ${m.cancelledAt ? 'mb-pill-ending' : 'mb-pill-on'}`}>{m.cancelledAt ? 'Cancelled, still usable' : 'Active'}</span></p>
          <h2>{m.planName}</h2>
        </div>
        {!m.cancelledAt && (confirming ? (
          <div className="mb-actions">
            <span className="mb-muted">Cancel {m.planName}? You keep it until {day(m.expiresAt)}.</span>
            <button type="button" className="mb-btn" disabled={busy} onClick={async () => { if (await onCancel()) setConfirming(false); }}>
              {busy ? 'Cancelling…' : 'Yes, cancel'}
            </button>
            <button type="button" className="mb-btn mb-ghost" onClick={() => setConfirming(false)}>Keep it</button>
          </div>
        ) : (
          <button type="button" className="mb-btn mb-ghost" onClick={() => setConfirming(true)}>Cancel membership</button>
        ))}
      </div>

      <dl className="mb-facts">
        <div><dt>Billing period</dt><dd>{m.billing === 'yearly' ? 'Yearly' : 'Monthly'}, {inr(m.amount)}</dd></div>
        <div><dt>Started</dt><dd>{day(m.startsAt)}</dd></div>
        <div><dt>{m.cancelledAt ? 'Ends' : 'Expires'}</dt><dd>{day(m.expiresAt)}</dd></div>
        <div>
          <dt>Free deliveries</dt>
          <dd>{typeof left === 'number' ? `${left} of ${m.freeDeliveries} left this month` : typeof m.freeDeliveryMin === 'number' ? 'No monthly limit' : 'Not included'}</dd>
          {typeof left === 'number' && !!m.freeDeliveries && (
            <div className="mb-meter" aria-hidden="true">{Array.from({ length: m.freeDeliveries }, (_, i) => <span key={i} className={i < left ? 'on' : ''} />)}</div>
          )}
        </div>
      </dl>
      <ul className="mb-entitled">{entitlements(m).map(text => <li key={text}>{text}</li>)}</ul>
      {next && <p className="mb-muted">Renewal paid: the next period starts on {day(next.startsAt)}.</p>}
    </Reveal>
  );
};
