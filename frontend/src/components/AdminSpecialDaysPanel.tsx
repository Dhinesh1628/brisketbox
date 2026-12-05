import { useEffect, useState, type FormEvent } from 'react';
import { CalendarClock, Trash2, Plus } from 'lucide-react';
import { api, type SpecialDay } from '../api';
import { SwipeConfirmModal } from './SwipeConfirmModal';

const fmtDay = (date: string) =>
  new Date(`${date}T12:00:00+05:30`).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Festival / Sunday pre-booking days. Customers see the name on that day's slots, orders for the
 * day are pre-orders (cut fresh on the day), and an optional per-slot cap overrides the normal one.
 */
export default function AdminSpecialDaysPanel() {
  const [days, setDays] = useState<SpecialDay[]>([]);
  const [removeTarget, setRemoveTarget] = useState<SpecialDay | null>(null);
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [cap, setCap] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () => api.getSpecialDays().then(setDays).catch(() => setDays([]));
  useEffect(() => { load(); }, []);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const capNum = cap.trim() ? Number(cap) : null;
    if (capNum !== null && (!Number.isInteger(capNum) || capNum < 1 || capNum > 500)) {
      setError('Orders per slot must be a whole number from 1 to 500, or left empty.');
      return;
    }
    setBusy(true);
    try {
      await api.addSpecialDay({ date, name: name.trim(), maxOrdersPerSlot: capNum });
      setDate(''); setName(''); setCap('');
      await load();
    } catch (err: any) {
      setError(err.message || 'Could not add the day.');
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = async () => {
    if (!removeTarget) return;
    try {
      await api.deleteSpecialDay(removeTarget.id);
      await load();
    } catch (err: any) {
      setError(err.message || 'Could not remove the day.');
      throw err;
    }
  };

  const input = 'px-2.5 py-1.5 rounded border border-[var(--ac-border)] bg-[var(--ac-surface)] text-[var(--ac-text-strong)] text-xs';

  return (
    <div className="bg-[var(--ac-surface)] p-4 rounded-md border border-[var(--ac-border)] shadow-2xs space-y-3 text-xs">
      <div className="flex items-center gap-2 font-bold text-[var(--ac-text-strong)]">
        <CalendarClock className="w-4 h-4" />
        <span>Festival and pre-booking days</span>
      </div>
      <p className="text-[var(--ac-muted)]">Customers can book these days in advance. Orders are cut fresh on the day; set a per-slot limit if shops need one.</p>

      <form onSubmit={add} className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[var(--ac-muted)]">Date</span>
          <input type="date" required value={date} onChange={e => setDate(e.target.value)} className={input} />
        </label>
        <label className="flex flex-col gap-1 flex-1 min-w-[140px]">
          <span className="text-[var(--ac-muted)]">Name</span>
          <input required minLength={2} maxLength={40} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Bakrid" className={input} />
        </label>
        <label className="flex flex-col gap-1 w-28">
          <span className="text-[var(--ac-muted)]">Orders per slot</span>
          <input inputMode="numeric" value={cap} onChange={e => setCap(e.target.value)} placeholder="Normal" className={input} />
        </label>
        <button type="submit" disabled={busy} className="px-3 py-1.5 rounded bg-[var(--ac-text-strong)] text-[var(--ac-surface)] font-bold cursor-pointer flex items-center gap-1 disabled:opacity-60">
          <Plus className="w-3.5 h-3.5" /> Add day
        </button>
      </form>
      {error && <p className="text-rose-600 font-semibold">{error}</p>}

      {days.length === 0 ? (
        <p className="text-[var(--ac-muted)]">No upcoming festival days.</p>
      ) : (
        <ul className="divide-y divide-[var(--ac-border)]">
          {days.map(d => (
            <li key={d.id} className="py-2 flex items-center justify-between gap-3">
              <span className="text-[var(--ac-text-strong)]">
                <strong>{d.name}</strong> · {fmtDay(d.date)}{d.maxOrdersPerSlot ? ` · ${d.maxOrdersPerSlot} orders per slot` : ''}
              </span>
              <button onClick={() => setRemoveTarget(d)} aria-label={`Remove ${d.name}`} className="p-1.5 rounded hover:bg-[var(--ac-border)] cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <SwipeConfirmModal
        isOpen={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={confirmRemove}
        badge="Remove Festival Day"
        title={`Remove ${removeTarget?.name || ''}?`}
        description={removeTarget ? `${fmtDay(removeTarget.date)} • Orders already booked are not changed.` : ''}
        swipeLabel="Slide right to remove →"
        cancelLabel="Keep Festival Day"
      />
    </div>
  );
}
