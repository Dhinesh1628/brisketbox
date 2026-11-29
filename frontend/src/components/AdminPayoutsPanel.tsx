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
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-2xs text-xs">
      <div className="p-4 border-b border-gray-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-extrabold text-sm text-gray-950 dark:text-white">Payout requests</div>
          <div className="text-[11px] text-gray-500">Pay the shop by UPI or bank transfer, then mark it paid with the transaction reference.</div>
        </div>
        <div className="flex gap-1" role="tablist">
          {(['PENDING', 'ALL'] as const).map(f => (
            <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
              className={`px-2.5 py-1 rounded-lg font-bold text-[11px] cursor-pointer ${filter === f ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900' : 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-gray-300'}`}>
              {f === 'PENDING' ? 'To pay' : 'All'}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="px-4 pt-3 text-rose-600 font-bold">{error}</div>}
      {payouts === null && <div className="p-4 text-gray-500">Loading…</div>}
      {payouts && payouts.length === 0 && <div className="p-4 text-gray-500">{filter === 'PENDING' ? 'Nothing to pay right now.' : 'No payout requests yet.'}</div>}

      {payouts && payouts.length > 0 && (
        <div className="divide-y divide-gray-100 dark:divide-slate-800">
          {payouts.map(p => (
            <div key={p.id} className="p-4 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-black text-sm text-gray-950 dark:text-white">₹{Number(p.amount).toLocaleString('en-IN')}</div>
                  <div className="text-gray-600 dark:text-gray-300 font-bold">{p.partnerName || p.partnerId}</div>
                  <div className="text-[11px] text-gray-500 font-mono">
                    {p.upiId ? `UPI: ${p.upiId}` : ''}
                    {p.upiId && p.bankAccountNumber ? ' · ' : ''}
                    {p.bankAccountNumber ? `${p.bankName || 'Bank'} A/C ${p.bankAccountNumber}${p.bankIfsc ? ` · IFSC ${p.bankIfsc}` : ''}` : ''}
                    {!p.upiId && !p.bankAccountNumber ? 'No payout account on file' : ''}
                  </div>
                  <div className="text-[10px] text-gray-400">Requested {p.createdAt ? new Date(p.createdAt).toLocaleString() : ''}</div>
                  {p.status === 'PROCESSED' && <div className="text-[11px] text-emerald-700 font-bold">Paid · ref {p.paymentReference}</div>}
                  {p.status === 'REJECTED' && <div className="text-[11px] text-rose-700 font-bold">Rejected · {p.adminNotes}</div>}
                </div>
                {p.status === 'PENDING' && (
                  <div className="flex gap-1.5">
                    <button onClick={() => { setActing({ id: p.id, mode: 'pay' }); setText(''); setError(null); }}
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[11px] cursor-pointer">Mark paid</button>
                    <button onClick={() => { setActing({ id: p.id, mode: 'reject' }); setText(''); setError(null); }}
                      className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-[11px] cursor-pointer">Reject</button>
                  </div>
                )}
              </div>

              {acting?.id === p.id && (
                <div className="flex flex-wrap items-center gap-2 bg-gray-50 dark:bg-slate-800 p-2.5 rounded-xl">
                  <input
                    autoFocus
                    value={text}
                    onChange={e => setText(e.target.value)}
                    placeholder={acting.mode === 'pay' ? 'UPI / bank transaction reference' : 'Reason for rejecting'}
                    className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <button disabled={busy || !text.trim()} onClick={submit}
                    className="px-3 py-1.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 rounded-lg font-bold text-[11px] cursor-pointer disabled:opacity-50">
                    {busy ? 'Saving…' : acting.mode === 'pay' ? 'Confirm paid' : 'Confirm reject'}
                  </button>
                  <button onClick={() => setActing(null)} className="px-2 py-1.5 text-gray-500 font-bold text-[11px] cursor-pointer">Cancel</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
