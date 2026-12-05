import React, { useEffect, useState } from 'react';
import { Archive } from 'lucide-react';
import { api, type FreshStartCounts } from '../api';

/** Takes all orders and customer accounts out of the shop (they are archived, not destroyed). */
export default function AdminFreshStartPanel({ onDone }: { onDone: () => void }) {
  const [counts, setCounts] = useState<FreshStartCounts | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => api.getFreshStartCounts().then(setCounts).catch((e: Error) => setError(e.message));
  useEffect(() => { load(); }, []);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    if (typed !== 'CLEAR' || busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await api.runFreshStart(typed);
      setMessage(`Done: ${res.removed.orders} orders and ${res.removed.customers} customer accounts archived.`);
      setTyped('');
      await load();
      onDone();
    } catch (err: any) {
      setError(err.message || 'Fresh start failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-[var(--ac-surface)] p-4 rounded-md border border-[var(--ac-border)] space-y-3 text-xs" data-testid="fresh-start-panel">
      <div className="flex items-center gap-2 font-bold text-[var(--ac-text-strong)]">
        <Archive className="w-4 h-4" />
        <span>Start fresh</span>
      </div>
      <p className="text-[var(--ac-muted)]">
        Removes every order and every customer account from the shop and keeps a copy in the database archive.
        Products, stock and staff accounts stay. Customers will have to sign up again.
      </p>
      {counts && (
        <p className="text-[var(--ac-text-strong)] font-semibold">
          {counts.orders} orders and {counts.customers} customer accounts will be archived.
          {counts.paidOrders > 0 && ` ${counts.paidOrders} of these orders are marked paid: settle any refunds first.`}
        </p>
      )}
      <form onSubmit={run} className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[var(--ac-muted)]">Type CLEAR to confirm</span>
          <input
            value={typed}
            onChange={e => setTyped(e.target.value.toUpperCase())}
            autoComplete="off"
            className="min-h-[44px] px-3 rounded border border-[var(--ac-border)] bg-[var(--ac-surface)] text-[var(--ac-text-strong)] text-base"
          />
        </label>
        <button
          type="submit"
          disabled={typed !== 'CLEAR' || busy}
          className="min-h-[44px] px-4 rounded bg-[#d11243] text-white font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {busy ? 'Working…' : 'Start fresh'}
        </button>
      </form>
      {message && <p role="status" className="font-semibold text-emerald-600">{message}</p>}
      {error && <p role="alert" className="font-semibold text-rose-600">{error}</p>}
    </div>
  );
}
