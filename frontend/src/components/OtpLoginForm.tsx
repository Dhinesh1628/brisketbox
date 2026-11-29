import { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import type { User } from '../types';

type Role = 'customer' | 'rider' | 'partner';

/**
 * "Login with OTP" (phone number + 6-digit SMS code). Renders nothing until the server reports that
 * OTP login is configured (MSG91 keys set), so it can ship before an SMS provider is connected.
 */
export default function OtpLoginForm({ role, onSuccess, tone = 'light' }: { role: Role; onSuccess?: (u: User) => void; tone?: 'light' | 'dark' }) {
  const { setAuthSession } = useAuth();
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getOtpConfig().then(c => setEnabled(Boolean(c.enabled))).catch(() => setEnabled(false));
  }, []);

  if (!enabled) return null;

  const dark = tone === 'dark';
  const input = `w-full px-3 py-2.5 rounded-xl border text-sm ${dark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-gray-200 text-gray-900'}`;

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className={`w-full py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${dark ? 'border-slate-600 text-gray-200 hover:bg-slate-800' : 'border-gray-300 text-gray-800 hover:bg-gray-50'}`}>
        <Smartphone className="w-4 h-4" /> Login with mobile OTP
      </button>
    );
  }

  const send = async () => {
    setBusy(true); setError(null); setInfo(null);
    try {
      const r = await api.sendOtp(phone, role);
      setInfo(r.message || 'Code sent.');
      setStep('code');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true); setError(null);
    try {
      const r = await api.verifyOtp(phone, code, role);
      setAuthSession(r.user, r.token);
      onSuccess?.(r.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`space-y-2.5 p-3 rounded-xl border ${dark ? 'border-slate-700' : 'border-gray-200'}`}>
      <div className={`text-xs font-bold ${dark ? 'text-gray-200' : 'text-gray-800'}`}>Login with mobile OTP</div>
      {step === 'phone' ? (
        <>
          <input className={input} inputMode="tel" autoComplete="tel" placeholder="10-digit mobile number" value={phone}
            onChange={e => setPhone(e.target.value)} aria-label="Mobile number"
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (!busy && phone.replace(/\D/g, '').length >= 10) send(); } }} />
          <button type="button" disabled={busy || phone.replace(/\D/g, '').length < 10} onClick={send}
            className="w-full py-2.5 bg-[#d11243] hover:bg-[#b80f3b] text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50">
            {busy ? 'Sending…' : 'Send code'}
          </button>
        </>
      ) : (
        <>
          {info && <div className={`text-[11px] ${dark ? 'text-gray-400' : 'text-gray-500'}`}>{info} It may take a minute to arrive.</div>}
          <input className={`${input} tracking-[0.4em] font-mono text-center`} inputMode="numeric" autoComplete="one-time-code" maxLength={6}
            placeholder="••••••" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} aria-label="6-digit code"
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (!busy && code.length === 6) verify(); } }} />
          <button type="button" disabled={busy || code.length !== 6} onClick={verify}
            className="w-full py-2.5 bg-[#d11243] hover:bg-[#b80f3b] text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50">
            {busy ? 'Verifying…' : 'Verify & sign in'}
          </button>
          <button type="button" onClick={() => { setStep('phone'); setCode(''); setError(null); }}
            className={`w-full text-[11px] font-bold cursor-pointer ${dark ? 'text-gray-400' : 'text-gray-500'}`}>
            Change number / resend
          </button>
        </>
      )}
      {error && <div className="text-[11px] font-bold text-rose-600">{error}</div>}
    </div>
  );
}
