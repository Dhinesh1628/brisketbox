import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { Product } from '../types';

const CARDS = [
  { value: 'Fresh Chicken', name: 'Chicken', line: 'Curry cuts, boneless, wings and mince', image: '/images/products/prod_6.webp', match: 'chicken' },
  { value: 'Tender Mutton', name: 'Mutton', line: 'Goat curry cuts, chops, mince and offal', image: '/images/products/prod_4.webp', match: 'mutton' },
  { value: 'Fish & Seafood', name: 'Fish & Seafood', line: 'Sea and river fish, prawns, crab and squid', image: '/images/products/prod_1.webp', match: 'seafood' },
  { value: 'Eggs', name: 'Eggs', line: 'White, brown, country and duck eggs', image: '/images/products/sc_eggs_classic_6.webp', match: 'eggs' },
  { value: 'Ready to Cook', name: 'Ready to Cook', line: 'Marinated and ready for the pan', image: '/images/products/prod_7.webp', match: 'ready' },
  { value: 'Combo Box', name: 'Combos', line: 'Several cuts together in one box', image: '/images/products/prod_8.webp', match: 'combo' }
];

interface CategoryCardsProps {
  products: Product[];
  onSelect: (categoryValue: string) => void;
}

export const CategoryCards: React.FC<CategoryCardsProps> = ({ products, onSelect }) => (
  <section aria-labelledby="shop-by-category" className="space-y-3">
    <h2 id="shop-by-category" className="text-lg sm:text-2xl font-black tracking-tight text-neutral-900 dark:text-white">Shop by category</h2>
    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
      {CARDS.map(card => {
        const count = products.filter(p => p.category?.toLowerCase().includes(card.match)).length;
        if (count === 0) return null;
        return (
          <button
            key={card.value}
            type="button"
            data-testid={`category-card-${card.match}`}
            onClick={() => onSelect(card.value)}
            className="group text-left flex flex-col rounded-xl overflow-hidden bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 transition cursor-pointer"
          >
            <span className="block aspect-16/10 overflow-hidden bg-neutral-100 dark:bg-neutral-800">
              <img src={card.image} alt="" loading="lazy" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
            </span>
            <span className="flex-1 flex flex-col gap-0.5 p-2.5 sm:p-4">
              <span className="text-sm sm:text-base font-bold text-neutral-900 dark:text-white">{card.name}</span>
              <span className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 line-clamp-2 flex-1">{card.line}</span>
              <span className="mt-1 flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                Explore {count} {count === 1 ? 'item' : 'items'} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </span>
          </button>
        );
      })}
    </div>
  </section>
);
