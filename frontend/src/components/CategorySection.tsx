import { thumbOf } from '../utils/images';
import React from 'react';

export interface CategoryCircleItem {
  id: string;
  name: string;
  value: string;
  image: string;
}

export const CATEGORIES: CategoryCircleItem[] = [
  {
    id: 'chicken',
    name: 'Chicken',
    value: 'Fresh Chicken',
    image: '/images/products/prod_6.webp'
  },
  {
    id: 'mutton',
    name: 'Mutton',
    value: 'Tender Mutton',
    image: '/images/products/prod_4.webp'
  },
  {
    id: 'fish',
    name: 'Fish',
    value: 'Fish & Seafood',
    image: '/images/products/prod_1.webp'
  },
  {
    id: 'eggs',
    name: 'Eggs',
    value: 'Eggs',
    image: '/images/products/sc_eggs_classic_6.webp'
  },
  {
    id: 'ready_to_cook',
    name: 'Ready to Cook',
    value: 'Ready to Cook',
    image: '/images/products/prod_7.webp'
  },
  {
    id: 'combos',
    name: 'Combos',
    value: 'Combo Box',
    image: '/images/products/prod_8.webp'
  },
  {
    id: 'all',
    name: 'All Cuts',
    value: 'All',
    image: '/images/hero_banner_meat.webp'
  }
];

interface CategorySectionProps {
  onSelectCategory: (categoryValue: string) => void;
}

/** Category shortcuts under the search bar; all of them fit on a phone without scrolling. */
export const CategorySection: React.FC<CategorySectionProps> = ({ onSelectCategory }) => (
  <nav aria-label="Shop by category" className="flex items-start justify-between gap-1 md:justify-center md:gap-4 py-1">
    {CATEGORIES.map((cat) => (
      <button
        key={cat.id}
        type="button"
        onClick={() => onSelectCategory(cat.value)}
        className="min-w-[44px] min-h-[44px] md:min-w-[76px] flex flex-col items-center gap-1 cursor-pointer group active:scale-95 transition"
      >
        <span className="block w-11 h-11 md:w-15 md:h-15 rounded-full overflow-hidden border-2 border-neutral-200 dark:border-neutral-700 group-hover:border-emerald-600 transition">
          <img
            src={thumbOf(cat.image)}
            alt=""
            className="w-full h-full object-cover"
            onError={(e) => { (e.target as HTMLImageElement).src = '/images/hero_banner_meat.webp'; }}
          />
        </span>
        <span className="text-[11px] sm:text-xs tracking-tight font-semibold text-neutral-800 dark:text-neutral-200 text-center leading-tight whitespace-nowrap">{cat.name}</span>
      </button>
    ))}
  </nav>
);
