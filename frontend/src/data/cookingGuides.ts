import type { Product } from '../types';
import { getCookTemplate } from './cookTemplates';

export interface CookingGuide {
  /** Short ways to cook this cut, e.g. "Curry", "Pan fry". */
  methods: Array<{ name: string; how: string }>;
  /** Plain tips: thawing, resting, what to avoid. */
  tips: string[];
  /** Safe-to-eat check. Kept to widely published food-safety guidance only. */
  doneCheck: string;
}

const SAFE_POULTRY = 'Cook until no pink remains and juices run clear. Cut the thickest piece open to check.';
const SAFE_FISH = 'Cook until the flesh turns opaque and flakes easily with a fork.';
const SAFE_MEAT = 'Cook until no pink remains inside and the meat is tender.';

const GUIDES: Record<string, CookingGuide> = {
  prod_1: {
    methods: [
      { name: 'Tawa fry', how: 'Marinate with turmeric, chilli and salt. Shallow fry on medium heat, turning once.' },
      { name: 'Fish curry', how: 'Add to a simmering coconut or tamarind gravy for the last few minutes.' }
    ],
    tips: ['Pat dry before frying so it browns.', 'Turn only once so the steaks stay whole.'],
    doneCheck: SAFE_FISH
  },
  prod_2: {
    methods: [
      { name: 'Whole fry', how: 'Make shallow cuts on both sides, rub with masala and shallow fry on medium heat.' },
      { name: 'Grill', how: 'Brush with oil and grill, turning once.' }
    ],
    tips: ['Cuts on the skin let the masala reach the flesh.', 'Keep the heat medium so the outside does not burn first.'],
    doneCheck: SAFE_FISH
  },
  prod_3: {
    methods: [
      { name: 'Garlic butter fry', how: 'Cook in a hot pan with garlic for a few minutes until they curl and turn pink.' },
      { name: 'Prawn masala', how: 'Add to a ready onion-tomato masala for the last few minutes.' }
    ],
    tips: ['Prawns cook fast. Overcooking makes them rubbery.', 'Pat dry before they go in the pan.'],
    doneCheck: 'Cook until they turn pink and opaque, and curl into a loose C shape.'
  },
  prod_4: {
    methods: [
      { name: 'Pressure cook curry', how: 'Brown the pieces with onion and spices, then pressure cook until tender.' },
      { name: 'Slow cook', how: 'Simmer covered on low heat until the meat is soft.' }
    ],
    tips: ['Brown the meat first for a deeper flavour.', 'Cooking time depends on the pieces. Test one before you stop.'],
    doneCheck: SAFE_MEAT
  },
  prod_5: {
    methods: [
      { name: 'Pan sear', how: 'Cook on medium heat until golden on both sides and cooked through.' },
      { name: 'Grill or bake', how: 'Marinate for at least 30 minutes, then grill or bake until done.' }
    ],
    tips: ['Flatten thick parts so it cooks evenly.', 'Rest for 5 minutes before slicing to keep it juicy.'],
    doneCheck: SAFE_POULTRY
  },
  prod_6: {
    methods: [
      { name: 'Country chicken curry', how: 'Cook with onion, tomato and spices on low heat, covered, until the meat is tender.' },
      { name: 'Pressure cook', how: 'Pressure cook the marinated pieces, then reduce the gravy.' }
    ],
    tips: ['Country chicken is firmer than farm chicken and needs longer cooking.', 'Marinate for an hour or more if you can.'],
    doneCheck: SAFE_POULTRY
  },
  prod_7: {
    methods: [
      { name: 'Tawa or pan fry', how: 'Cook the marinated cubes on medium heat, turning gently.' },
      { name: 'Air fry or grill', how: 'Cook on a lightly oiled tray, turning once.' }
    ],
    tips: ['It is already marinated. No extra salt needed to start.', 'Do not crowd the pan or the fish will steam.'],
    doneCheck: SAFE_FISH
  }
};

const BY_CATEGORY: Record<string, CookingGuide> = {
  seafood: {
    methods: [{ name: 'Pan fry or curry', how: 'Cook on medium heat until done. Fish cooks quickly.' }],
    tips: ['Pat dry before cooking.'],
    doneCheck: SAFE_FISH
  },
  chicken: {
    methods: [{ name: 'Curry or pan fry', how: 'Cook on medium heat until done all the way through.' }],
    tips: ['Marinate for 30 minutes or more for flavour.'],
    doneCheck: SAFE_POULTRY
  },
  mutton: {
    methods: [{ name: 'Curry', how: 'Brown, then pressure cook or slow cook until tender.' }],
    tips: ['Test a piece before you stop cooking.'],
    doneCheck: SAFE_MEAT
  },
  eggs: {
    methods: [{ name: 'Boil or fry', how: 'Boil for 8 to 10 minutes for hard-boiled, or fry until the white is set.' }],
    tips: ['Keep refrigerated until you cook them.'],
    doneCheck: 'Cook until the white is firm and the yolk is no longer runny.'
  }
};

/**
 * Cooking help for a product page. Returns null when there is nothing safe to say
 * (for example a mixed box), so the page shows no card rather than a wrong one.
 */
export function getCookingGuide(product: Pick<Product, 'id' | 'category'>): CookingGuide | null {
  return GUIDES[product.id] ?? getCookTemplate(product.id)?.guide ?? BY_CATEGORY[normalizeCategory(product.category)] ?? null;
}

/** Maps the catalog's category names ("Fish & Seafood", "Fresh Chicken", "Tender Mutton"...) to our four families. */
export function normalizeCategory(category?: string): string {
  const c = (category || '').toLowerCase();
  if (c.includes('egg')) return 'eggs';
  if (c.includes('seafood') || c.includes('fish')) return 'seafood';
  if (c.includes('chicken')) return 'chicken';
  if (c.includes('mutton') || c.includes('goat')) return 'mutton';
  return c;
}
