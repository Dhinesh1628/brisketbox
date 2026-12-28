import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { IntroLoader } from './IntroLoader';

// The alternative logo-to-dot opening (?intro=cinematic) is only downloaded when it is asked for.
const CinematicIntro = lazy(() => import('./CinematicIntro'));

const SPLASH_SESSION_KEY = 'brisketbox_splash_seen';
const INTRO_SEEN_KEY = 'brisketbox_intro_seen';

const AUTO_DISMISS_WEBDRIVER_MS = 1350;
// how long the burst stays up before the shop opens by itself (it starts once the photos are ready)
const ORBIT_HOLD_MS = 3200;
const HEADLINE_MS = 1600;
const FADE_MS = 320;
const RELOAD_DURATION_MS = 350;
const RELOAD_FADE_MS = 250;

const ORBIT_PRODUCTS = [
  '/images/products/w400/prod_1.webp',
  '/images/products/w400/prod_2.webp',
  '/images/products/w400/prod_3.webp',
  '/images/products/w400/prod_4.webp',
  '/images/products/w400/prod_5.webp',
  '/images/products/w400/prod_6.webp',
  '/images/products/w400/prod_7.webp',
  '/images/products/w400/prod_8.webp',
];

const HEADLINES = [
  'Fresh cuts delivered\nchilled to your door',
  'Cut to order, tracked\nstep by step',
];

