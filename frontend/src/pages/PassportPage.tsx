import React, { useEffect, useState } from 'react';
import { ShieldCheck, Scale, Thermometer, Store, Clock, Camera, Tag, CheckCircle2, AlertCircle } from 'lucide-react';
import { api, type Passport } from '../api';

const fmtTime = (when: string | null) => {
  if (!when) return null;
  const d = new Date(when);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

const grams = (g: number | null) => (g === null ? '—' : g >= 1000 ? `${(g / 1000).toFixed(g % 1000 === 0 ? 0 : 2)} kg` : `${g} g`);

/**
 * Public freshness passport, opened from the QR code on the seal label. It proves where and when
 * the order was cut and packed, what it weighed and how cold it was kept. No personal data.
 */
export const PassportPage: React.FC<{ token: string; onNavigateHome: () => void }> = ({ token, onNavigateHome }) => {
  const [passport, setPassport] = useState<Passport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPassport(null);
    setError(null);
    api.getPassport(token)
      .then(p => { if (!cancelled) setPassport(p); })
      .catch(err => { if (!cancelled) setError(err.message || 'This freshness passport could not be found.'); });
    return () => { cancelled = true; };
  }, [token]);

  if (error) {
    return (
      <div className="max-w-md mx-auto my-12 bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-3">
        <AlertCircle className="w-8 h-8 mx-auto text-neutral-500" />
        <h1 className="font-bold text-neutral-900 dark:text-white">Passport not found</h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">We could not open this freshness passport. Check that you scanned the QR code on the seal label of your BrisketBox order, then try again.</p>
        <button onClick={onNavigateHome} className="px-4 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-sm font-semibold cursor-pointer">Go to BrisketBox</button>
      </div>
    );
  }

  if (!passport) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <div className="w-8 h-8 border-3 border-neutral-400 border-t-transparent rounded-full animate-spin mb-3" />
        <span className="text-xs font-semibold text-neutral-500">Loading freshness passport…</span>
      </div>
    );
  }

  const p = passport;
  const steps: Array<[string, string | null]> = [
    ['Ordered', p.timeline.orderedAt],
    ['Cutting started', p.timeline.cuttingStartedAt],
    ['Packed and sealed', p.timeline.packedAt],
    ['Picked up by rider', p.timeline.pickedUpAt],
    ['Delivered', p.timeline.deliveredAt]
  ];
  const weighedItems = p.items.filter(i => i.orderedGrams !== null);

  return (
    <div className="max-w-2xl mx-auto py-4 sm:py-8 space-y-4">
      <header className="bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 rounded-2xl p-5 space-y-2">
        <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-xs font-bold uppercase tracking-wider">
          <ShieldCheck className="w-4 h-4" /> Freshness passport
        </div>
        <h1 className="text-xl font-bold text-neutral-900 dark:text-white">Order #{p.orderRef}</h1>
        <div className="flex flex-wrap gap-2 text-xs">
          {p.sealTag && <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-neutral-100 dark:bg-slate-800 text-neutral-700 dark:text-neutral-300"><Tag className="w-3 h-3" /> Seal {p.sealTag}</span>}
          {p.batchLotId && <span className="px-2 py-1 rounded-md bg-neutral-100 dark:bg-slate-800 text-neutral-700 dark:text-neutral-300">Batch {p.batchLotId}</span>}
          {p.stage === 'cancelled' && <span className="px-2 py-1 rounded-md bg-neutral-200 dark:bg-slate-700 text-neutral-800 dark:text-neutral-200">Order cancelled</span>}
        </div>
      </header>

      {p.packPhotoUrl && (
        <section className="bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <img src={p.packPhotoUrl} alt="Your order photographed at the shop when it was packed" className="w-full max-h-[420px] object-cover bg-neutral-100" loading="lazy" />
          <p className="flex items-center gap-1.5 px-4 py-2.5 text-xs text-neutral-600 dark:text-neutral-400"><Camera className="w-3.5 h-3.5" /> Photographed at the shop when it was packed{fmtTime(p.timeline.packedAt) ? `, ${fmtTime(p.timeline.packedAt)}` : ''}</p>
        </section>
      )}

      <section className="bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 rounded-2xl p-5 space-y-2">
        <h2 className="flex items-center gap-2 font-bold text-neutral-900 dark:text-white text-sm"><Store className="w-4 h-4" /> Cut and packed by</h2>
        <p className="text-sm text-neutral-800 dark:text-neutral-200 font-semibold">{p.shop.name}{p.shop.city ? `, ${p.shop.city}` : ''}</p>
        {p.shop.butcher && <p className="text-xs text-neutral-600 dark:text-neutral-400">Butcher: {p.shop.butcher}</p>}
        {p.shop.record && (
          <p className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg px-3 py-2">
            This shop packed {p.shop.record.fullWeightPercent}% of its last {p.shop.record.orders} weighed {p.shop.record.orders === 1 ? 'order' : 'orders'} at full weight.
          </p>
        )}
      </section>

      <section className="bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
        <h2 className="flex items-center gap-2 font-bold text-neutral-900 dark:text-white text-sm"><Scale className="w-4 h-4" /> Honest weight</h2>
        {p.weight && (
          p.weight.allFull ? (
            <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="w-4 h-4" /> Packed at full weight</p>
          ) : p.weight.totalRefund > 0 ? (
            <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">Packed slightly under weight, so ₹{p.weight.totalRefund} was given back automatically.</p>
          ) : null
        )}
        {weighedItems.length === 0 ? (
          <p className="text-xs text-neutral-600 dark:text-neutral-400">No scale readings were recorded for this order.</p>
        ) : (
          <ul className="divide-y divide-neutral-100 dark:divide-slate-800">
            {weighedItems.map((it, idx) => (
              <li key={idx} className="py-2 flex items-start justify-between gap-3 text-sm">
                <span className="text-neutral-800 dark:text-neutral-200">{it.name}{it.cutStyle ? <span className="text-neutral-500"> · {it.cutStyle}</span> : null}</span>
                <span className="text-right shrink-0">
                  <span className="block text-neutral-900 dark:text-white font-semibold">{grams(it.packedGrams)} <span className="font-normal text-neutral-500">of {grams(it.orderedGrams)}</span></span>
                  {it.weightStatus === 'full' && <span className="text-xs text-emerald-700 dark:text-emerald-400">Full weight</span>}
                  {it.weightStatus === 'under' && <span className="text-xs text-neutral-600 dark:text-neutral-400">₹{it.refund} back</span>}
                  {it.weightStatus === 'unweighed' && <span className="text-xs text-neutral-500">Not weighed</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
        <h2 className="flex items-center gap-2 font-bold text-neutral-900 dark:text-white text-sm"><Thermometer className="w-4 h-4" /> Cold chain</h2>
        {p.coldChain.count === 0 ? (
          <p className="text-xs text-neutral-600 dark:text-neutral-400">No temperature readings were recorded for this order.</p>
        ) : (
          <>
            <p className={`text-sm font-semibold ${p.coldChain.allSafe ? 'text-emerald-700 dark:text-emerald-400' : 'text-neutral-800 dark:text-neutral-200'}`}>
              {p.coldChain.allSafe
                ? `Kept at or below ${p.coldChain.safeMaxC}°C at every check`
                : `${p.coldChain.count} readings between ${p.coldChain.min}°C and ${p.coldChain.max}°C (safe limit ${p.coldChain.safeMaxC}°C)`}
            </p>
            <ul className="text-xs text-neutral-700 dark:text-neutral-300 space-y-1">
              {p.coldChain.readings.map((r, idx) => (
                <li key={idx} className="flex justify-between gap-3">
                  <span>{fmtTime(r.at) || r.time || '—'} · {r.source}</span>
                  <span className={`font-semibold ${r.temp > p.coldChain.safeMaxC ? 'text-neutral-900 dark:text-white underline' : ''}`}>{r.temp}°C</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
        <h2 className="flex items-center gap-2 font-bold text-neutral-900 dark:text-white text-sm"><Clock className="w-4 h-4" /> Journey</h2>
        <ol className="space-y-2">
          {steps.map(([label, at]) => (
            <li key={label} className="flex items-center gap-3 text-sm">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${at ? 'bg-emerald-600' : 'bg-neutral-300 dark:bg-slate-700'}`} />
              <span className={at ? 'text-neutral-900 dark:text-white' : 'text-neutral-400'}>{label}</span>
              <span className="ml-auto text-xs text-neutral-500">{fmtTime(at) || ''}</span>
            </li>
          ))}
        </ol>
      </section>

      <p className="text-center text-xs text-neutral-500 px-4">
        Every reading here was recorded by the shop or rider while handling this order. BrisketBox never fills in missing data.
      </p>
      <div className="text-center">
        <button onClick={onNavigateHome} className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-slate-700 text-sm font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer">Shop at BrisketBox</button>
      </div>
    </div>
  );
};
