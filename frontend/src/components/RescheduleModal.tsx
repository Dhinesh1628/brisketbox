import { useEffect, useMemo, useState } from 'react';
import { X, Loader2 } from 'lucide-react';
import { api, type DeliverySlotItem } from '../api';
import type { Order } from '../types';

const dayKey = (s: DeliverySlotItem) => s.dayLabel || (s.isToday ? 'Today' : 'Tomorrow');

/** Pick a new scheduled slot for an order (server enforces the 2-hour / 2-times policy). */
export default function RescheduleModal({ order, onClose, onDone }: { order: Order; onClose: () => void; onDone: (o: Order) => void }) {
  const [slots, setSlots] = useState<DeliverySlotItem[] | null>(null);
  const [day, setDay] = useState('');
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getDeliverySlots()
      .then(d => {
        const list = (d.slots || []).filter(s => !s.isFull && s.id !== order.deliverySlotId);
        setSlots(list);
        setDay(list[0] ? dayKey(list[0]) : '');
      })
      .catch(() => setError('Could not load delivery slots.'));
  }, [order.deliverySlotId]);

  // A week of slots is grouped by day, so the list stays short.
  const days = useMemo(() => [...new Set((slots || []).map(dayKey))], [slots]);
  const daySlots = (slots || []).filter(s => dayKey(s) === day);
  const selectedSlot = (slots || []).find(s => s.id === selected) || null;

  const submit = async () => {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.rescheduleOrder(order.id, selected);
      onDone(res.order);
    } catch (err: any) {
      setError(err.message || 'Could not reschedule.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-3" role="dialog" aria-modal="true" aria-label="Reschedule delivery" onClick={onClose}>
      <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl p-4 space-y-3 max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div>
            <div className="font-black text-sm text-gray-950 dark:text-white">Reschedule delivery</div>
            <div className="text-[11px] text-gray-500">Current: {order.deliverySlot}. Free until 2 hours before your slot, up to 2 times.</div>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
        {slots === null && !error && <div className="flex items-center gap-2 text-xs text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Loading slots…</div>}
        {slots && slots.length === 0 && <div className="text-xs text-gray-500">No other slots are available right now.</div>}
        {slots && slots.length > 0 && (
          <>
            <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Delivery day">
              {days.map(d => {
                const event = (slots || []).find(s => dayKey(s) === d && s.event)?.event;
                return (
                  <button
                    key={d}
                    type="button"
                    role="tab"
                    aria-selected={day === d}
                    onClick={() => setDay(d)}
                    className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${day === d ? 'bg-gray-950 dark:bg-white text-white dark:text-gray-900' : 'border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-gray-300'}`}
                  >
                    {d}{event ? ` · ${event}` : ''}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label="Available slots">
              {daySlots.map(s => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={selected === s.id}
                  onClick={() => setSelected(s.id)}
                  className={`text-left px-3 py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${selected === s.id ? 'border-[#d11243] ring-1 ring-[#d11243] bg-rose-50 dark:bg-rose-950/30' : 'border-gray-200 dark:border-slate-700'}`}
                >
                  {s.label}
                  {typeof s.availableCapacity === 'number' && <span className="ml-2 font-normal text-gray-500">{s.availableCapacity} left</span>}
                </button>
              ))}
            </div>
            {selectedSlot?.isPreorder && (
              <div className="text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg px-2.5 py-1.5">
                Pre-order day: the shop cuts your order fresh on the delivery day.
              </div>
            )}
          </>
        )}
        {error && <div className="text-xs font-bold text-rose-600">{error}</div>}
        <button
          type="button"
          onClick={submit}
          disabled={!selected || busy}
          className="w-full py-2.5 bg-[#d11243] hover:bg-[#b80f3b] text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Move my delivery'}
        </button>
      </div>
    </div>
  );
}