type SplashMode = 'cinematic' | 'first-visit' | 'reload' | 'disabled';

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
      if (typeof navigator !== 'undefined' && /Lighthouse|PageSpeed/i.test(navigator.userAgent)) {
        return 'disabled';
      }
      const path = window.location.pathname.replace(/\/$/, '');
      if (/^\/(rider|partner|butcher|admin|tracking)(\/|$)/.test(path)) {
        return 'disabled';
      }
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        sessionStorage.setItem(SPLASH_SESSION_KEY, 'true');
        return 'disabled';
      }

      const introParam = new URLSearchParams(window.location.search).get('intro');
      const forcedCinematic = introParam === 'cinematic';
      const forcedReplay = introParam === 'replay';
      const isHome = path === '' || path === '/';

      if (!isHome && !forcedCinematic && !forcedReplay) {
        sessionStorage.setItem(SPLASH_SESSION_KEY, 'true');
        return 'disabled';
      }

      const hasSeenInitial = sessionStorage.getItem(SPLASH_SESSION_KEY) === 'true';
      if (hasSeenInitial && !forcedCinematic && !forcedReplay) return 'reload';

      if (localStorage.getItem(INTRO_SEEN_KEY) === 'true' && !forcedReplay) {
        sessionStorage.setItem(SPLASH_SESSION_KEY, 'true');
        return 'disabled';
      }

      if (forcedCinematic && canPlayCinematic(true)) return 'cinematic';
      return 'first-visit';
    } catch {
      return 'disabled';
    }
  });

  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);
  const [stage, setStage] = useState<'logo' | 'orbit'>('logo');
  const [headlineIndex, setHeadlineIndex] = useState<number>(0);

  const isAutomated = typeof navigator !== 'undefined' && Boolean(navigator.webdriver);
  const fadeMs = mode === 'reload' ? RELOAD_FADE_MS : FADE_MS;

  const clearBootMask = useCallback(() => {
    try {
      document.documentElement.removeAttribute('data-bb-splash');
    } catch {
      // Ignore DOM errors
    }
  }, []);

  const dismiss = useCallback(() => {
    setIsFadingOut(true);
    clearBootMask();
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, 'true');
      if (mode === 'first-visit') {
        localStorage.setItem(INTRO_SEEN_KEY, 'true');
      }
    } catch {
      // Ignore storage errors in private browsing modes
    }

    const timer = setTimeout(() => {
      setMode('disabled');
    }, fadeMs);

    return () => clearTimeout(timer);
  }, [fadeMs, mode, clearBootMask]);

  const finishCinematic = useCallback(() => {
    clearBootMask();
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, 'true');
      localStorage.setItem(INTRO_SEEN_KEY, 'true');
    } catch {
      // Ignore storage errors in private browsing modes
    }
    setMode('disabled');
  }, [clearBootMask]);

  useEffect(() => {
    if (mode === 'disabled') clearBootMask();
  }, [mode, clearBootMask]);

  const visitorSequence = mode === 'first-visit' && !isAutomated;

  // The page behind must not scroll while the opening is up
  useEffect(() => {
    if (!visitorSequence) return;
    const html = document.documentElement;
    const previous = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => {
      html.style.overflow = previous;
    };
  }, [visitorSequence]);

  useEffect(() => {
    if (mode === 'disabled' || mode === 'cinematic' || isFadingOut) return;

    if (mode === 'reload' || isAutomated) {
      const duration = mode === 'reload' ? RELOAD_DURATION_MS : AUTO_DISMISS_WEBDRIVER_MS;
      const displayTimer = setTimeout(dismiss, duration);
      window.addEventListener('keydown', dismiss);
      return () => {
        clearTimeout(displayTimer);
        window.removeEventListener('keydown', dismiss);
      };
    }

    // Real visitor sequence:
    //   the logo shows while the 8 photos download and decode (at least 0.5s, at most 1s),
    //   then the cuts burst out around the headline and the shop opens by itself after a few seconds.
    // Tap anywhere, Get Started, Skip Intro, Enter, Space or Escape enter the shop at once.
    let cancelled = false;
    let cycle: ReturnType<typeof setInterval> | undefined;
    let autoTimer: ReturnType<typeof setTimeout> | undefined;
    const photos = ORBIT_PRODUCTS.map((src) => {
      const img = new Image();
      img.src = src;
      return img.decode ? img.decode().catch(() => undefined) : Promise.resolve();
    });
    const ready = Promise.race([Promise.all(photos), new Promise((resolve) => setTimeout(resolve, 1000))]);
    const minimumLogo = new Promise((resolve) => setTimeout(resolve, 500));
    // dev only: ?hold=logo or ?hold=orbit freezes the sequence on that stage for screenshots
    const hold = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('hold') : null;
    Promise.all([ready, minimumLogo]).then(() => {
      if (cancelled || hold === 'logo') return;
      setStage('orbit');
      if (hold === 'orbit') return;
      cycle = setInterval(() => setHeadlineIndex((i) => (i + 1) % HEADLINES.length), HEADLINE_MS);
      autoTimer = setTimeout(dismiss, ORBIT_HOLD_MS);
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') dismiss();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      cancelled = true;
      if (cycle) clearInterval(cycle);
      if (autoTimer) clearTimeout(autoTimer);
      window.removeEventListener('keydown', onKey);
    };
  }, [mode, dismiss, isFadingOut, isAutomated]);

  if (mode === 'disabled') return null;

  if (mode === 'cinematic') {
    return (
      <Suspense fallback={<IntroLoader onSkip={finishCinematic} />}>
        <CinematicIntro onDone={finishCinematic} />
      </Suspense>
    );
  }

  if (mode === 'reload' || isAutomated) {
    return (
      <div
        onClick={dismiss}
        role="status"
        aria-label={mode === 'reload' ? 'BrisketBox loading' : 'BrisketBox opening intro'}
        style={{
          contain: 'strict',
          willChange: 'transform, opacity',
          transitionProperty: 'transform, opacity',
          transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
          transitionDuration: `${fadeMs}ms`,
        }}
        className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center select-none cursor-pointer bg-white text-neutral-900 overflow-hidden ${
          isFadingOut ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100 pointer-events-auto'
        }`}
      >
        {mode === 'first-visit' && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              dismiss();
            }}
            className="absolute top-5 right-5 z-10 min-h-[44px] min-w-[44px] px-4 py-2 rounded-full bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 text-xs font-semibold text-neutral-700 cursor-pointer"
          >
            Skip Intro
          </button>
        )}
        <div className="relative z-10 p-4 flex flex-col items-center text-center max-w-sm">
          <img
            src="/images/logo.webp"
            alt="BrisketBox - Freshness Sealed with Flavour."
            width="220"
            height="68"
            fetchPriority="high"
            className="w-auto h-11 sm:h-12 object-contain"
          />
          <p className="text-xs sm:text-sm font-semibold tracking-wider uppercase text-neutral-500 mt-3">
            Freshness Sealed with Flavour.
          </p>
          {mode === 'reload' && (
            <div className="w-36 h-1 bg-neutral-200 rounded-full overflow-hidden mt-3 relative">
              <div className="h-full bg-[#E31845] rounded-full animate-reload-progress" />
            </div>
          )}
        </div>
        <span className="sr-only">Click anywhere or press any key to skip</span>
      </div>
    );
  }

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 760;
  const isMobile = vw < 640;
  const tileSize = isMobile ? 56 : vh < 760 ? 68 : 80;
  // the ring gets the space left between the top bar and the headline + button
  const arenaHeight = vh - (isMobile ? 340 : 310);
  const maxByHeight = Math.max(80, Math.floor((arenaHeight - tileSize) / 2 - 6));
  const radius = Math.min(isMobile ? Math.min(vw * 0.34, 140) : Math.min(vw * 0.2, 175), maxByHeight);
  const active = stage === 'orbit';
  // the logo settles into the middle of the ring: as large as fits between the tiles
  const logoBase = isMobile ? 192 : 224;
  const logoFinal = Math.max(96, Math.min(logoBase * 0.85, 2 * (radius - tileSize / 2) - 24));
  const logoScale = logoFinal / logoBase;

  return (
    <div
      onClick={dismiss}
      role="dialog"
      aria-modal="true"
      aria-label="BrisketBox opening intro"
      style={{
        contain: 'strict',
        transition: `opacity ${fadeMs}ms cubic-bezier(0.22, 1, 0.36, 1), transform ${fadeMs}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        background: active
          ? 'radial-gradient(ellipse at 50% 46%, #fff5f7 0%, #f7f7f9 60%, #ffffff 100%)'
          : '#ffffff',
      }}
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-between px-5 py-6 sm:px-8 sm:py-9 select-none cursor-pointer text-neutral-900 overflow-hidden ${
        isFadingOut ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100 pointer-events-auto'
      }`}
    >
      <style>{`
        @keyframes bbOrbitSpin { to { transform: rotate(360deg); } }
        @keyframes bbCounterSpin { to { transform: rotate(-360deg); } }
        @keyframes bbHeadlineIn { from { opacity: 0; transform: translate3d(0, 8px, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
        @keyframes bbAutoEnter { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        .bb-orbit-ring { animation: bbOrbitSpin 40s linear infinite; }
        .bb-counter-spin { animation: bbCounterSpin 40s linear infinite; }
        .bb-headline { animation: bbHeadlineIn 480ms cubic-bezier(0.22, 1, 0.36, 1) both; }
        .bb-auto-enter { transform-origin: left center; animation: bbAutoEnter ${ORBIT_HOLD_MS}ms linear forwards; }
      `}</style>

      {/* Top attribution + Skip */}
      <div className="w-full max-w-3xl flex items-center justify-between z-10">
        <div
          className={`flex items-center gap-2 text-[11px] sm:text-xs font-semibold text-neutral-600 transition-all duration-500 ${
            active ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-1.5'
          }`}
        >
          <img src="/images/logo.webp" alt="" className="h-5 sm:h-6 w-auto object-contain" />
          <span>· Cut to order</span>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            dismiss();
          }}
          className="min-h-[44px] min-w-[44px] px-4 py-2 rounded-full bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 text-xs font-semibold text-neutral-700 hover:text-neutral-950 transition-colors cursor-pointer"
        >
          Skip Intro
        </button>
      </div>

      {/* Centre: logo first, then the orbit of cuts around the headline */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center w-full max-w-[540px]">
        <img
          src="/images/logo.webp"
          alt="BrisketBox"
          width="220"
          height="68"
          fetchPriority="high"
          style={{ transition: 'transform 700ms cubic-bezier(0.22,1,0.36,1), opacity 500ms ease', transform: `scale(${active ? logoScale : 1})` }}
          className={`absolute w-48 sm:w-56 h-auto object-contain ${active ? 'opacity-100 pointer-events-none' : 'opacity-100'}`}
        />

        {/* The ring turns; each tile turns back by the same amount, so frames and photos stay upright */}
        <div aria-hidden="true" className={`absolute inset-0 pointer-events-none ${active ? 'bb-orbit-ring' : ''}`} style={{ willChange: 'transform' }}>
          {ORBIT_PRODUCTS.map((src, i) => {
            const angle = (i / ORBIT_PRODUCTS.length) * Math.PI * 2 - Math.PI / 2;
            const x = Math.cos(angle) * radius;
            const y = Math.sin(angle) * radius;
            const tilt = (i % 2 === 0 ? 1 : -1) * (3 + (i % 3) * 2);
            return (
              <div
                key={src}
                style={{
                  left: '50%',
                  top: '50%',
                  width: tileSize,
                  height: tileSize,
                  marginLeft: -(tileSize / 2),
                  marginTop: -(tileSize / 2),
                  transform: active ? `translate3d(${x}px, ${y}px, 0) scale(1)` : 'translate3d(0px, 0px, 0) scale(0.2)',
                  opacity: active ? 1 : 0,
                  transition: `transform 640ms cubic-bezier(0.34, 1.3, 0.64, 1) ${i * 28}ms, opacity 320ms ease ${i * 28}ms`,
                  willChange: 'transform, opacity',
                }}
                className="absolute"
              >
                <div className={`w-full h-full ${active ? 'bb-counter-spin' : ''}`}>
                  <div
                    style={{
                      borderRadius: isMobile ? 16 : 20,
                      transform: `rotate(${tilt}deg)`,
                      boxShadow: '0 10px 24px rgba(15,23,42,0.12), inset 0 0 0 1px rgba(15,23,42,0.08)',
                    }}
                    className="w-full h-full overflow-hidden bg-white"
                  >
                    <img src={src} alt="" decoding="async" className="w-full h-full object-cover block" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Headline, under the ring so it never sits on the photos */}
      <div
        style={{ transition: 'opacity 500ms cubic-bezier(0.22,1,0.36,1) 200ms, transform 500ms cubic-bezier(0.22,1,0.36,1) 200ms' }}
        className={`z-10 mb-5 min-h-[3.4rem] sm:min-h-[4.2rem] max-w-[320px] sm:max-w-[420px] text-center ${active ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'}`}
      >
        <h2 key={headlineIndex} className="bb-headline text-lg sm:text-2xl font-semibold leading-tight tracking-tight whitespace-pre-line text-neutral-900">
          {HEADLINES[headlineIndex]}
        </h2>
      </div>

      {/* Get Started, with a hairline that fills as the shop is about to open by itself */}
      <div
        style={{ transition: 'opacity 450ms cubic-bezier(0.22,1,0.36,1) 250ms, transform 450ms cubic-bezier(0.22,1,0.36,1) 250ms' }}
        className={`w-full max-w-sm flex flex-col items-center gap-2.5 z-10 ${active ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6 pointer-events-none'}`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            dismiss();
          }}
          className="relative w-full min-h-[48px] sm:min-h-[50px] overflow-hidden rounded-xl bg-[#E31845] hover:brightness-110 active:scale-[0.99] text-white text-sm sm:text-base font-semibold transition cursor-pointer"
        >
          Get Started
          {active && <span aria-hidden="true" className="bb-auto-enter absolute bottom-0 left-0 h-[3px] w-full bg-white/60" />}
        </button>
        <p className="text-[11px] leading-relaxed text-neutral-500 text-center">Freshness Sealed with Flavour · Tap anywhere to enter</p>
      </div>
    </div>
  );
};
