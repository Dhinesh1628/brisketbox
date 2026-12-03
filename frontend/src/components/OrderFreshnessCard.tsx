import { Scale, Camera, ShieldCheck, Users, CalendarClock, CheckCircle2 } from 'lucide-react';
import type { Order } from '../types';

const grams = (g: number | null) => (g === null ? '—' : g >= 1000 ? `${(g / 1000).toFixed(g % 1000 === 0 ? 0 : 2)} kg` : `${g} g`);

/**
 * Customer view of what the shop recorded: the photo of the packed order, the honest weight
 * receipt (with any automatic refund), a link to the public freshness passport, and the
 * pre-order / building-group badges. Shows nothing that has not been recorded yet.
 */
export default function OrderFreshnessCard({ order }: { order: Order }) {
  const report = order.weightReport || null;
  const hasAnything = Boolean(order.packPhotoId || report || order.passportToken || order.isPreorder || order.groupOrderId);
  if (!hasAnything) return null;

  return (
    <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-gray-200 dark:border-slate-800 shadow-sm space-y-4">
      <h4 className="text-xs font-black uppercase tracking-wider text-gray-950 dark:text-white flex items-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
        <span>Packed for you</span>
      </h4>

      {(order.isPreorder || order.groupOrderId) && (
        <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
          {order.isPreorder && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-gray-100 dark:bg-slate-800 text-gray-800 dark:text-gray-200">
              <CalendarClock className="w-3.5 h-3.5" /> Pre-order{order.specialDayName ? ` · ${order.specialDayName}` : ''}: cut fresh on the day
            </span>
          )}
          {order.groupOrderId && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-gray-100 dark:bg-slate-800 text-gray-800 dark:text-gray-200">
              <Users className="w-3.5 h-3.5" /> Building group{order.groupBuilding ? ` · ${order.groupBuilding}` : ''}
            </span>
          )}
        </div>
      )}

      {order.packPhotoId && (
        <figure className="rounded-2xl overflow-hidden border border-gray-200 dark:border-slate-800">
          <img
            src={`/api/pack-photos/${order.packPhotoId}`}
            alt="Your order photographed at the shop when it was packed"
            className="w-full max-h-80 object-cover bg-gray-100 dark:bg-slate-800"
            loading="lazy"
          />
          <figcaption className="flex items-center gap-1.5 px-3 py-2 text-[11px] text-gray-600 dark:text-gray-400">
            <Camera className="w-3.5 h-3.5" /> Photographed at the shop when it was packed
          </figcaption>
        </figure>
      )}

      {report && report.items.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-gray-900 dark:text-white">
            <Scale className="w-3.5 h-3.5" /> Weight receipt
          </div>
          {report.allFull ? (
            <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" /> Everything was packed at full weight.
            </p>
          ) : report.totalRefund > 0 ? (
            <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">
              Some cuts came out a little under weight, so ₹{report.totalRefund} was refunded to you automatically.
            </p>
          ) : null}
          <ul className="divide-y divide-gray-100 dark:divide-slate-800 text-xs">
            {report.items.map((it, idx) => (
              <li key={`${it.productId}_${idx}`} className="py-1.5 flex items-start justify-between gap-3">
                <span className="text-gray-800 dark:text-gray-200">{it.name}</span>
                <span className="text-right shrink-0">
                  <span className="font-semibold text-gray-900 dark:text-white">{grams(it.packedGrams)}</span>
                  <span className="text-gray-500"> of {grams(it.orderedGrams)}</span>
                  {it.status === 'full' && <span className="block text-[11px] text-emerald-700 dark:text-emerald-400">Full weight</span>}
                  {it.status === 'under' && it.refund > 0 && <span className="block text-[11px] text-gray-600 dark:text-gray-400">₹{it.refund} refunded</span>}
                  {it.status === 'unweighed' && <span className="block text-[11px] text-gray-500">Not weighed</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {order.passportToken && (
        <a
          href={`/passport/${order.passportToken}`}
          className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 text-xs font-bold text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-slate-800"
        >
          <span className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-emerald-600" /> Open the freshness passport</span>
          <span className="text-gray-500 font-normal">Also on the seal QR code</span>
        </a>
      )}
    </div>
  );
}
