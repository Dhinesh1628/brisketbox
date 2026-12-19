import { useEffect, useState } from 'react';
import { membershipApi, type MembershipRecord, type Plan, type PlanList } from '../membershipApi';

const button = 'px-3 py-1.5 rounded border border-[var(--ac-border)] font-bold text-[var(--ac-text-strong)] bg-[var(--ac-surface)] disabled:opacity-50';
const input = 'w-full rounded border border-[var(--ac-border)] bg-[var(--ac-surface)] px-2 py-2 text-[var(--ac-text-strong)]';
const box = 'bg-[var(--ac-surface)] p-4 rounded-md border border-[var(--ac-border)] space-y-2';
const day = (v: string) => new Date(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** Membership plans, the sales switch, and who is a member. */
export default function AdminMembershipPanel() {
  const [data, setData] = useState<PlanList | null>(null);
  const [view, setView] = useState<'plans' | 'active' | 'expired'>('plans');
  const [members, setMembers] = useState<MembershipRecord[]>([]);
  const [draft, setDraft] = useState<(Partial<Plan> & { benefitText: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = () => membershipApi.adminPlans().then(setData).catch(err => setError(err.message));
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (view === 'plans') return;
    setMembers([]);
    membershipApi.members(view).then(setMembers).catch(err => setError(err.message));
  }, [view]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      await load();
      return true;
    } catch (err: any) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const edit = (plan?: Plan) => setDraft(plan
    ? { ...plan, benefitText: plan.benefits.join('\n') }
    : { name: '', description: '', monthlyPrice: 0, yearlyPrice: 0, discountPercent: 0, maxDiscount: 100, freeDeliveryMin: null, freeDeliveries: 4, support: 'Standard', enabled: false, order: 9, benefitText: '' });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const { benefitText, ...plan } = draft;
    if (await run(() => membershipApi.savePlan({ ...plan, benefits: benefitText.split('\n') }))) setDraft(null);
  };

  const toggleSales = () => {
    const open = !data?.salesOpen;
    const message = open
      ? 'Open membership sales? Customers will be charged real money and the delivery and discount benefits apply to their orders. Do this only once the prices are approved.'
      : 'Stop selling memberships? People who already paid keep their benefits.';
    if (window.confirm(message)) run(() => membershipApi.setSales(open));
  };

  const field = (label: string, key: 'name' | 'description' | 'support') => draft && (
    <label className="block font-bold">{label}
      <input className={input} value={String(draft[key] ?? '')} onChange={e => setDraft({ ...draft, [key]: e.target.value })} />
    </label>
  );
  const num = (label: string, key: 'monthlyPrice' | 'yearlyPrice' | 'discountPercent' | 'maxDiscount' | 'freeDeliveryMin' | 'freeDeliveries' | 'order') => draft && (
    <label className="block font-bold">{label}
      <input className={input} type="number" min={0} value={draft[key] ?? ''}
        onChange={e => setDraft({ ...draft, [key]: e.target.value === '' ? (key === 'freeDeliveryMin' || key === 'freeDeliveries' ? null : 0) : Number(e.target.value) })} />
    </label>
  );
  const flag = (label: string, key: 'priorityDelivery' | 'combos' | 'earlyAccess' | 'popular' | 'enabled') => draft && (
    <label className="flex items-center gap-2 font-bold">
      <input type="checkbox" checked={Boolean(draft[key])} onChange={e => setDraft({ ...draft, [key]: e.target.checked })} />{label}
    </label>
  );

  return (
    <div className="space-y-3 text-xs text-[var(--ac-text-strong)]">
      {data && (
        <div className={box}>
          <p className="font-extrabold">Sales are {data.salesOpen ? 'OPEN' : 'closed'}</p>
          {!data.paymentsAvailable && <p className="text-[var(--ac-muted)]">Razorpay keys are not set up, so nobody can pay yet.</p>}
          <button type="button" className={button} disabled={busy} onClick={toggleSales}>{data.salesOpen ? 'Stop sales' : 'Open sales'}</button>
        </div>
      )}
      <div className="flex gap-2">
        {([['plans', 'Plans'], ['active', 'Active members'], ['expired', 'Expired']] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)} className={`${button} ${view === id ? 'underline' : ''}`}>{label}</button>
        ))}
      </div>
      {error && <p role="alert" className="font-bold text-red-600">{error}</p>}
      {!data && !error && <p>Loading memberships…</p>}

      {view === 'plans' && !draft && data && (
        <>
          {data.plans.map(plan => (
            <div key={plan.id} className={`${box} flex items-center justify-between gap-3 !space-y-0`}>
              <div>
                <p className="font-extrabold">{plan.name} {plan.enabled ? '' : '(disabled)'}</p>
                <p className="text-[var(--ac-muted)]">₹{plan.monthlyPrice}/month · ₹{plan.yearlyPrice}/year · {plan.discountPercent}% discount</p>
              </div>
              <button type="button" className={button} onClick={() => edit(plan)}>Edit</button>
            </div>
          ))}
          <button type="button" className={button} onClick={() => edit()}>Add plan</button>
        </>
      )}

      {view === 'plans' && draft && (
        <form onSubmit={save} className={box} aria-label="Edit membership plan">
          {field('Name', 'name')}
          {field('Description', 'description')}
          {num('Monthly price (₹)', 'monthlyPrice')}
          {num('Yearly price (₹)', 'yearlyPrice')}
          {num('Free delivery from order value (₹, leave empty for none)', 'freeDeliveryMin')}
          {num('Free deliveries a month (leave empty for no limit)', 'freeDeliveries')}
          {num('Member discount (%)', 'discountPercent')}
          {num('Largest discount per order (₹)', 'maxDiscount')}
          <label className="block font-bold">Benefits shown to customers (one per line)
            <textarea className={input} rows={6} value={draft.benefitText} onChange={e => setDraft({ ...draft, benefitText: e.target.value })} />
          </label>
          <p className="text-[var(--ac-muted)]">Checkout applies free delivery and the discount by itself. Priority slots, combos, early deals and support level are for your team to deliver.</p>
          {field('Support level', 'support')}
          {flag('Priority delivery slots', 'priorityDelivery')}
          {flag('Member combos', 'combos')}
          {flag('Early access to deals', 'earlyAccess')}
          {flag('Mark as most popular', 'popular')}
          {flag('Enabled (shown on the website)', 'enabled')}
          {num('Position', 'order')}
          <div className="flex gap-2">
            <button type="submit" className={button} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
            <button type="button" className={button} onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </form>
      )}

      {view !== 'plans' && members.length === 0 && <p className="text-[var(--ac-muted)]">No {view} memberships.</p>}
      {view !== 'plans' && members.map(m => (
        <div key={m.id} className={box}>
          <p className="font-extrabold">{m.name} · {m.planName} ({m.billing})</p>
          <p className="text-[var(--ac-muted)]">{m.email} · ₹{m.amount} · {day(m.startsAt)} to {day(m.expiresAt)}{m.cancelledAt ? ' · cancelled' : ''}</p>
          <p className="text-[var(--ac-muted)]">Payment {m.paymentId}</p>
        </div>
      ))}
    </div>
  );
}
