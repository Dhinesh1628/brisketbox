import { calculateItemUnitPrice } from './pricingService.js';

/**
 * Recipe-to-cart planner. Each recipe names the cut it needs and a portion per person (raw weight,
 * matching the chatbot's portion guide). Planning a recipe for N people picks the cheapest mix of
 * the pack sizes the store sells (500g / 800g / 1kg) that covers N portions, priced with the same
 * function checkout uses, so the cart total always matches what checkout charges.
 */
export const RECIPES = [
  {
    id: 'surmai-tawa-fry',
    title: 'Crispy Surmai Tawa Fry',
    productId: 'prod_1',
    gramsPerPerson: 150,
    keywords: ['surmai', 'tawa fry', 'tawa', 'fish fry']
  },
  {
    id: 'rechado-pomfret',
    title: 'Goan Rechado Pomfret',
    productId: 'prod_2',
    gramsPerPerson: 200,
    keywords: ['pomfret', 'rechado']
  },
  {
    id: 'butter-garlic-prawns',
    title: 'Butter Garlic Prawns',
    productId: 'prod_3',
    gramsPerPerson: 150,
    keywords: ['prawn', 'prawns', 'butter garlic', 'jheenga']
  },
  {
    id: 'mutton-rogan-josh',
    title: 'Kashmiri Mutton Rogan Josh',
    productId: 'prod_4',
    gramsPerPerson: 200,
    keywords: ['rogan josh', 'rogan', 'mutton curry']
  },
  {
    id: 'mutton-biryani',
    title: 'Hyderabadi Mutton Biryani',
    productId: 'prod_4',
    gramsPerPerson: 250,
    keywords: ['biryani', 'biriyani', 'mutton biryani']
  },
  {
    id: 'nati-koli-pepper-roast',
    title: 'Andhra Nati Koli Pepper Roast',
    productId: 'prod_6',
    gramsPerPerson: 200,
    keywords: ['nati koli', 'country chicken', 'pepper roast', 'pepper chicken']
  }
];

export const MIN_PEOPLE = 1;
export const MAX_PEOPLE = 30;

// Pack sizes sold for meat and seafood. Labels must match what checkout prices
// (calculateItemUnitPrice) and what the product page offers.
const PACKS = [
  { label: '500g', grams: 500 },
  { label: '800g', grams: 800 },
  { label: '1kg', grams: 1000 }
];

export function findRecipe(idOrText) {
  const q = String(idOrText || '').toLowerCase().trim();
  if (!q) return null;
  const byId = RECIPES.find(r => r.id === q);
  if (byId) return byId;
  // Longest keyword first, so "mutton biryani" is not taken for "mutton curry".
  let best = null;
  for (const r of RECIPES) {
    for (const k of r.keywords) {
      if (q.includes(k) && (!best || k.length > best.len)) best = { recipe: r, len: k.length };
    }
  }
  return best?.recipe || null;
}

/** Cheapest pack mix with at least `grams` (ties: less food wasted, then fewer packs). */
export function choosePacks(grams, product) {
  const price = Object.fromEntries(PACKS.map(p => [p.label, calculateItemUnitPrice(product, p.label)]));
  const maxKg = Math.ceil(grams / 1000) + 1;
  let best = null;
  for (let kg = 0; kg <= maxKg; kg++) {
    for (let p8 = 0; p8 <= 3; p8++) {
      for (let p5 = 0; p5 <= 3; p5++) {
        const total = kg * 1000 + p8 * 800 + p5 * 500;
        if (total < grams || kg + p8 + p5 === 0) continue;
        const cost = kg * price['1kg'] + p8 * price['800g'] + p5 * price['500g'];
        const packs = kg + p8 + p5;
        if (!best || cost < best.cost || (cost === best.cost && (total < best.total || (total === best.total && packs < best.packs)))) {
          best = { cost, total, packs, counts: { '1kg': kg, '800g': p8, '500g': p5 } };
        }
      }
    }
  }
  return PACKS
    .filter(p => best.counts[p.label] > 0)
    .map(p => ({ selectedWeight: p.label, grams: p.grams, quantity: best.counts[p.label], unitPrice: price[p.label] }));
}

/**
 * @returns {{ recipe, people, gramsNeeded, gramsPacked, items: Array, total }}
 * @throws Error with a customer-readable message
 */
export function planRecipe(recipe, people, product) {
  const n = Number(people);
  if (!Number.isInteger(n) || n < MIN_PEOPLE || n > MAX_PEOPLE) {
    throw new Error(`Choose between ${MIN_PEOPLE} and ${MAX_PEOPLE} people.`);
  }
  if (!product || product.inStock === false) {
    throw new Error(`${recipe.title} needs ${product?.name || 'a cut'} which is out of stock right now.`);
  }
  const gramsNeeded = recipe.gramsPerPerson * n;
  const packs = choosePacks(gramsNeeded, product);
  const items = packs.map(p => ({
    productId: product.id,
    name: product.name,
    selectedWeight: p.selectedWeight,
    quantity: p.quantity,
    unitPrice: p.unitPrice,
    lineTotal: p.unitPrice * p.quantity
  }));
  return {
    recipe: { id: recipe.id, title: recipe.title, gramsPerPerson: recipe.gramsPerPerson },
    people: n,
    gramsNeeded,
    gramsPacked: packs.reduce((s, p) => s + p.grams * p.quantity, 0),
    items,
    total: items.reduce((s, i) => s + i.lineTotal, 0)
  };
}

export function publicRecipe(r) {
  return { id: r.id, title: r.title, productId: r.productId, gramsPerPerson: r.gramsPerPerson };
}
