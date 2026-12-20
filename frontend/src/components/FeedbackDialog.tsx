import React, { useEffect, useRef, useState } from 'react';

/** A short "how was it?" form. Answers appear in Admin > Reports. */
export const FeedbackDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rating) return setError('Choose a rating from 1 to 5.');
    setState('sending');
    setError('');
    try {
      const token = localStorage.getItem('brisketbox_token');
      const res = await fetch('/api/insights/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ rating, comment, page: window.location.pathname })
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || 'Could not send your feedback. Please try again.');
      setState('sent');
    } catch (err: any) {
      setError(err instanceof TypeError ? 'Could not reach BrisketBox. Check your internet and try again.' : err.message);
      setState('idle');
    }
  };

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="fb-title" className="m-auto w-[min(26rem,calc(100vw-1.5rem))] rounded-2xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 text-neutral-900 dark:text-white backdrop:bg-black/60">
      {state === 'sent' ? (
        <div className="space-y-4 text-center">
          <h2 id="fb-title" className="text-base font-black">Thank you</h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-300">Your feedback has reached our team.</p>
          <button type="button" onClick={onClose} className="min-h-[44px] px-6 rounded-xl bg-[#d11243] text-white text-xs font-bold cursor-pointer">Close</button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <h2 id="fb-title" className="text-base font-black">How was BrisketBox today?</h2>
          <div className="flex justify-between gap-2" role="group" aria-label="Rating from 1 to 5">
            {[1, 2, 3, 4, 5].map(n => (
              <button key={n} type="button" aria-pressed={rating === n} aria-label={`${n} out of 5`} onClick={() => setRating(n)}
                className={`flex-1 min-h-[48px] rounded-xl border text-xl cursor-pointer ${n <= rating ? 'border-[#d11243] text-[#d11243]' : 'border-neutral-300 dark:border-slate-600 text-neutral-400'}`}>★</button>
            ))}
          </div>
          <label className="block text-xs font-bold">Anything we should know? (optional)
            <textarea value={comment} onChange={e => setComment(e.target.value)} maxLength={1000} rows={4} className="mt-1 w-full rounded-xl border border-neutral-300 dark:border-slate-600 bg-transparent p-3 text-sm font-normal" />
          </label>
          <p className="text-[11px] text-neutral-500">For a problem with an order, use Help and support so we can reply.</p>
          {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="min-h-[44px] px-4 rounded-xl border border-neutral-300 dark:border-slate-600 text-xs font-bold cursor-pointer">Cancel</button>
            <button type="submit" disabled={state === 'sending'} className="min-h-[44px] px-5 rounded-xl bg-[#d11243] text-white text-xs font-bold cursor-pointer disabled:opacity-60">{state === 'sending' ? 'Sending…' : 'Send feedback'}</button>
          </div>
        </form>
      )}
    </dialog>
  );
};
