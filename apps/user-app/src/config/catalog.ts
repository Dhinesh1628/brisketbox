// How the homepage groups and filters the catalogue. Everything is read from the product's own
// category, name and cut style, so a chip only appears when real products sit behind it.
import { CRAVINGS } from '@brisketbox/shared';
import type { Product } from '@brisketbox/shared';

export const CATEGORIES = ['All', 'Chicken', 'Mutton', 'Seafood', 'Eggs', 'Ready to Cook', 'Combos'];

// Picked by hand: the catalogue has no sales figures to rank by.
export const BEST_SELLER_IDS = ['prod_1', 'prod_2', 'prod_3', 'prod_4', 'prod_5'];

export function inCategory(p: Product, category: string) {
  if (category === 'All') return true;
  const own = (p.category || '').toLowerCase();
  return category === 'Combos' ? own.includes('combo') : own.includes(category.toLowerCase());
}

const words = (p: Product) => `${p.name} ${p.cutStyle || ''}`.toLowerCase();

const SUBCATEGORIES: Record<string, [string, RegExp][]> = {
  Seafood: [['Prawns', /prawn/], ['Crabs', /crab/], ['Squid', /squid/], ['Fish', /^(?!.*(prawn|crab|squid))/]],
  Chicken: [['Curry Cut', /curry cut|curry pieces|family pack|with skin/], ['Boneless', /boneless/], ['Breast', /breast/], ['Drumsticks', /drumstick/], ['Wings', /wings/], ['Keema', /keema/]],
  Mutton: [['Curry Cut', /curry/], ['Boneless', /boneless/], ['Keema', /keema/], ['Chops', /chops/]],
};

export const subcategoriesFor = (category: string, products: Product[]) =>
  (SUBCATEGORIES[category] || [])
    .filter(([, test]) => products.some((p) => inCategory(p, category) && test.test(words(p))))
    .map(([label]) => label);

/** 'boneless', 'bone' or null where it can't be told (or does not apply, as for eggs). */
export function boneType(p: Product): 'boneless' | 'bone' | null {
  if (inCategory(p, 'Eggs') || inCategory(p, 'Combos')) return null;
  const w = words(p);
  if (/boneless|fillet|keema|mince|squid|peeled/.test(w)) return 'boneless';
  if (/bone-in|curry|chops|drumstick|wings|lollipop|paya|steaks|whole|pack|with skin|biryani/.test(w)) return 'bone';
  return null;
}

export const discountPercent = (price: number, mrp?: number) => (mrp && mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0);

export interface Filters {
  price: 'all' | 'under300' | '300to600' | 'above600';
  category: string;
  cut: string;
  bone: 'all' | 'boneless' | 'bone';
  inStock: boolean;
  discounted: boolean;
  craving: string | null;
}

export const NO_FILTERS: Filters = { price: 'all', category: 'All', cut: 'All', bone: 'all', inStock: false, discounted: false, craving: null };

export const countFilters = (f: Filters) =>
  (Object.keys(NO_FILTERS) as (keyof Filters)[]).filter((k) => f[k] !== NO_FILTERS[k]).length;

export function applyFilters(products: Product[], f: Filters) {
  const craving = CRAVINGS.find((c) => c.id === f.craving);
  return products.filter((p) =>
    inCategory(p, f.category)
    && (f.cut === 'All' || (p.cutStyle || '').toLowerCase().includes(f.cut.toLowerCase()))
    && (f.bone === 'all' || boneType(p) === f.bone)
    && !(f.price === 'under300' && p.price >= 300)
    && !(f.price === '300to600' && (p.price < 300 || p.price > 600))
    && !(f.price === 'above600' && p.price <= 600)
    && !(f.inStock && (p.inStock === false || (p.stock ?? 1) <= 0))
    && !(f.discounted && !discountPercent(p.price, p.mrp))
    && (!craving || craving.matches(p)));
}

export const matchesSubcategory = (p: Product, category: string, sub: string) =>
  !!SUBCATEGORIES[category]?.find(([label]) => label === sub)?.[1].test(words(p));
