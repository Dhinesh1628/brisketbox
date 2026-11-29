import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react';
import { api, type ResetRole } from '../api';
import { SUPPORT_EMAIL } from '../config/support';

interface ForgotPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  role: ResetRole;
  /** Pre-fills the email / mobile field with whatever the user typed on the login form. */
  initialIdentifier?: string;
  /** Called after a successful reset so the login form can pre-fill the identifier. */
  onReset?: (identifier: string) => void;
}

const MIN_PASSWORD_LENGTH = 6;

/**
 * Forgot password: email/mobile -> 6-digit code (sent by SMS and/or email) -> new password.
 * Shared by the customer, rider, butcher and admin sign-in screens.
 */
export default function ForgotPasswordModal({ isOpen, onClose, role, initialIdentifier = '', onReset }: ForgotPasswordModalProps) {
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const firstField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStep('request'); setIdentifier(initialIdentifier); setCode(''); setPassword(''); setConfirm('');
    setInfo(null); setError(null); setUnavailable(false); setResendIn(0);
    api.getPasswordResetConfig().then(c => setUnavailable(!c.available)).catch(() => {});
    setTimeout(() => firstField.current?.focus(), 50);
    // Reset only when the dialog opens; the login form updating its own field afterwards
    // (onReset pre-fills it) must not send the dialog back to step one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn(s => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const trimmed = identifier.trim();
  const looksValid = trimmed.includes('@') ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) : trimmed.replace(/\D/g, '').length >= 10;

  const sendCode = async () => {
    if (!looksValid) { setError('Enter your registered email or 10-digit mobile number.'); return; }
    setBusy(true); setError(null); setInfo(null);
    try {
      const r = await api.requestPasswordReset(trimmed, role);
      setInfo(r.message);
      setStep('reset');
      setResendIn(30);
    } catch (err: any) {
      if (/not switched on/i.test(err.message || '')) setUnavailable(true);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitReset = async () => {
    if (code.length !== 6) { setError('Enter the 6-digit code.'); return; }
    if (password.length < MIN_PASSWORD_LENGTH) { setError(`Your new password must be at least ${MIN_PASSWORD_LENGTH} characters.`); return; }
    if (password !== confirm) { setError('The two passwords do not match.'); return; }
    setBusy(true); setError(null);
    try {
      await api.resetPassword(trimmed, code, password, role);
      setStep('done');
      onReset?.(trimmed);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const input = 'w-full px-3.5 py-2.5 rounded-xl bg-white border border-gray-300 text-gray-900 text-sm focus:outline-none focus:border-[#d11243]';
  const primary = 'w-full py-2.5 rounded-xl bg-[#d11243] hover:bg-[#b80f3b] text-white text-sm font-bold cursor-pointer disabled:opacity-50 transition';

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Reset password">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl p-5 space-y-4 text-gray-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-[#d11243] flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-base">Reset your password</h2>
              <p className="text-xs text-gray-500">
                {step === 'request' ? "We'll send a 6-digit code to your registered mobile or email."
                  : step === 'reset' ? 'Enter the code and choose a new password.'
                  : 'All set.'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {unavailable && step === 'request' && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
            Reset codes aren't switched on yet, so we can't send one right now.{' '}
            {SUPPORT_EMAIL
              ? <>Email <a className="font-bold underline" href={`mailto:${SUPPORT_EMAIL}?subject=Password%20reset`}>{SUPPORT_EMAIL}</a> and we'll reset it for you.</>
              : <>Contact BrisketBox support and we'll reset it for you.</>}
          </div>
        )}

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-px" /> <span>{error}</span>
          </div>
        )}

        {step === 'request' && (
          <form className="space-y-3" onSubmit={e => { e.preventDefault(); e.stopPropagation(); if (!busy) sendCode(); }}>
            <label className="block text-xs font-bold text-gray-700">
              Registered email or mobile number
              <input ref={firstField} className={`${input} mt-1`} value={identifier} onChange={e => setIdentifier(e.target.value)}
                placeholder="name@example.com or 98XXXXXXXX" autoComplete="username" inputMode="email" />
            </label>
            <button type="submit" disabled={busy || unavailable} className={primary}>{busy ? 'Sending…' : 'Send code'}</button>
          </form>
        )}

        {step === 'reset' && (
          <form className="space-y-3" onSubmit={e => { e.preventDefault(); e.stopPropagation(); if (!busy) submitReset(); }}>
            {info && <p className="text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-xl p-2.5">{info}</p>}
            <label className="block text-xs font-bold text-gray-700">
              6-digit code
              <input className={`${input} mt-1 tracking-[0.4em] font-mono text-center`} value={code} maxLength={6}
                onChange={e => setCode(e.target.value.replace(/\D/g, ''))} inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" />
            </label>
            <label className="block text-xs font-bold text-gray-700">
              New password
              <input className={`${input} mt-1`} type="password" value={password} onChange={e => setPassword(e.target.value)}
                autoComplete="new-password" placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`} />
            </label>
            <label className="block text-xs font-bold text-gray-700">
              Confirm new password
              <input className={`${input} mt-1`} type="password" value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" />
            </label>
            <button type="submit" disabled={busy} className={primary}>{busy ? 'Saving…' : 'Set new password'}</button>
            <div className="flex items-center justify-between text-xs">
              <button type="button" className="text-gray-500 hover:text-gray-800 font-semibold cursor-pointer" onClick={() => { setStep('request'); setError(null); }}>
                Change email / mobile
              </button>
              <button type="button" disabled={resendIn > 0 || busy} onClick={sendCode}
                className="text-[#d11243] font-bold cursor-pointer disabled:text-gray-400 disabled:cursor-default">
                {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}
              </button>
            </div>
          </form>
        )}

        {step === 'done' && (
          <div className="space-y-3 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <p className="text-sm font-bold">Password changed</p>
            <p className="text-xs text-gray-500">Sign in with your new password.</p>
            <button type="button" onClick={onClose} className={primary}>Back to sign in</button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
