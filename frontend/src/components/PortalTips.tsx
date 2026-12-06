import React, { useState } from 'react';
import { X } from 'lucide-react';

interface PortalTipsProps {
  /** Remembers, per app, that the person already closed the card. */
  storageKey: string;
  title: string;
  steps: string[];
}

/** A short "how this works" card shown on Home until it is closed once. */
export const PortalTips: React.FC<PortalTipsProps> = ({ storageKey, title, steps }) => {
  const [closed, setClosed] = useState(() => {
    try { return localStorage.getItem(storageKey) === '1'; } catch { return false; }
  });
  if (closed) return null;
  const close = () => {
    try { localStorage.setItem(storageKey, '1'); } catch { /* private mode: it will just show again next visit */ }
    setClosed(true);
  };
  return (
    <section className="relative bg-white rounded-2xl border border-rose-200 shadow-sm p-4" aria-label={title}>
      <button onClick={close} aria-label="Close tips" className="absolute top-2.5 right-2.5 p-1.5 rounded-full text-slate-400 hover:bg-slate-100 cursor-pointer">
        <X className="w-4 h-4" />
      </button>
      <h2 className="font-black text-sm text-slate-900 pr-8">{title}</h2>
      <ol className="mt-2 space-y-1.5">
        {steps.map((step, i) => (
          <li key={step} className="flex items-start gap-2.5 text-xs text-slate-600">
            <span className="w-5 h-5 rounded-full bg-[#d11243] text-white text-[10px] font-black flex items-center justify-center shrink-0">{i + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <button onClick={close} className="mt-3 w-full py-2.5 rounded-xl bg-[#d11243] hover:bg-[#b80f3b] text-white text-xs font-bold cursor-pointer">Got it</button>
    </section>
  );
};
