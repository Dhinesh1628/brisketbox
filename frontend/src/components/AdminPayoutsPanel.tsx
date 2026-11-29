import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';

type Payout = {
  id: string;
  partnerId: string;
  partnerName?: string;
  amount: number;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  upiId?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'PROCESSED';
  paymentReference?: string;
  adminNotes?: string;
  createdAt?: string;
  processedAt?: string;
};

/**
 * Manual payout settlement: the admin transfers the money by UPI / bank outside the app,
 * then records it here with the transaction reference (or rejects with a reason).
 */
export default function AdminPayoutsPanel() {
  const [payouts, setPayouts] = useState<Payout[] | null>(null);
  const [filter, setFilter] = useState<'PENDING' | 'ALL'>('PENDING');
  const [acting, setActing] = useState<{ id: string; mode: 'pay' | 'reject' } | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setPayouts(null);
    try {
      setPayouts(await api.getAdminPayoutRequests(filter === 'PENDING' ? 'PENDING' : undefined));
    } catch (err: any) {
      setError(err.message || 'Could not load payout requests');
      setPayouts([]);
    }
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  const submit = async () => {
    if (!acting) return;
    setBusy(true);
    setError(null);
    try {
      await api.settleAdminPayout(acting.id, acting.mode === 'pay'
        ? { status: 'PROCESSED', paymentReference: text.trim() }
        : { status: 'REJECTED', adminNotes: text.trim() });
      setActing(null);
      setText('');
      await load();
    } catch (err: any) {
      setError(err.message || 'Could not update payout');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-[var(--ac-surface)] rounded-md border border-[var(--ac-border)] text-xs">
      <div className="p-4 border-b border-[var(--ac-border)] flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-semibold text-sm text-[var(--ac-text-strong)]">Payout requests</div>
          <div className="text-xs text-[var(--ac-muted)]">Pay the shop by UPI or bank transfer, then mark it paid with the transaction reference.</div>
        </div>
        <div className="flex items-center gap-1 bg-[var(--ac-raised)] p-0.5 rounded-md border border-[var(--ac-border)]" role="tablist">
          {(['PENDING', 'ALL'] as const).map(f => (
            <button
              key={f}
              role="tab"
              aria-selected={filter === f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1 rounded text-xs font-semibold transition cursor-pointer ${
                filter === f
                  ? 'bg-[var(--ac-surface)] text-[var(--ac-text-strong)] border border-[var(--ac-border)] shadow-xs'
                  : 'text-[var(--ac-muted)] hover:text-[var(--ac-text-strong)]'
              }`}
            >
              {f === 'PENDING' ? 'To pay' : 'All'}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="px-4 pt-3 text-[var(--ac-red-text)] font-semibold">{error}</div>}
      {payouts === null && <div className="p-4 text-[var(--ac-muted)]">Loading…</div>}
      {payouts && payouts.length === 0 && <div className="p-4 text-[var(--ac-muted)]">{filter === 'PENDING' ? 'Nothing to pay right now.' : 'No payout requests yet.'}</div>}

      {payouts && payouts.length > 0 && (
        <div className="divide-y divide-[var(--ac-border)]">
          {payouts.map(p => (
            <div key={p.id} className="p-4 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-mono font-semibold text-sm text-[var(--ac-text-strong)]">₹{Number(p.amount).toLocaleString('en-IN')}</div>
                  <div className="text-[var(--ac-text)] font-medium">{p.partnerName || p.partnerId}</div>
                  <div className="text-[11px] text-[var(--ac-muted)] font-mono">
                    {p.upiId ? `UPI: ${p.upiId}` : ''}
                    {p.upiId && p.bankAccountNumber ? ' · ' : ''}
                    {p.bankAccountNumber ? `${p.bankName || 'Bank'} A/C ${p.bankAccountNumber}${p.bankIfsc ? ` · IFSC ${p.bankIfsc}` : ''}` : ''}
                    {!p.upiId && !p.bankAccountNumber ? 'No payout account on file' : ''}
                  </div>
                  <div className="text-[10px] text-[var(--ac-muted)]">Requested {p.createdAt ? new Date(p.createdAt).toLocaleString() : ''}</div>
                  {p.status === 'PROCESSED' && <div className="text-xs text-[var(--ac-green-text)] font-semibold">Paid · ref {p.paymentReference}</div>}
                  {p.status === 'REJECTED' && <div className="text-xs text-[var(--ac-red-text)] font-semibold">Rejected · {p.adminNotes}</div>}
                </div>
                {p.status === 'PENDING' && (
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => { setActing({ id: p.id, mode: 'pay' }); setText(''); setError(null); }}
                      className="px-2.5 py-1 rounded border border-[var(--ac-green-border)] text-[var(--ac-green-text)] hover:bg-[var(--ac-green-bg)] font-semibold text-xs transition cursor-pointer"
                    >
                      Mark paid
                    </button>
                    <button
                      onClick={() => { setActing({ id: p.id, mode: 'reject' }); setText(''); setError(null); }}
                      className="px-2.5 py-1 rounded border border-[var(--ac-red-border)] text-[var(--ac-red-text)] hover:bg-[var(--ac-red-bg)] font-semibold text-xs transition cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>

              {acting?.id === p.id && (
                <div className="flex flex-wrap items-center gap-2 bg-[var(--ac-raised)] border border-[var(--ac-border)] p-2.5 rounded-md">
                  <input
                    autoFocus
                    value={text}
                    onChange={e => setText(e.target.value)}
                    placeholder={acting.mode === 'pay' ? 'UPI / bank transaction reference' : 'Reason for rejecting'}
                    className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded border border-[var(--ac-border)] bg-[var(--ac-surface)] text-[var(--ac-text-strong)] placeholder:text-[var(--ac-muted)]"
                  />
                  <button
                    disabled={busy || !text.trim()}
                    onClick={submit}
                    className="px-3 py-1.5 bg-[var(--ac-surface)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] hover:bg-[var(--ac-raised)] rounded font-semibold text-xs cursor-pointer disabled:opacity-50 shadow-xs"
                  >
                    {busy ? 'Saving…' : acting.mode === 'pay' ? 'Confirm paid' : 'Confirm reject'}
                  </button>
                  <button
                    onClick={() => setActing(null)}
                    className="px-2.5 py-1.5 text-[var(--ac-muted)] hover:text-[var(--ac-text-strong)] font-medium text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
