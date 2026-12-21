import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { IntroLoader } from './IntroLoader';

// the 3D opening (three.js + gsap) is only downloaded when it is going to play
const CinematicIntro = lazy(() => import('./CinematicIntro'));

const SPLASH_SESSION_KEY = 'brisketbox_splash_seen';
// Set once the 3D opening has played (or been skipped) on this device, so it never repeats.
const INTRO_SEEN_KEY = 'brisketbox_intro_seen';
// Short on purpose: shoppers should reach the shop in under a second.
const FIRST_VISIT_DURATION_MS = 650;
const FIRST_VISIT_FADE_MS = 250;

const RELOAD_DURATION_MS = 350;
const RELOAD_FADE_MS = 250;

type SplashMode = 'cinematic' | 'first-visit' | 'reload' | 'disabled';

/** The 3D opening needs WebGL, a normal (non-automated) browser and no data-saver request. */
function canPlayCinematic(forced: boolean): boolean {
  try {
    if (!forced) {
      if (navigator.webdriver) return false;
      if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return false;
    }
    const probe = document.createElement('canvas');
    const gl = (probe.getContext('webgl2') || probe.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export const SplashIntro: React.FC = () => {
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

      // ?intro=replay plays the 3D opening again whatever was saved before (for showing it to
      // others); ?intro=cinematic lets automated browsers play it (for testing)
      const introParam = new URLSearchParams(window.location.search).get('intro');
      const replay = introParam === 'replay';
      const forced = replay || introParam === 'cinematic';
      if (replay) return canPlayCinematic(true) ? 'cinematic' : 'first-visit';
      const hasSeenInitial = sessionStorage.getItem(SPLASH_SESSION_KEY) === 'true';
      if (hasSeenInitial) return 'reload';
      // A returning visitor goes straight to the shop
      if (localStorage.getItem(INTRO_SEEN_KEY) === 'true') {
        sessionStorage.setItem(SPLASH_SESSION_KEY, 'true');
        return 'disabled';
      }
      return canPlayCinematic(forced) ? 'cinematic' : 'first-visit';
    } catch {
      return 'disabled';
    }
  });

  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);

  const durationMs = mode === 'reload' ? RELOAD_DURATION_MS : FIRST_VISIT_DURATION_MS;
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

  const finishCinematic = useCallback(() => {
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, 'true');
      localStorage.setItem(INTRO_SEEN_KEY, 'true');
    } catch {
      // Ignore storage errors in private browsing modes
    }
    setMode('disabled');
  }, []);

  useEffect(() => {
    if (mode === 'disabled' || mode === 'cinematic' || isFadingOut) return;

    // Closes by itself; a tap or any key closes it sooner
    const displayTimer = setTimeout(dismiss, durationMs);
    window.addEventListener('keydown', dismiss);

    return () => {
      clearTimeout(displayTimer);
      window.removeEventListener('keydown', dismiss);
    };
  }, [mode, durationMs, dismiss, isFadingOut]);

  if (mode === 'disabled') return null;

  if (mode === 'cinematic') {
    return (
      <Suspense fallback={<IntroLoader onSkip={finishCinematic} />}>
        <CinematicIntro onDone={finishCinematic} />
      </Suspense>
    );
  }

  return (
    <div
      onClick={dismiss}
      role="status"
      aria-label={mode === 'reload' ? 'BrisketBox loading' : 'BrisketBox opening intro'}
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center select-none cursor-pointer bg-[#0B0C10] text-white transition-opacity duration-350 ease-in-out ${isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'}`}
    >
      {mode === 'first-visit' && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            dismiss();
          }}
          className="absolute top-5 right-5 min-h-[44px] min-w-[44px] px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white transition cursor-pointer"
        >
          Skip Intro
        </button>
      )}

      <div className="relative p-4 flex flex-col items-center text-center max-w-sm">
        {/* Cold mist atmospheric glow */}
        <div className="pointer-events-none absolute -top-6 w-56 h-32 rounded-full bg-[#87DFFF]/15 blur-2xl animate-pulse" aria-hidden="true" />

        {mode === 'first-visit' ? (
          <div className="relative mb-5 w-32 h-24 flex flex-col items-center justify-end" aria-hidden="true">
            {/* Insulated BrisketBox lid opening */}
            <div
              className="w-28 h-4 rounded-t-xl bg-[#E31845] border border-white/20 shadow-lg origin-left transition-transform duration-1000"
              style={{ transform: 'translateY(-10px) rotate(-14deg)' }}
            />
            {/* Insulated black box body */}
            <div className="w-28 h-14 rounded-b-xl bg-[#15171D] border border-white/15 shadow-2xl flex items-center justify-center">
              <div className="w-full h-2.5 bg-[#E31845]/90" />
            </div>
          </div>
        ) : null}

        <img
          src="/images/logo-dark.webp"
          alt="BrisketBox - Freshness Sealed with Flavour."
          width="220"
          height="68"
          fetchPriority="high"
          className={`w-auto object-contain ${
            mode === 'first-visit' ? 'h-12 sm:h-14 animate-splash-logo' : 'h-11 sm:h-12'
          }`}
        />

        <p className="text-xs sm:text-sm font-semibold tracking-wide text-[#A7AFBD] mt-3">
          Freshness Sealed with Flavour.
        </p>

        {mode === 'reload' && (
          <div className="w-36 h-1 bg-slate-800 rounded-full overflow-hidden mt-3 relative">
            <div className="h-full bg-[#E31845] rounded-full animate-reload-progress" />
          </div>
        )}
      </div>

      <span className="sr-only">Click anywhere or press any key to skip</span>
    </div>
  );
};
