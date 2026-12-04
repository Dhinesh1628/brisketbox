import { useEffect, useState } from 'react';
import { MailCheck } from 'lucide-react';
import { api } from '../api';

interface EmailCodeFieldProps {
  email: string;
  code: string;
  onCodeChange: (code: string) => void;
  /** 'glass' for the dark customer sign-in pop-up, 'light' for the butcher form, 'orange' for the rider app. */
  tone?: 'light' | 'glass' | 'orange';
}

/**
 * "Verify your email" step for sign-up forms: sends a 6-digit code to the address and collects it.
 * Renders nothing while the server doesn't require email verification (email sending not set up).
 */
export default function EmailCodeField({ email, code, onCodeChange, tone = 'light' }: EmailCodeFieldProps) {
  const [required, setRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    // If the setting can't be read, show the step: the server decides, and the live site always requires it.
    api.getEmailVerificationConfig().then(c => setRequired(c.verificationRequired !== false)).catch(() => setRequired(true));
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn(s => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  // Editing the email after a code was sent means the old code no longer applies.
  useEffect(() => {
    if (sentTo && email.trim().toLowerCase() !== sentTo) { setSentTo(null); onCodeChange(''); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email]);

  if (!required) return null;

  const glass = tone === 'glass';
  const orange = tone === 'orange';
  const send = async () => {
    const target = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(target)) { setError('Enter your email address first.'); return; }
    setBusy(true); setError(null);
    try {
      await api.sendEmailVerificationCode(target);
      setSentTo(target);
      setResendIn(30);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const box = glass ? 'p-3 rounded-2xl bg-white/10 border border-white/25 text-white' : 'p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-800';
  const inputCls = glass
    ? 'flex-1 min-w-0 px-4 py-2 rounded-full bg-white/10 border border-white/30 text-white placeholder-slate-300 text-xs tracking-[0.3em] font-mono outline-none focus:border-white'
    : `flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-sm tracking-[0.3em] font-mono focus:outline-none ${orange ? 'focus:border-orange-500' : 'focus:border-[#d11243]'}`;

  return (
    <div className={`${box} space-y-2 text-xs`}>
      <div className="flex items-center gap-1.5 font-bold">
        <MailCheck className="w-4 h-4 shrink-0" />
        <span>Verify your email</span>
      </div>
      <p className={glass ? 'text-slate-200 text-[11px]' : 'text-slate-500 text-[11px]'}>
        {sentTo ? `Enter the 6-digit code we emailed to ${sentTo}. Check Spam if you don't see it.` : "We'll email you a 6-digit code to confirm this address is yours."}
      </p>
      <div className="flex items-center gap-2">
        {sentTo && (
          <input className={inputCls} value={code} onChange={e => onCodeChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" aria-label="Email verification code" />
        )}
        <button type="button" onClick={send} disabled={busy || resendIn > 0}
          className={`${sentTo ? '' : 'w-full'} shrink-0 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60 ${glass ? 'bg-white text-slate-900' : orange ? 'bg-orange-500 hover:bg-orange-600 text-white' : 'bg-[#d11243] hover:bg-[#b80f3b] text-white'}`}>
          {busy ? 'Sending…' : resendIn > 0 ? `Resend in ${resendIn}s` : sentTo ? 'Resend' : 'Send code'}
        </button>
      </div>
      {error && <p className={glass ? 'text-rose-200 font-semibold' : 'text-rose-700 font-semibold'}>{error}</p>}
    </div>
  );
}
