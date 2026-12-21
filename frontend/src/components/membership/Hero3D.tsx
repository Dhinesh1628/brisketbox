import React, { useEffect, useRef, useState } from 'react';
import type { BoxScene } from './boxScene';

const POSTER = '/images/membership/box-open.webp';
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Phones with little memory or few cores, and people saving data, keep the picture. */
const lowPower = () => {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return Boolean(nav.connection?.saveData) || (nav.deviceMemory ?? 8) <= 2 || (nav.hardwareConcurrency ?? 8) <= 2;
};

/**
 * The 3D box. A still picture stands in while the 3D code loads, and stays for people who prefer
 * reduced motion or whose browser cannot draw 3D.
 */
export const Hero3D: React.FC = () => {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<BoxScene | null>(null);
  const scrolled = useRef(0);
  const [state, setState] = useState<'poster' | 'loading' | 'ready'>(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches || lowPower() ? 'poster' : 'loading');
  const [held, setHeld] = useState(false);
  const heldRef = useRef(false);

  const update = () => scene.current?.setOpen(heldRef.current ? 1 : scrolled.current);
  useEffect(() => { heldRef.current = held; update(); }, [held]);

  useEffect(() => {
    if (state === 'poster') return;
    let gone = false;
    let visible = true;
    const el = host.current!;

    // how far the box has travelled up the screen since the page opened
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const centre = rect.top + rect.height / 2;
      const origin = Math.min(centre + window.scrollY, window.innerHeight * 0.68);
      scrolled.current = clamp((origin - centre) / 230);
      update();
    };
    const move = (e: PointerEvent) => scene.current?.setPointer(e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5);
    const run = () => scene.current?.setRunning(visible && !document.hidden);
    const watcher = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run(); });
    watcher.observe(el);
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('visibilitychange', run);

    // the picture is already showing, so the heavy 3D code waits until the page has settled
    const start = () => import('./boxScene')
      .then(({ createBoxScene }) => {
        if (gone || !canvas.current) return;
        scene.current = createBoxScene(canvas.current, () => !gone && setState('ready'));
        measure();
      })
      .catch(() => !gone && setState('poster'));
    const idle = (window as any).requestIdleCallback as undefined | ((cb: () => void, o?: { timeout: number }) => number);
    const timer = idle ? idle(() => { void start(); }, { timeout: 2500 }) : window.setTimeout(() => { void start(); }, 1500);

    return () => {
      gone = true;
      if (idle) (window as any).cancelIdleCallback?.(timer); else window.clearTimeout(timer);
      watcher.disconnect();
      window.removeEventListener('scroll', measure);
      window.removeEventListener('pointermove', move);
      document.removeEventListener('visibilitychange', run);
      scene.current?.dispose();
      scene.current = null;
    };
  }, [state === 'poster']);

  return (
    <div className="mb-hero3d" ref={host} data-state={state}>
      {state !== 'ready' && (
        <img className="mb-poster" src={POSTER} width={720} height={640} alt="An open BrisketBox cold box with mutton, fish, chicken, prawns and eggs rising from it" />
      )}
      {state !== 'poster' && (
        <>
          <canvas ref={canvas} role="img" aria-label="A BrisketBox cold box. Its lid opens to show mutton, fish, chicken, prawns and eggs." onClick={() => setHeld(v => !v)} />
          {state === 'ready' && (
            <button type="button" className="mb-open" aria-pressed={held} onClick={() => setHeld(v => !v)}>
              {held ? 'Close the box' : 'Open the box'}
            </button>
          )}
        </>
      )}
    </div>
  );
};
