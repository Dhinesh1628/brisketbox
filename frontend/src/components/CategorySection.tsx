import React from 'react';
import { ArrowRight, Beef, ChefHat, Drumstick, Egg, Fish, Gift } from 'lucide-react';
import { thumbOf } from '../utils/images';

export interface CategoryCircleItem {
  id: string;
  name: string;
  value: string;
  image: string;
}

export const CATEGORIES: CategoryCircleItem[] = [
  { id: 'chicken', name: 'Chicken', value: 'Fresh Chicken', image: '/images/products/prod_6.webp' },
  { id: 'mutton', name: 'Mutton', value: 'Tender Mutton', image: '/images/products/prod_4.webp' },
  { id: 'fish', name: 'Seafood', value: 'Fish & Seafood', image: '/images/products/prod_1.webp' },
  { id: 'eggs', name: 'Eggs', value: 'Eggs', image: '/images/products/sc_eggs_classic_6.webp' },
  { id: 'ready_to_cook', name: 'Ready to Cook', value: 'Ready to Cook', image: '/images/products/prod_7.webp' },
  { id: 'combos', name: 'Combos', value: 'Combo Box', image: '/images/products/prod_8.webp' },
  { id: 'all', name: 'All Cuts', value: 'All', image: '/images/hero_banner_meat.webp' },
];

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  chicken: <Drumstick className="w-4 h-4 text-white" />,
  mutton: <Beef className="w-4 h-4 text-white" />,
  fish: <Fish className="w-4 h-4 text-white" />,
  eggs: <Egg className="w-4 h-4 text-white" />,
  ready_to_cook: <ChefHat className="w-4 h-4 text-white" />,
  combos: <Gift className="w-4 h-4 text-white" />,
};

interface CategorySectionProps {
  onSelectCategory: (categoryValue: string) => void;
}

/** Six premium dark-luxury category cards with photography, dark scrim, and hover depth. */
export const CategorySection: React.FC<CategorySectionProps> = ({ onSelectCategory }) => {
  const six = CATEGORIES.slice(0, 6);

  return (
    <section aria-label="Shop by category" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg sm:text-xl font-black text-neutral-900 dark:text-white tracking-tight">
          Shop by Category
        </h2>
        <button
          type="button"
          onClick={() => onSelectCategory('All')}
          className="min-h-[44px] inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#d11243] dark:text-[#FF6B8A] hover:underline cursor-pointer"
        >
          <span>See All</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {six.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelectCategory(cat.value)}
            className="group relative min-h-[112px] sm:min-h-[132px] rounded-2xl overflow-hidden border border-neutral-200 dark:border-white/10 hover:border-[#E31845] bg-[#15171D] text-left cursor-pointer transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-[#E31845]/10"
          >
            <img
              src={thumbOf(cat.image)}
              alt=""
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
              onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/images/hero_banner_meat.webp'; }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/15 group-hover:via-black/30 transition-colors" />
            <div className="relative z-10 h-full p-3 flex flex-col justify-between">
              <span className="self-end opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1 text-xs font-bold text-[#87DFFF]">
                Explore <ArrowRight className="w-3 h-3" />
              </span>
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-white/15 backdrop-blur-xs flex items-center justify-center shrink-0 group-hover:bg-[#E31845] transition-colors">
                  {CATEGORY_ICONS[cat.id]}
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-white leading-tight">
                  {cat.name}
                </span>
              </div>
            </div>
          </button>
        ))}
      </nav>
    </section>
  );
};
