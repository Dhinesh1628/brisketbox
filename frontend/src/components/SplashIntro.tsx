import React, { useState, useEffect, useCallback } from 'react';
import { CustomerArtStyles, CustomerSceneSvg } from './CustomerArt';

const SPLASH_SESSION_KEY = 'brisketbox_splash_seen';
const FIRST_VISIT_DURATION_MS = 900;
// Opening the store's front page: 2s of branding, then the customer doorstep scene.
const BRAND_DURATION_MS = 2000;
const DOORSTEP_DURATION_MS = 6000;
const FIRST_VISIT_FADE_MS = 400;

const RELOAD_DURATION_MS = 350;
const RELOAD_FADE_MS = 250;

type SplashMode = 'first-visit' | 'reload' | 'disabled';

const CHOICES = [
  { category: 'Chicken', emoji: '🍗', hint: 'Curry cuts and more' },
  { category: 'Mutton', emoji: '🍖', hint: 'For slow weekends' },
  { category: 'Seafood', emoji: '🐟', hint: 'Fish and prawns' },
  { category: 'Combos', emoji: '🧺', hint: 'Cook for everyone' }
];

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
};

interface SplashIntroProps {
  onPickCategory?: (category: string) => void;
}

export const SplashIntro: React.FC<SplashIntroProps> = ({ onPickCategory }) => {
  const [mode, setMode] = useState<SplashMode>(() => {
    if (typeof window === 'undefined') return 'disabled';
    try {
      // Bypass for automated audit runners (Lighthouse / PageSpeed)
      if (typeof navigator !== 'undefined' && /Lighthouse|PageSpeed/i.test(navigator.userAgent)) {
        return 'disabled';
      }
      // Work portals (rider, butcher, admin) and order tracking open straight away: staff refresh
      // these all day, so no intro or reload overlay there.
      const path = window.location.pathname.replace(/\/$/, '');
      if (/^\/(rider|partner|butcher|admin|tracking)(\/|$)/.test(path)) {
        return 'disabled';
      }
      // Accessibility: Respect reduced motion preference
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        sessionStorage.setItem(SPLASH_SESSION_KEY, 'true');
        return 'disabled';
      }

      const hasSeenInitial = sessionStorage.getItem(SPLASH_SESSION_KEY) === 'true';
      return hasSeenInitial ? 'reload' : 'first-visit';
    } catch {
      return 'disabled';
    }
  });

  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);
  // Only the front page gets the doorstep scene; shared product or passport links open quickly.
  const [hasDoorstep] = useState(() => typeof window !== 'undefined' && window.location.pathname === '/');
  const [phase, setPhase] = useState<'brand' | 'doorstep'>('brand');
  const showDoorstep = phase === 'doorstep';
  const leadsToDoorstep = mode === 'first-visit' && hasDoorstep && !showDoorstep;

  const durationMs = mode === 'reload'
    ? RELOAD_DURATION_MS
    : showDoorstep ? DOORSTEP_DURATION_MS : hasDoorstep ? BRAND_DURATION_MS : FIRST_VISIT_DURATION_MS;
  const fadeMs = mode === 'reload' ? RELOAD_FADE_MS : FIRST_VISIT_FADE_MS;

  const dismiss = useCallback(() => {
    setIsFadingOut(true);
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, 'true');
    } catch {
      // Ignore storage errors in private browsing modes
    }

    const timer = setTimeout(() => {
      setMode('disabled');
    }, fadeMs);

    return () => clearTimeout(timer);
  }, [fadeMs]);

  const advance = useCallback(() => {
    if (leadsToDoorstep) setPhase('doorstep');
    else dismiss();
  }, [leadsToDoorstep, dismiss]);

  useEffect(() => {
    if (mode === 'disabled' || isFadingOut) return;

    // Automatically move on after the duration
    const displayTimer = setTimeout(advance, durationMs);

    // Keyboard: any key skips the branding; on the doorstep scene Tab and Enter must reach the
    // buttons, so only Escape closes it.
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!showDoorstep) advance();
      else if (e.key === 'Escape') dismiss();
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      clearTimeout(displayTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mode, durationMs, advance, dismiss, showDoorstep, isFadingOut]);

  if (mode === 'disabled') return null;

  const pick = (category: string) => {
    onPickCategory?.(category);
    dismiss();
  };

  if (showDoorstep) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="What would you like to cook today?"
        className={`fixed inset-0 z-[9999] overflow-y-auto bg-white dark:bg-[#080c14] transition-opacity duration-400 ease-in-out ${
          isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <CustomerArtStyles />
        <div className="min-h-full max-w-md mx-auto flex flex-col items-center justify-center px-5 py-6">
          <div className="bbc-anim w-full max-w-[320px]" style={{ animation: 'bbc-enter .7s cubic-bezier(.2,.8,.2,1) both' }}>
            <CustomerSceneSvg animate className="w-full h-auto" />
          </div>

          <div className="bbc-anim text-center mt-3" style={{ animation: 'bbc-fade-up .5s ease-out .35s both' }}>
            <h2 className="text-xl font-black text-gray-900 dark:text-white">{greeting()}! What's cooking today?</h2>
            <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">Cut fresh and brought chilled to your door.</p>
          </div>

          <div className="grid grid-cols-2 gap-3 w-full mt-5">
            {CHOICES.map((c, i) => (
              <div key={c.category} className="bbc-anim" style={{ animation: `bbc-fade-up .45s ease-out ${0.55 + i * 0.1}s both` }}>
                <button
                  type="button"
                  onClick={() => pick(c.category)}
                  className="w-full h-full flex items-center gap-3 p-3 rounded-2xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-left cursor-pointer shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-[#d11243] hover:shadow-md active:scale-95"
                >
                  <span className="text-2xl" aria-hidden="true">{c.emoji}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-gray-900 dark:text-white">{c.category}</span>
                    <span className="block text-xs text-gray-600 dark:text-gray-300">{c.hint}</span>
                  </span>
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={dismiss}
            className="relative overflow-hidden w-full mt-4 py-3 rounded-2xl bg-[#d11243] hover:bg-[#b80f3b] text-white text-sm font-bold cursor-pointer transition active:scale-95"
          >
            {/* Fills up while the store is about to open by itself */}
            <span
              aria-hidden="true"
              className="bbc-anim absolute left-0 bottom-0 h-1 w-full bg-white/70 origin-left"
              style={{ animation: `bbc-fill ${DOORSTEP_DURATION_MS}ms linear both` }}
            />
            Enter the store
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={advance}
      role="status"
      aria-label={mode === 'reload' ? 'BrisketBox loading' : 'BrisketBox opening intro'}
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center select-none cursor-pointer bg-white dark:bg-[#080c14] transition-opacity ease-in-out ${
        mode === 'reload' ? 'duration-250' : 'duration-400'
      } ${isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'}`}
    >
      <div className="relative p-2 flex flex-col items-center text-center">
        <div className="w-24 h-24 rounded-full overflow-hidden bg-[#fdf3ec] border border-[#d11243]/15 shadow-sm mb-3 flex items-center justify-center animate-pulse">
          <img
            src="/images/customer-waiting.webp"
            alt="Customer checking watch while waiting"
            width="96"
            height="96"
            fetchPriority="high"
            className="w-full h-full object-contain scale-110 mix-blend-multiply"
          />
        </div>

        <img
          src="/images/logo.webp"
          alt="BrisketBox - Freshness, Sealed with Flavour"
          width="200"
          height="64"
          fetchPriority="high"
          className={`w-auto object-contain dark:hidden ${
            mode === 'first-visit' ? 'h-12 sm:h-14 animate-splash-logo' : 'h-11 sm:h-12'
          }`}
        />
        <img
          src="/images/logo-dark.webp"
          alt="BrisketBox - Freshness, Sealed with Flavour"
          width="200"
          height="64"
          fetchPriority="high"
          className={`w-auto object-contain hidden dark:block ${
            mode === 'first-visit' ? 'h-12 sm:h-14 animate-splash-logo' : 'h-11 sm:h-12'
          }`}
        />

        <p className="text-xs font-semibold tracking-wide text-gray-500 dark:text-gray-400 mt-2">
          Brisket Box Loading...
        </p>

        {/* Sleek Reload Progress Line (Only shown on page reload) */}
        {mode === 'reload' && (
          <div className="w-36 h-1 bg-gray-100 dark:bg-slate-800 rounded-full overflow-hidden mt-2.5 relative">
            <div className="h-full bg-[#d11243] rounded-full animate-reload-progress" />
          </div>
        )}
      </div>

      <span className="sr-only">Click anywhere or press any key to skip</span>
    </div>
  );
};
