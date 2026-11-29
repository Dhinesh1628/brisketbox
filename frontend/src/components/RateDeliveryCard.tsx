import { useState } from 'react';
import { Star } from 'lucide-react';
import { api } from '../api';
import type { Order } from '../types';

function Stars({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs font-bold text-gray-700 dark:text-gray-200">{label}</span>
      <div className="flex gap-1" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map(n => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} star${n > 1 ? 's' : ''}`}
            onClick={() => onChange(n)}
            className="p-1 cursor-pointer"
          >
            <Star className={`w-6 h-6 ${n <= value ? 'fill-amber-400 text-amber-400' : 'text-gray-300 dark:text-gray-600'}`} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Post-delivery rating for the rider and the shop. Shown once per delivered order. */
export default function RateDeliveryCard({ order, onRated }: { order: Order; onRated: (o: Order) => void }) {
  const hasRider = Boolean(order.riderId);
  const hasShop = Boolean(order.partnerId);
  const [rider, setRider] = useState(0);
  const [shop, setShop] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existing = order.customerRating;
  if (existing) {
    return (
      <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-gray-200 dark:border-slate-800 shadow-sm text-xs text-gray-600 dark:text-gray-300">
        <span className="font-black text-gray-900 dark:text-white">Thanks for rating this delivery.</span>
        {existing.riderRating ? <span> Rider: {existing.riderRating}★</span> : null}
        {existing.shopRating ? <span> · Shop: {existing.shopRating}★</span> : null}
      </div>
    );
  }
  if (!hasRider && !hasShop) return null;

  const submit = async () => {
    if (!rider && !shop) return setError('Tap the stars to rate.');
    setBusy(true);
    setError(null);
    try {
      const res = await api.rateOrder(order.id, {
        ...(rider ? { riderRating: rider } : {}),
        ...(shop ? { shopRating: shop } : {}),
        ...(comment.trim() ? { comment: comment.trim() } : {})
      });
      onRated(res.order);
    } catch (err: any) {
      setError(err.message || 'Could not save your rating.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-amber-200 dark:border-amber-900 shadow-sm space-y-3">
      <div>
        <div className="font-black text-sm text-gray-950 dark:text-white">Rate your delivery</div>
        <div className="text-[11px] text-gray-500">Your rating helps riders and butchers improve.</div>
      </div>
      {hasRider && <Stars label={`Rider${order.riderFullName ? ` (${order.riderFullName})` : ''}`} value={rider} onChange={setRider} />}
      {hasShop && <Stars label={`Butcher shop${order.partnerName ? ` (${order.partnerName})` : ''}`} value={shop} onChange={setShop} />}
      <textarea
        value={comment}
        onChange={e => setComment(e.target.value)}
        maxLength={500}
        rows={2}
        placeholder="Anything we should know? (optional)"
        className="w-full text-xs p-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800"
      />
      {error && <div className="text-xs font-bold text-rose-600">{error}</div>}
      <button
        type="button"
        onClick={submit}
        disabled={busy}
        className="w-full py-2.5 bg-[#d11243] hover:bg-[#b80f3b] text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-60"
      >
        {busy ? 'Saving…' : 'Submit rating'}
      </button>
    </div>
  );
}
