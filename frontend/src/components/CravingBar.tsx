import React, { useEffect, useRef, useState } from 'react';
import { Dices, X } from 'lucide-react';
import type { Product } from '../types';
import { CRAVINGS } from '../utils/cravings';
import { ProductTile } from './ProductTile';

interface CravingBarProps {
  products: Product[];
  selected: string | null;
  onSelect: (cravingId: string | null) => void;
  onOpenProduct: (productId: string) => void;
}

const SPIN_STEPS = 12;

/** "What are you cooking?" chips, plus a dice that shuffles through the cuts and lands on one. */
export const CravingBar: React.FC<CravingBarProps> = ({ products, selected, onSelect, onOpenProduct }) => {
  const [pick, setPick] = useState<Product | null>(null);
  const [spinning, setSpinning] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const surprise = () => {
    const craving = CRAVINGS.find(c => c.id === selected);
    const pool = products.filter(p => (p.stock === undefined || p.stock > 0) && (!craving || craving.matches(p)));
    if (pool.length === 0) return;
    const random = (not?: string) => {
      const others = pool.filter(p => p.id !== not);
      const from = others.length ? others : pool;
      return from[Math.floor(Math.random() * from.length)];
    };
    clearTimeout(timer.current);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPick(random(pick?.id));
      return;
    }
    setSpinning(true);
    let step = 0;
    let current = random(pick?.id);
    const roll = () => {
      current = random(current.id);
      setPick(current);
      step += 1;
      // Slows down as it lands, like a wheel coming to rest.
      if (step < SPIN_STEPS) timer.current = setTimeout(roll, 60 + step * 14);
      else setSpinning(false);
    };
    roll();
  };

  const close = () => {
    clearTimeout(timer.current);
    setSpinning(false);
    setPick(null);
  };

  return (
    <section aria-label="What are you cooking" className="space-y-2">
      <div className="flex items-center justify-between sm:justify-start sm:gap-3 gap-2">
        <h2 className="text-base sm:text-lg font-black text-neutral-900 dark:text-white tracking-tight">
          What are you cooking?
        </h2>
        <button
          type="button"
          onClick={surprise}
          disabled={spinning}
          className="shrink-0 min-h-[44px] px-3.5 rounded-full bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer active:scale-95 transition"
        >
          <Dices className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} />
          Surprise me
        </button>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
        {CRAVINGS.map(c => {
          const active = selected === c.id;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(active ? null : c.id)}
              className={`shrink-0 min-h-[44px] pl-3 pr-4 rounded-full border text-sm font-bold flex items-center gap-2 cursor-pointer transition active:scale-95 ${
                active
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200'
              }`}
            >
              <span className="text-lg" aria-hidden="true">{c.emoji}</span>
              {c.label}
            </button>
          );
        })}
      </div>

      {pick && (
        <div data-testid="surprise-pick" className="relative rounded-2xl border border-emerald-500 bg-white dark:bg-neutral-900 p-3 flex flex-col items-center">
          <div className="w-full flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-neutral-900 dark:text-white" aria-live="polite">
              {spinning ? 'Picking a cut…' : 'How about this one?'}
            </p>
            <button
              type="button"
              onClick={close}
              aria-label="Close surprise pick"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-neutral-600 dark:text-neutral-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <ProductTile
            product={pick}
            testId="surprise-tile"
            onOpen={onOpenProduct}
            className={`w-full max-w-[220px] transition-transform duration-200 ${spinning ? 'scale-95 pointer-events-none' : 'scale-100'}`}
          />
        </div>
      )}
    </section>
  );
};
