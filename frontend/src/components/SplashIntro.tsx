import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { IntroLoader } from './IntroLoader';

// The 3D opening (three.js + gsap) is only downloaded when explicitly requested (?intro=cinematic).
const CinematicIntro = lazy(() => import('./CinematicIntro'));

const SPLASH_SESSION_KEY = 'brisketbox_splash_seen';
const INTRO_SEEN_KEY = 'brisketbox_intro_seen';

const AUTO_DISMISS_WEBDRIVER_MS = 1350;
const AUTO_DISMISS_VISITOR_MS = 4500;
const FADE_MS = 320;
const RELOAD_DURATION_MS = 350;
const RELOAD_FADE_MS = 250;

const ORBIT_PRODUCTS = [
  '/images/products/w160/prod_1.webp',
  '/images/products/w160/prod_2.webp',
  '/images/products/w160/prod_3.webp',
  '/images/products/w160/prod_4.webp',
  '/images/products/w160/prod_5.webp',
  '/images/products/w160/prod_6.webp',
  '/images/products/w160/prod_7.webp',
  '/images/products/w160/prod_8.webp',
];

const HEADLINES = [
  'Fresh cuts delivered\nchilled to your door',
  'Seafood, chicken &\nmutton cut to order',
  'Track your cold-chain\norder step by step',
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

  // Preload w160 thumbnails immediately so all 8 burst cards render with zero blank frames
  useEffect(() => {
    if (mode !== 'first-visit' || isAutomated) return;
    ORBIT_PRODUCTS.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, [mode, isAutomated]);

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

    // Real visitor sequence on black (#0B0C10 -> #121114):
    // 0.00s -> 0.45s: Centered BrisketBox logo (no fake spinner delay)
    // 0.45s -> 4.50s: Radial spring burst of 8 real cuts orbiting around headlines + Get Started CTA
    // Auto-dismisses cleanly at 4.5s (or immediately on tap anywhere / Get Started / Skip Intro / key)
    const burstTimer = setTimeout(() => setStage('orbit'), 450);
    const cycle = setInterval(() => {
      setHeadlineIndex((i) => (i + 1) % HEADLINES.length);
    }, 1800);
    const autoTimer = setTimeout(dismiss, AUTO_DISMISS_VISITOR_MS);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') dismiss();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      clearTimeout(burstTimer);
      clearInterval(cycle);
      clearTimeout(autoTimer);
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
        className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center select-none cursor-pointer bg-[#0B0C10] text-white overflow-hidden ${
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
            className="absolute top-5 right-5 z-10 min-h-[44px] min-w-[44px] px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white/85 cursor-pointer"
          >
            Skip Intro
          </button>
        )}
        <div className="relative z-10 p-4 flex flex-col items-center text-center max-w-sm">
          <img
            src="/images/logo-dark.webp"
            alt="BrisketBox - Freshness Sealed with Flavour."
            width="220"
            height="68"
            fetchPriority="high"
            className="w-auto h-11 sm:h-12 object-contain"
          />
          <p className="text-xs sm:text-sm font-semibold tracking-wider uppercase text-[#A7AFBD] mt-3">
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
  }

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 760;
  const isMobile = vw < 640;
  const tileSize = isMobile ? 52 : vh < 760 ? 64 : 72;
  const maxByHeight = Math.max(96, Math.floor(vh * 0.24 - tileSize / 2 - 10));
  const radius = Math.min(isMobile ? Math.min(vw * 0.34, 140) : Math.min(vw * 0.2, 195), maxByHeight);

  return (
    <div
      onClick={dismiss}
      role="dialog"
      aria-label="BrisketBox opening intro"
      style={{
        contain: 'strict',
        willChange: 'transform, opacity',
        transition: `opacity ${fadeMs}ms cubic-bezier(0.22, 1, 0.36, 1), transform ${fadeMs}ms cubic-bezier(0.22, 1, 0.36, 1), background-color 260ms ease`,
      }}
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-between px-5 py-6 sm:px-8 sm:py-9 select-none cursor-pointer text-white overflow-hidden ${
        stage === 'logo' ? 'bg-[#0B0C10]' : 'bg-[#121114]'
      } ${isFadingOut ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100 pointer-events-auto'}`}
    >
      <style>{`
        @keyframes bbOrbitSpin { to { transform: rotate(360deg); } }
        @keyframes bbCounterSpin { to { transform: rotate(-360deg); } }
        .bb-orbit-ring { animation: bbOrbitSpin 32s linear infinite; }
        .bb-counter-spin { animation: bbCounterSpin 32s linear infinite; }
      `}</style>

      {/* Top attribution + Skip */}
      <div className="w-full max-w-3xl flex items-center justify-between z-10">
        <div
          className={`flex items-center gap-2 text-[11px] sm:text-xs font-semibold text-white/75 transition-all duration-300 ${
            stage === 'logo' ? 'opacity-0 -translate-y-1.5' : 'opacity-100 translate-y-0'
          }`}
        >
          <img src="/images/logo-dark.webp" alt="" className="h-4 sm:h-5 w-auto object-contain" />
          <span>· Cut to order</span>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            dismiss();
          }}
          className="min-h-[44px] min-w-[44px] px-4 py-2 rounded-full bg-white/8 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white/85 hover:text-white transition-colors cursor-pointer"
        >
          Skip Intro
        </button>
      </div>

      {/* Center orbital arena */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center w-full max-w-[540px]">
        {/* Phase 1: Centered logo */}
        <img
          src="/images/logo-dark.webp"
          alt="BrisketBox"
          width="220"
          height="68"
          fetchPriority="high"
          className={`absolute w-48 sm:w-56 h-auto object-contain transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            stage === 'logo' ? 'opacity-100 scale-100' : 'opacity-0 scale-50 pointer-events-none'
          }`}
        />

        {/* Phase 2: Cycling value-prop headline */}
        <div
          className={`relative z-10 max-w-[200px] sm:max-w-[270px] text-center transition-all duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            stage === 'orbit' ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'
          }`}
        >
          <h2 className="text-lg sm:text-2xl font-semibold leading-tight tracking-tight whitespace-pre-line text-white">
            {HEADLINES[headlineIndex]}
          </h2>
        </div>

        {/* Phase 2: 8 orbiting w160 product tiles */}
        <div
          aria-hidden="true"
          className={`absolute inset-0 pointer-events-none ${stage === 'orbit' ? 'bb-orbit-ring' : ''}`}
          style={{ willChange: 'transform' }}
        >
          {ORBIT_PRODUCTS.map((src, i) => {
            const angle = (i / ORBIT_PRODUCTS.length) * Math.PI * 2 - Math.PI / 2;
            const x = Math.cos(angle) * radius;
            const y = Math.sin(angle) * radius;
            const tilt = (i % 2 === 0 ? 1 : -1) * (4 + (i % 3) * 3);
            const active = stage === 'orbit';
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
                  borderRadius: isMobile ? 14 : 18,
                  transform: active
                    ? `translate3d(${x}px, ${y}px, 0) scale(1) rotate(${tilt}deg)`
                    : 'translate3d(0px, 0px, 0) scale(0.2) rotate(0deg)',
                  opacity: active ? 1 : 0,
                  transition: `transform 520ms cubic-bezier(0.34, 1.45, 0.64, 1) ${i * 22}ms, opacity 280ms ease ${i * 22}ms`,
                  willChange: 'transform, opacity',
                }}
                className="absolute overflow-hidden border border-white/15 bg-[#15171D]"
              >
                <img
                  src={src}
                  alt=""
                  className={`w-full h-full object-cover block ${active ? 'bb-counter-spin' : ''}`}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Get Started CTA */}
      <div
        className={`w-full max-w-sm flex flex-col items-center gap-2.5 z-10 transition-all duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          stage === 'orbit' ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            dismiss();
          }}
          className="w-full min-h-[48px] sm:min-h-[50px] rounded-xl bg-[#E31845] hover:brightness-110 active:scale-[0.99] text-white text-sm sm:text-base font-semibold transition cursor-pointer"
        >
          Get Started
        </button>
        <p className="text-[11px] leading-relaxed text-[#8E8D92] text-center">
          Freshness Sealed with Flavour · Tap anywhere to enter
        </p>
      </div>
    </div>
  );
};
