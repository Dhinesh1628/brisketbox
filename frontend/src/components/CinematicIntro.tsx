import React, { useEffect, useRef, useState } from 'react';
import { SkipButton } from './IntroLoader';

/**
 * The first-visit opening: dark → red light → box → lid opens → steak rises → logo → push into
 * the box and the shop appears. About 5.9 seconds, skippable at any moment. Scrolling or
 * swiping moves the story forward; the pointer tilts the scene. The 3D code is loaded only here.
 */
const TAGLINE = 'Freshness Sealed with Flavour.';

const CinematicIntro: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const brand = useRef<HTMLDivElement>(null);
  const loader = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  const skipRef = useRef<() => void>(() => done.current());
  const [started, setStarted] = useState(false);

  useEffect(() => {
    let alive = true;
    let cleanup = () => {};

    (async () => {
      try {
        const mobile = window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;
        const [{ default: gsap }, { createIntroScene }] = await Promise.all([import('gsap'), import('./introScene')]);
        if (!alive || !canvas.current) return;
        // never keep a visitor waiting for the 3D: give up after a few seconds
        const scene = await Promise.race([
          createIntroScene(canvas.current, { mobile }),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('intro timeout')), 6000))
        ]);
        if (!alive) {
          scene.dispose();
          return;
        }

        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          window.removeEventListener('keydown', onKey);
          timeline.kill();
          scene.dispose();
          done.current();
        };
        const skip = () => {
          if (finished) return;
          timeline.kill();
          gsap.to(root.current, { opacity: 0, duration: 0.25, ease: 'power1.out', onComplete: finish });
        };
        skipRef.current = skip;

        const s = scene.state;
        const timeline = gsap.timeline({ paused: true, onComplete: finish });
        timeline
          .to(s, { red: 1, duration: 1.7, ease: 'sine.inOut' }, 0)
          .to(s, { box: 1, duration: 1.7, ease: 'power2.out' }, 0.5)
          .to(s, { lid: 1, duration: 1.3, ease: 'power2.inOut' }, 1.9)
          .to(s, { food: 1, duration: 1.7, ease: 'power2.out' }, 2.5)
          .to(s, { settle: 1, duration: 0.9, ease: 'power2.inOut' }, 4.0)
          // the logo (wordmark and tagline are one artwork) is revealed with a soft left-to-right wipe
          .fromTo(brand.current, { opacity: 1, clipPath: 'inset(0 100% 0 0)', filter: 'blur(6px)', y: 10 }, { clipPath: 'inset(0 0% 0 0)', filter: 'blur(0px)', y: 0, duration: 1.1, ease: 'power3.out' }, 4.1)
          .to(brand.current, { opacity: 0, duration: 0.35, ease: 'power1.in' }, 5.15)
          .to(s, { dolly: 1, duration: 1.0, ease: 'power2.in' }, 4.95)
          .to(root.current, { opacity: 0, duration: 0.55, ease: 'power1.inOut' }, 5.4);

        setStarted(true);
        gsap.to(loader.current, { opacity: 0, duration: 0.6, ease: 'power1.out', onComplete: () => { if (loader.current) loader.current.style.display = 'none'; } });
        timeline.play();
        // for dev: let tests and screenshots seek the story
        if (import.meta.env.DEV) (window as unknown as { __intro?: unknown }).__intro = { timeline, state: s };

        const onKey = (e: KeyboardEvent) => {
          if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') skip();
        };
        window.addEventListener('keydown', onKey);

        const onMove = (e: PointerEvent) => scene.setPointer((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
        window.addEventListener('pointermove', onMove);
        // scroll or swipe up to move the story on, down to ease it back
        const nudge = (seconds: number) => {
          if (finished) return;
          timeline.time(Math.min(Math.max(timeline.time() + seconds, 0), timeline.duration() - 0.05), false);
        };
        const onWheel = (e: WheelEvent) => {
          e.preventDefault();
          nudge(e.deltaY * 0.004);
        };
        let touchY = 0;
        const onTouchStart = (e: TouchEvent) => { touchY = e.touches[0].clientY; };
        const onTouchMove = (e: TouchEvent) => {
          e.preventDefault();
          const y = e.touches[0].clientY;
          nudge((touchY - y) * 0.012);
          touchY = y;
        };
        const node = root.current;
        node?.addEventListener('wheel', onWheel, { passive: false });
        node?.addEventListener('touchstart', onTouchStart, { passive: true });
        node?.addEventListener('touchmove', onTouchMove, { passive: false });

        cleanup = () => {
          window.removeEventListener('keydown', onKey);
          window.removeEventListener('pointermove', onMove);
          node?.removeEventListener('wheel', onWheel);
          node?.removeEventListener('touchstart', onTouchStart);
          node?.removeEventListener('touchmove', onTouchMove);
          if (!finished) {
            finished = true;
            timeline.kill();
            scene.dispose();
          }
        };
      } catch {
        // no WebGL, or it was too slow: go straight to the shop
        if (alive) done.current();
      }
    })();

    return () => {
      alive = false;
      cleanup();
    };
  }, []);

  return (
    <div
      ref={root}
      role="status"
      aria-label="BrisketBox opening intro"
      data-intro="cinematic"
      className="fixed inset-0 z-[9999] select-none overflow-hidden bg-[#0B0B0B] text-white"
      style={{ touchAction: 'none' }}
    >
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden="true" />
      {/* keeps the middle calm so the logo reads cleanly over the 3D */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(ellipse at 50% 46%, rgba(11,11,11,0.7) 0%, rgba(11,11,11,0) 55%)', opacity: started ? 1 : 0 }}
        aria-hidden="true"
      />
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <div ref={brand} style={{ opacity: 0 }}>
          <img src="/images/logo-dark.webp" alt={`BrisketBox. ${TAGLINE}`} width="220" height="68" className="mx-auto h-16 w-auto object-contain sm:h-24" />
        </div>
      </div>
      <SkipButton onSkip={() => skipRef.current()} />
      <div ref={loader} className="pointer-events-none absolute inset-0">
        <LoaderBody />
      </div>
    </div>
  );
};

/** The loader's body, without its own full-screen shell (the intro already provides one). */
const LoaderBody: React.FC = () => (
  <div className="flex h-full flex-col items-center justify-center bg-[#0B0B0B]">
    <img src="/images/logo-dark.webp" alt="" width="220" height="68" className="h-11 w-auto object-contain opacity-90" />
    <div className="mt-6 h-px w-40 overflow-hidden bg-white/10" aria-hidden="true">
      <div className="intro-line h-full w-1/2 bg-[#E32636]" />
    </div>
  </div>
);

export default CinematicIntro;
