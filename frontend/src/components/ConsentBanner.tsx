import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { consent, loadAnalytics, setConsent } from '../utils/analytics';

export const PRIVACY_CHOICES_EVENT = 'bb:privacy-choices';

/**
 * Asks before Google Analytics runs. Shows nothing until an admin has set a measurement ID.
 * A slim bar along the bottom edge: it never sits over the photograph, the cut selector or the
 * purchase buttons, and both choices are the same size and weight.
 */
export const ConsentBanner: React.FC<{ onOpenPrivacy: () => void }> = ({ onOpenPrivacy }) => {
  const [open, setOpen] = useState(false);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let available = false;
    loadAnalytics().then(id => { available = Boolean(id); if (available && consent() === null) setOpen(true); });
    const reopen = () => setOpen(true);
    window.addEventListener(PRIVACY_CHOICES_EVENT, reopen);
    return () => window.removeEventListener(PRIVACY_CHOICES_EVENT, reopen);
  }, []);

  // Tell the rest of the page how tall the bar is, so the support launcher and the page end clear of it.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!open || !bar.current) { root.style.removeProperty('--bb-consent-h'); return; }
    const set = () => root.style.setProperty('--bb-consent-h', `${bar.current?.offsetHeight ?? 0}px`);
    set();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(set) : null;
    ro?.observe(bar.current);
    return () => { ro?.disconnect(); root.style.removeProperty('--bb-consent-h'); };
  }, [open]);

  if (!open) return null;
  const choose = (choice: 'yes' | 'no') => { setConsent(choice); setOpen(false); };
  const button = 'min-h-[44px] sm:min-h-[38px] min-w-[104px] px-4 rounded-lg border border-[#191919] bg-white hover:bg-[#F2EFE8] text-[13px] font-semibold text-[#191919] cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#191919]';
  return (
    <div
      ref={bar}
      role="dialog"
      aria-label="Analytics cookies"
      style={{ paddingBottom: 'calc(0.375rem + env(safe-area-inset-bottom, 0px))', fontFamily: "Manrope, 'Segoe UI', system-ui, sans-serif" }}
      className="fixed z-[120] bottom-0 inset-x-0 border-t border-[#E2DED5] bg-white pt-1.5 px-4 sm:px-6"
    >
      <div className="mx-auto max-w-7xl flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6">
        <p className="flex-1 text-[13px] leading-snug text-[#191919]">
          Optional Google Analytics cookies help us see which pages work. Off unless you accept.{' '}
          <button type="button" onClick={onOpenPrivacy} className="underline underline-offset-2 cursor-pointer text-[#62635F] hover:text-[#191919]">Privacy policy</button>
        </p>
        <div className="flex gap-2 sm:shrink-0">
          <button type="button" onClick={() => choose('no')} className={`${button} flex-1 sm:flex-none`}>Reject</button>
          <button type="button" onClick={() => choose('yes')} className={`${button} flex-1 sm:flex-none`}>Accept</button>
        </div>
      </div>
    </div>
  );
};
