import type { Product } from '../types';

/** "What are you cooking?" picks. Matched on category and cut names only, never on made-up popularity. */
export interface Craving {
  id: string;
  label: string;
  emoji: string;
  matches: (p: Product) => boolean;
}

const text = (p: Product) => `${p.name} ${p.cutStyle || ''}`.toLowerCase();
const category = (p: Product) => (p.category || '').toLowerCase();

export const CRAVINGS: Craving[] = [
  { id: 'biryani', label: 'Biryani', emoji: '🍛', matches: p => /chicken|mutton/.test(category(p)) && /biryani|curry cut|curry pieces|curry &/.test(text(p)) },
  { id: 'curry', label: 'Curry night', emoji: '🍲', matches: p => /curry/.test(text(p)) || category(p) === 'eggs' },
  { id: 'grill', label: 'Fry & grill', emoji: '🔥', matches: p => /fry|tikka|wings|lollipop|drumstick|steak|fillet|chops|prawns/.test(text(p)) },
  { id: 'snack', label: 'Keema & snacks', emoji: '🥟', matches: p => /mince|keema|lollipop|wings|squid/.test(text(p)) },
  { id: 'breakfast', label: 'Breakfast', emoji: '🍳', matches: p => category(p) === 'eggs' }
];

export const AISLES = [
  { category: 'Fresh Chicken', title: 'Chicken', emoji: '🍗', includes: ['Fresh Chicken'] },
  { category: 'Tender Mutton', title: 'Mutton', emoji: '🍖', includes: ['Tender Mutton'] },
  { category: 'Fish & Seafood', title: 'Fish & Seafood', emoji: '🐟', includes: ['Fish & Seafood'] },
  { category: 'Eggs', title: 'Eggs', emoji: '🥚', includes: ['Eggs'] },
  // One-pack ranges share an aisle so the page has no near-empty rows.
  { category: 'All', title: 'Ready to Cook & Combos', emoji: '🧺', includes: ['Ready to Cook', 'Combo Box'] }
];

/** Splits products into aisles; anything in an unknown category still gets shown under "More". */
export function groupIntoAisles(products: Product[]) {
  const known = new Set(AISLES.flatMap(a => a.includes));
  return [
    ...AISLES.map(a => ({ ...a, products: products.filter(p => a.includes.includes(p.category || '')) })),
    { category: 'More', title: 'More fresh picks', emoji: '🛒', includes: [], products: products.filter(p => !known.has(p.category || '')) }
  ].filter(a => a.products.length > 0);
}

/** A mixed shelf: one in-stock item from each aisle in turn. Not a sales ranking. */
export function pickAcrossAisles(products: Product[], count: number): Product[] {
  const queues = groupIntoAisles(products).map(a => a.products.filter(p => (p.stock ?? 1) > 0));
  const picked: Product[] = [];
  for (let round = 0; picked.length < count && queues.some(q => q[round]); round++) {
    for (const q of queues) if (q[round] && picked.length < count) picked.push(q[round]);
  }
  return picked;
}
