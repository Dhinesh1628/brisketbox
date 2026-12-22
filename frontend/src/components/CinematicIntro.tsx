import React, { useEffect, useRef } from 'react';
import { SkipButton } from './IntroLoader';

/**
 * The first-visit opening, about 3 seconds: the BrisketBox logo appears, the wordmark folds away
 * into the horn mark, the mark shrinks to a single red dot, and the dot opens up like a lens so the
 * shop shows through it. Plain DOM and GSAP (no 3D), so it costs almost nothing to load or run.
 */
const TAGLINE = 'Freshness Sealed with Flavour.';
const RED = '227,38,54';
// measured on logo-dark.webp: the horn mark spans 3.5%-19.2% of the width and the wordmark starts at
// 23.8%, so cut at 21.5% and treat 11.35% as the mark's centre
const MARK_CUT = 21.5;
const MARK_CENTRE = 11.35;

const CinematicIntro: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const layer = useRef<HTMLDivElement>(null);
  const logo = useRef<HTMLDivElement>(null);
  const logoImg = useRef<HTMLImageElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  const skipRef = useRef<() => void>(() => done.current());
  useEffect(() => { done.current = onDone; });

  useEffect(() => {
    let alive = true;
    let cleanup = () => {};
    const html = document.documentElement;
    const previousOverflow = html.style.overflow;
    html.style.overflow = 'hidden';

    (async () => {
      try {
        const { default: gsap } = await import('gsap');
        if (!alive || !layer.current || !lens.current || !logo.current || !logoImg.current || !line.current) return;
        const maxR = Math.hypot(window.innerWidth, window.innerHeight) / 2 + 40;
        const s = { r: 0, fill: 0, ring: 0 };
        const paint = () => {
          // the dark layer gets a round hole of radius r; the lens draws the red dot and its ring
          layer.current!.style.setProperty('--r', `${s.r}px`);
          const d = s.r * 2;
          const el = lens.current!;
          el.style.width = el.style.height = `${d}px`;
          el.style.background = `rgba(${RED},${s.fill})`;
          el.style.boxShadow = `0 0 0 1.5px rgba(${RED},${s.ring}), 0 0 ${Math.min(60, s.r)}px rgba(${RED},${s.ring * 0.45})`;
        };

        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          window.removeEventListener('keydown', onKey);
          timeline.kill();
          html.style.overflow = previousOverflow;
          done.current();
        };
        const skip = () => {
          if (finished) return;
          timeline.kill();
          gsap.to([layer.current, lens.current], { opacity: 0, duration: 0.25, ease: 'power1.out', onComplete: finish });
        };
        skipRef.current = skip;
        const onKey = (e: KeyboardEvent) => {
          if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') skip();
        };
        window.addEventListener('keydown', onKey);

        gsap.set(logo.current, { transformOrigin: `${MARK_CENTRE}% 50%` });
        gsap.set(logoImg.current, { clipPath: 'inset(0 0% 0 0)' });
        const timeline = gsap.timeline({ onComplete: finish, onUpdate: paint });
        timeline
          // 1. the logo settles in, with a hairline of red under it
          .fromTo(logo.current, { opacity: 0.9, scale: 1.04, filter: 'blur(3px)' }, { opacity: 1, scale: 1, filter: 'blur(0px)', duration: 0.8, ease: 'power3.out' }, 0)
          .fromTo(line.current, { scaleX: 0 }, { scaleX: 1, duration: 0.8, ease: 'power3.out' }, 0.1)
          // 2. the wordmark folds away, leaving the horn mark in the middle
          .to(logoImg.current, { clipPath: `inset(0 ${100 - MARK_CUT}% 0 0)`, duration: 0.55, ease: 'power3.inOut' }, 1.25)
          .to(logo.current, { xPercent: 50 - MARK_CENTRE, duration: 0.55, ease: 'power3.inOut' }, 1.25)
          .to(line.current, { scaleX: 0, opacity: 0, duration: 0.4, ease: 'power2.in' }, 1.25)
          // 3. the mark shrinks to a single red dot
          .to(logo.current, { scale: 0.2, opacity: 0, duration: 0.4, ease: 'power3.in' }, 1.95)
          .to(s, { r: 9, fill: 1, ring: 0, duration: 0.4, ease: 'back.out(2)' }, 2.05)
          // 4. the dot opens up and the shop shows through it
          .to(s, { r: maxR, duration: 0.95, ease: 'power3.inOut' }, 2.5)
          .to(s, { fill: 0.0, ring: 0.9, duration: 0.3, ease: 'power1.out' }, 2.5)
          .to(s, { ring: 0, duration: 0.5, ease: 'power1.in' }, 2.9)
          .set(layer.current, { opacity: 0 }, 3.5);
        paint();
        if (import.meta.env.DEV) {
          const frames: number[] = [];
          gsap.ticker.add(() => { frames.push(performance.now()); });
          (window as unknown as { __intro?: unknown }).__intro = { timeline, frames };
        }

        cleanup = () => {
          window.removeEventListener('keydown', onKey);
          if (!finished) {
            finished = true;
            timeline.kill();
          }
        };
      } catch {
        if (alive) done.current();
      }
    })();

    return () => {
      alive = false;
      cleanup();
      html.style.overflow = previousOverflow;
    };
  }, []);

  const mask = 'radial-gradient(circle at 50% 50%, transparent var(--r, 0px), #000 calc(var(--r, 0px) + 1px))';
  return (
    <div role="status" aria-label="BrisketBox opening intro" data-intro="cinematic" className="fixed inset-0 z-[9999] select-none">
      <div
        ref={layer}
        className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B0B0B] text-white"
        style={{ WebkitMaskImage: mask, maskImage: mask }}
      >
        <div ref={logo} className="relative will-change-transform" style={{ opacity: 0.9 }}>
          <img ref={logoImg} src="/images/logo-dark.webp" alt={`BrisketBox. ${TAGLINE}`} width="220" height="68" className="block h-16 w-auto object-contain sm:h-20" />
        </div>
        <div ref={line} className="mt-6 h-px w-40 origin-center bg-[#E32636]" aria-hidden="true" />
        <SkipButton onSkip={() => skipRef.current()} />
      </div>
      <div
        ref={lens}
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ width: 0, height: 0 }}
        aria-hidden="true"
      />
    </div>
  );
};

export default CinematicIntro;
