import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Product } from '../types';
import { ProductTile } from './ProductTile';

interface ProductRowProps {
  title: string;
  products: Product[];
  onOpenProduct: (productId: string) => void;
  /** Link beside the title, e.g. "See all". */
  action?: { label: string; ariaLabel?: string; onClick: () => void };
}

/** A titled line of products that scrolls sideways: swipe on phones, arrows for a mouse. */
export const ProductRow: React.FC<ProductRowProps> = ({ title, products, onOpenProduct, action }) => {
  const row = useRef<HTMLDivElement>(null);
  const scroll = (direction: 1 | -1) => row.current?.scrollBy({ left: direction * row.current.clientWidth * 0.8, behavior: 'smooth' });

  return (
    <section aria-label={title} className="space-y-2">
      <div className="flex items-center gap-2">
        <h2 className="mr-auto text-lg sm:text-2xl font-black tracking-tight text-neutral-900 dark:text-white" aria-live="polite">{title}</h2>
        {action && (
          <button
            type="button"
            aria-label={action.ariaLabel}
            onClick={action.onClick}
            className="shrink-0 min-h-[44px] min-w-[44px] px-1 text-sm font-bold text-emerald-700 dark:text-emerald-400 cursor-pointer"
          >
            {action.label}
          </button>
        )}
        {products.length > 4 && (
          <div className="hidden md:flex gap-2">
            {([[-1, 'left', ChevronLeft], [1, 'right', ChevronRight]] as const).map(([direction, side, Icon]) => (
              <button
                key={side}
                type="button"
                aria-label={`Scroll ${title} ${side}`}
                onClick={() => scroll(direction)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 cursor-pointer"
              >
                <Icon className="w-5 h-5" />
              </button>
            ))}
          </div>
        )}
      </div>
      <div ref={row} data-testid="product-row" className="bb-stagger flex gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory scrollbar-none pb-1">
        {products.map(product => (
          <ProductTile
            key={product.id}
            product={product}
            testId={`product-card-${product.id}`}
            onOpen={onOpenProduct}
            compact
            className="shrink-0 snap-start w-[42%] sm:w-52 lg:w-[23.5%]"
          />
        ))}
      </div>
    </section>
  );
};
