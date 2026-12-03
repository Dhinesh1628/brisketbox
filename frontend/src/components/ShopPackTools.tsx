import { useRef, useState, type ChangeEvent } from 'react';
import { Camera, Printer, Loader2, CalendarClock } from 'lucide-react';
import { api } from '../api';
import type { Order } from '../types';
import { compressImageTo500KB } from '../utils/imageCompressor';

/** Today's date in India (YYYY-MM-DD), matching the server's slot dates. */
const indiaToday = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
const slotDateOf = (o: Order) => /^\d{4}-\d{2}-\d{2}/.exec(o.deliverySlotId || '')?.[0] || null;
const isWaitingStage = (o: Order) => !o.lifecycleStatus || ['CONFIRMED', 'PENDING'].includes(String(o.lifecycleStatus).toUpperCase());

/**
 * A pre-order for a later day that the shop has not started. The server refuses to let the shop
 * start it before its delivery day, so it is listed in the pre-order plan, not with new orders.
 */
export function isUpcomingPreorder(o: Order): boolean {
  const date = slotDateOf(o);
  return Boolean(o.isPreorder && date && date > indiaToday() && isWaitingStage(o) && o.status !== 'Cancelled by Store');
}

const packGrams = (w?: string) => {
  const m = String(w || '').toLowerCase().match(/(\d+(?:\.\d+)?)\s*(kg|g)\b/);
  if (!m) return 500;
  return Math.round(parseFloat(m[1]) * (m[2] === 'kg' ? 1000 : 1));
};

const fmtDay = (date: string) =>
  new Date(`${date}T12:00:00+05:30`).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' });

/** Pre-orders grouped by delivery day, with the kilos of each cut to plan stock for. */
export function UpcomingPreordersPanel({ orders }: { orders: Order[] }) {
  const upcoming = orders.filter(isUpcomingPreorder);
  if (upcoming.length === 0) return null;

  const byDay = new Map<string, Order[]>();
  for (const o of upcoming) {
    const d = slotDateOf(o)!;
    byDay.set(d, [...(byDay.get(d) || []), o]);
  }
  const days = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
      <div className="flex items-center gap-2 font-black text-sm text-[#0f172a]">
        <CalendarClock className="w-4 h-4 text-emerald-600" />
        <span>Upcoming pre-orders ({upcoming.length})</span>
      </div>
      <p className="text-[11px] text-gray-500">Plan your stock. These open for cutting on their delivery day.</p>
      {days.map(([date, list]) => {
        const kilos = new Map<string, number>();
        for (const o of list) {
          for (const it of o.items || []) {
            const g = packGrams(it.netWeight || it.unit) * (Number(it.quantity) || 1);
            kilos.set(it.name, (kilos.get(it.name) || 0) + g);
          }
        }
        const event = list.find(o => o.specialDayName)?.specialDayName;
        return (
          <div key={date} className="border-t border-gray-100 pt-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-[#0f172a]">
              <span>{fmtDay(date)}{event ? ` · ${event}` : ''}</span>
              <span className="text-gray-500 font-semibold">{list.length} {list.length === 1 ? 'order' : 'orders'}</span>
            </div>
            <ul className="text-xs text-gray-700 space-y-0.5">
              {[...kilos.entries()].sort((a, b) => b[1] - a[1]).map(([name, g]) => (
                <li key={name} className="flex justify-between gap-3">
                  <span>{name}</span>
                  <span className="font-semibold">{(g / 1000).toFixed(g % 1000 === 0 ? 0 : 1)} kg</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** Take a photo of the packed order at the scale; the customer sees it on their tracking page. */
export function PackPhotoButton({ order, onUploaded }: { order: Order; onUploaded: (packPhotoId: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const dataUrl = await compressImageTo500KB(file, 300);
      const res = await api.uploadPackPhoto(order.id, dataUrl);
      onUploaded(res.packPhotoId);
    } catch (err: any) {
      setError(err.message || 'Could not upload the photo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        className="px-3 py-2 border border-gray-300 rounded-xl text-xs font-bold text-gray-800 hover:bg-gray-50 cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
      >
        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
        <span>{order.packPhotoId ? 'Retake pack photo' : 'Add pack photo'}</span>
      </button>
      <input ref={inputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFile} />
      {error && <span className="text-[11px] text-rose-700 mt-1">{error}</span>}
    </div>
  );
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Seal label with a QR code to the order's public freshness passport, opened for printing. */
export function SealLabelButton({ order }: { order: Order }) {
  const [busy, setBusy] = useState(false);
  if (!order.passportToken) return null;

  const print = async () => {
    // Open the window during the tap, or mobile browsers block it as a pop-up.
    const win = window.open('', '_blank', 'width=420,height=600');
    if (!win) { alert('Allow pop-ups for BrisketBox to print the label.'); return; }
    setBusy(true);
    try {
      // qrcode is CommonJS: the production build exposes it only as the default export.
      const mod = await import('qrcode');
      const QR = ((mod as unknown as { default?: typeof mod }).default ?? mod);
      const url = `${window.location.origin}/passport/${order.passportToken}`;
      const qr = await QR.toDataURL(url, { margin: 1, width: 240, errorCorrectionLevel: 'M' });
      const ref = escapeHtml(String(order.orderNumber || order.id));
      const seal = escapeHtml(order.sealTag || '');
      const packed = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
      win.document.write(`<!DOCTYPE html><html><head><title>Seal ${seal || ref}</title>
<style>body{font-family:system-ui,sans-serif;margin:0;padding:16px;text-align:center;color:#000}
.l{border:2px solid #000;border-radius:10px;padding:12px;max-width:300px;margin:0 auto}
h1{font-size:16px;margin:0 0 4px}p{margin:2px 0;font-size:12px}img{width:200px;height:200px}
.s{font-size:20px;font-weight:800;letter-spacing:1px;margin:6px 0}@media print{body{padding:0}}</style></head>
<body><div class="l"><h1>BrisketBox · Freshness passport</h1><p>Order #${ref}</p>${seal ? `<div class="s">${seal}</div>` : ''}
<img src="${qr}" alt="QR code"><p>Scan to see when it was cut, its weight and cold chain</p><p>Packed ${escapeHtml(packed)}</p></div>
<script>window.onload=function(){setTimeout(function(){window.print()},150)}</script></body></html>`);
      win.document.close();
    } catch {
      win.close();
      alert('Could not create the label. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={print}
      disabled={busy}
      className="px-3 py-2 border border-gray-300 rounded-xl text-xs font-bold text-gray-800 hover:bg-gray-50 cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
    >
      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
      <span>Print seal label</span>
    </button>
  );
}
