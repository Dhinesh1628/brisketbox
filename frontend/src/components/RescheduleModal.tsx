import { useEffect, useState } from 'react';
import { X, Loader2 } from 'lucide-react';
import { api } from '../api';
import type { Order } from '../types';

type Slot = { id: string; label: string; isFull?: boolean; availableCapacity?: number };

/** Pick a new scheduled slot for an order (server enforces the 2-hour / 2-times policy). */
export default function RescheduleModal({ order, onClose, onDone }: { order: Order; onClose: () => void; onDone: (o: Order) => void }) {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getDeliverySlots()
      .then(d => setSlots(((d as any).slots || []).filter((s: Slot) => !s.isFull && s.id !== order.deliverySlotId)))
      .catch(() => setError('Could not load delivery slots.'));
  }, [order.deliverySlotId]);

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
          <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label="Available slots">
            {slots.map(s => (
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
