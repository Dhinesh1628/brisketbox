import React, { useEffect, useState } from 'react';
import { consent, loadAnalytics, setConsent } from '../utils/analytics';

export const PRIVACY_CHOICES_EVENT = 'bb:privacy-choices';

/** Asks before Google Analytics runs. Shows nothing until an admin has set a measurement ID. */
export const ConsentBanner: React.FC<{ onOpenPrivacy: () => void }> = ({ onOpenPrivacy }) => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let available = false;
    loadAnalytics().then(id => { available = Boolean(id); if (available && consent() === null) setOpen(true); });
    const reopen = () => setOpen(true);
    window.addEventListener(PRIVACY_CHOICES_EVENT, reopen);
    return () => window.removeEventListener(PRIVACY_CHOICES_EVENT, reopen);
  }, []);

  if (!open) return null;
  const choose = (choice: 'yes' | 'no') => { setConsent(choice); setOpen(false); };
  return (
    <div role="dialog" aria-label="Analytics cookies" className="fixed z-[120] bottom-3 inset-x-3 sm:left-auto sm:max-w-sm rounded-2xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-2xl">
      <p className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
        May we use Google Analytics cookies to see which pages help and which do not?{' '}
        <button type="button" onClick={onOpenPrivacy} className="underline underline-offset-2 cursor-pointer">Privacy policy</button>
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => choose('no')} className="min-h-[44px] rounded-xl border border-neutral-300 dark:border-slate-600 text-xs font-bold text-neutral-900 dark:text-white cursor-pointer">No thanks</button>
        <button type="button" onClick={() => choose('yes')} className="min-h-[44px] rounded-xl bg-[#d11243] text-white text-xs font-bold cursor-pointer">Allow</button>
      </div>
    </div>
  );
};
