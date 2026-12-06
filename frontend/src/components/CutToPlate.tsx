import { useEffect, useRef, useState } from 'react';
import { PROCESS_STEPS } from '../data/processSteps';

interface CutToPlateProps {
  productId: string;
  productName: string;
  rawSrc: string;
  cookedSrc: string;
  dishName?: string;
  cookingTime?: string;
}

const clamp = (n: number) => Math.min(100, Math.max(0, n));

/**
 * "From cut to plate": one photo that wipes from the raw cut to the cooked dish as you drag,
 * with this product's own steps below. It sweeps once on its own when first seen, so people
 * know it moves. The range input underneath makes it work with touch, mouse and keyboard.
 */
export default function CutToPlate({ productId, productName, rawSrc, cookedSrc, dishName, cookingTime }: CutToPlateProps) {
  const steps = PROCESS_STEPS[productId] ?? [];
  const [pos, setPos] = useState(0);
  const [dragging, setDragging] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const touched = useRef(false);

  // Plays the intro sweep once when it scrolls into view. The page remounts this per product.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timers: number[] = [];
    const play = () => {
      if (reduce) { setPos(50); return; }
      timers.push(window.setTimeout(() => { if (!touched.current) setPos(100); }, 350));
      timers.push(window.setTimeout(() => { if (!touched.current) setPos(50); }, 1900));
    };
    if (typeof IntersectionObserver === 'undefined') { play(); return () => timers.forEach(clearTimeout); }
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { io.disconnect(); play(); }
    }, { threshold: 0.4 });
    io.observe(box);
    return () => { io.disconnect(); timers.forEach(clearTimeout); };
  }, [productId]);

  const setByUser = (v: number) => { touched.current = true; setPos(clamp(v)); };

  const active = steps.length ? Math.min(steps.length - 1, Math.floor((pos / 100) * steps.length)) : -1;
  const jumpTo = (i: number) => setByUser(((i + 0.5) / steps.length) * 100);
  const isLast = active === steps.length - 1;

  return (
    <div className="space-y-3" data-testid="cut-to-plate">
      <div
        ref={boxRef}
        className="relative aspect-4/3 rounded-2xl overflow-hidden bg-neutral-100 dark:bg-neutral-800 select-none"
      >
        <img
          src={rawSrc}
          alt={productName}
          className="absolute inset-0 w-full h-full object-cover"
          fetchPriority="high"
          onError={(e) => {
            const img = e.currentTarget;
            if (!img.src.endsWith('/images/placeholder.webp')) img.src = '/images/placeholder.webp';
          }}
        />
        <img
          src={cookedSrc}
          alt={dishName ? `Cooked: ${dishName}` : `Cooked ${productName}`}
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover"
          style={{
            clipPath: `inset(0 ${100 - pos}% 0 0)`,
            transition: dragging ? 'none' : 'clip-path 600ms cubic-bezier(0.22, 1, 0.36, 1)'
          }}
        />

        <span className="absolute left-3 top-3 px-2.5 py-1 rounded-full bg-black/60 text-white text-xs font-bold">
          {pos < 12 ? 'Fresh cut' : dishName ? dishName : 'Cooked'}
        </span>
        {cookingTime && pos > 60 && (
          <span className="absolute left-3 bottom-3 px-2.5 py-1 rounded-full bg-white/90 text-neutral-900 text-xs font-bold">{cookingTime}</span>
        )}

        {/* Divider line and grip */}
        <div
          aria-hidden="true"
          className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.5)] pointer-events-none"
          style={{
            left: `${pos}%`,
            transition: dragging ? 'none' : 'left 600ms cubic-bezier(0.22, 1, 0.36, 1)'
          }}
        >
        </div>
        <div
          aria-hidden="true"
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-10 h-10 rounded-full bg-white shadow-lg flex items-center justify-center text-neutral-900 text-sm font-black pointer-events-none"
          style={{
            left: `${Math.min(94, Math.max(6, pos))}%`,
            transition: dragging ? 'none' : 'left 600ms cubic-bezier(0.22, 1, 0.36, 1)'
          }}
        >
          ⇄
        </div>

        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={Math.round(pos)}
          aria-label={`Slide from the raw cut to the cooked dish for ${productName}`}
          aria-valuetext={`${Math.round(pos)} percent cooked`}
          onChange={e => setByUser(Number(e.target.value))}
          onPointerDown={() => { touched.current = true; setDragging(true); }}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
          onBlur={() => setDragging(false)}
          className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
          style={{ touchAction: 'pan-y' }}
        />
      </div>

      {steps.length > 0 && (
        <ol className="grid gap-1.5" aria-label="From cut to plate">
          {steps.map((s, i) => {
            const on = i === active;
            const title = i === steps.length - 1 && isLast && dishName ? dishName : s.title;
            return (
              <li key={s.title}>
                <button
                  type="button"
                  onClick={() => jumpTo(i)}
                  aria-current={on ? 'step' : undefined}
                  className={`w-full text-left flex gap-3 items-start p-2.5 min-h-[44px] rounded-xl border cursor-pointer transition-colors duration-300 ${on ? 'border-neutral-900 dark:border-white bg-neutral-50 dark:bg-neutral-800' : 'border-neutral-200 dark:border-neutral-800'}`}
                >
                  <span className={`shrink-0 w-6 h-6 rounded-full text-xs font-black flex items-center justify-center transition-colors duration-300 ${on ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900' : 'bg-neutral-200 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300'}`}>
                    {i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-neutral-900 dark:text-white">{title}</span>
                    <span className={`block text-xs text-neutral-700 dark:text-neutral-300 overflow-hidden transition-all duration-300 ${on ? 'max-h-16 opacity-100 mt-0.5' : 'max-h-0 opacity-0'}`}>{s.text}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
