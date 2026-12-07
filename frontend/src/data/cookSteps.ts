import type { Product } from '../types';
import { PRODUCT_VISUALS_MAP } from '../data/productVisuals';
import { getCookTemplate } from './cookTemplates';
import { normalizeCategory } from './cookingGuides';

export interface CookStep {
  title: string;
  text: string;
  /** Countdown for this step, in seconds. Steps without one have no timer. */
  seconds?: number;
}

const WASH = 'Wash your hands and the board after touching raw meat.';

/**
 * Step-by-step Cook Mode content. Plain kitchen guidance only: no temperatures in numbers,
 * and no promises about delivery. Times are cooking times for the usual pack size.
 */
const STEPS: Record<string, CookStep[]> = {
  prod_1: [
    { title: 'Get ready', text: `Pat the steaks dry with a paper towel. ${WASH}` },
    { title: 'Marinate', text: 'Rub with turmeric, chilli, salt and a squeeze of lemon. Rest in the fridge.', seconds: 1200 },
    { title: 'Heat the tawa', text: 'Heat a tawa on medium and add a little oil. Coat the steaks in rava.' },
    { title: 'Fry the first side', text: 'Lay the steaks in. Do not move them.', seconds: 240 },
    { title: 'Turn and fry', text: 'Turn once and fry the other side.', seconds: 240 },
    { title: 'Check and serve', text: 'The flesh should be opaque and flake easily with a fork. Serve with lemon.' }
  ],
  prod_2: [
    { title: 'Get ready', text: `Pat the fish dry. Make shallow cuts on both sides. ${WASH}` },
    { title: 'Stuff and rest', text: 'Rub the rechado masala into the cuts and the belly. Rest in the fridge.', seconds: 1200 },
    { title: 'Heat the pan', text: 'Heat a pan on medium with a little oil.' },
    { title: 'Fry the first side', text: 'Lay the fish in gently.', seconds: 300 },
    { title: 'Turn and fry', text: 'Turn once with a wide spatula.', seconds: 300 },
    { title: 'Check and serve', text: 'The flesh should be opaque and flake easily. Serve hot with lemon.' }
  ],
  prod_3: [
    { title: 'Get ready', text: `Pat the prawns very dry so they sear instead of steam. ${WASH}` },
    { title: 'Season', text: 'Toss with salt, pepper and chopped garlic.' },
    { title: 'Heat the pan', text: 'Heat a wide pan on medium-high. Add butter and let it melt.' },
    { title: 'First side', text: 'Lay the prawns in one layer. Do not crowd the pan.', seconds: 120 },
    { title: 'Turn and finish', text: 'Turn and cook until pink and curled into a loose C.', seconds: 120 },
    { title: 'Serve', text: 'Take them off the heat at once. Overcooked prawns turn rubbery.' }
  ],
  prod_4: [
    { title: 'Get ready', text: `Rinse lightly and pat dry. ${WASH}` },
    { title: 'Marinate', text: 'Coat with curd, ginger-garlic paste, salt and spices. Rest in the fridge.', seconds: 1800 },
    { title: 'Brown', text: 'Brown sliced onion in oil, then add the meat and stir on medium-high.', seconds: 480 },
    { title: 'Add spices and water', text: 'Add your masala and a little water. Cover the pot.' },
    { title: 'Slow cook', text: 'Cook covered on low until tender. Stir now and then. A pressure cooker is faster.', seconds: 2700 },
    { title: 'Check and serve', text: 'The meat should be soft and come off the bone easily. Rest a few minutes.' }
  ],
  prod_5: [
    { title: 'Get ready', text: `Pat the fillets dry. Flatten the thick parts so it cooks evenly. ${WASH}` },
    { title: 'Season', text: 'Season well with salt, pepper and herbs. A short marinade helps.', seconds: 900 },
    { title: 'Heat the skillet', text: 'Heat a skillet on medium and add a little oil.' },
    { title: 'Sear the first side', text: 'Lay the fillets in and leave them alone.', seconds: 240 },
    { title: 'Turn and finish', text: 'Turn once and cook until no pink remains.', seconds: 240 },
    { title: 'Rest and serve', text: 'Cut the thickest piece open to check. Rest before slicing.', seconds: 300 }
  ],
  prod_6: [
    { title: 'Get ready', text: `Rinse lightly and pat dry. ${WASH}` },
    { title: 'Marinate', text: 'Coat with pepper, turmeric, curry leaves and salt. Longer is better.', seconds: 1800 },
    { title: 'Start the base', text: 'Cook onion and tomato in oil until soft, then add the chicken.' },
    { title: 'Cook covered', text: 'Cover and cook on low. Country chicken is firmer than farm chicken and needs longer.', seconds: 2100 },
    { title: 'Check and serve', text: 'No pink should remain and the juices run clear. Add water if you want more gravy.' }
  ],
  prod_7: [
    { title: 'Get ready', text: `Take the cubes out of the pack. They are already marinated. ${WASH}` },
    { title: 'Heat the pan', text: 'Heat a tawa on medium with a little oil, or set the air fryer.' },
    { title: 'Cook the first side', text: 'Lay the cubes in one layer. Do not crowd them.', seconds: 150 },
    { title: 'Turn and finish', text: 'Turn gently and cook the other sides. Fish cubes break easily.', seconds: 150 },
    { title: 'Check and serve', text: 'The fish should be opaque and flake easily. Serve with mint chutney.' }
  ]
};

const BY_CATEGORY: Record<string, CookStep[]> = {
  seafood: [
    { title: 'Get ready', text: `Pat dry. ${WASH}` },
    { title: 'Season', text: 'Season with salt, turmeric and chilli.' },
    { title: 'Cook', text: 'Cook on medium heat, turning once. Fish cooks quickly.' },
    { title: 'Check and serve', text: 'The flesh should be opaque and flake easily with a fork.' }
  ],
  chicken: [
    { title: 'Get ready', text: `Pat dry. ${WASH}` },
    { title: 'Season', text: 'Marinate with salt, spices and a little oil. Longer is better.' },
    { title: 'Cook', text: 'Cook on medium heat until done all the way through.' },
    { title: 'Check and serve', text: 'No pink should remain and the juices run clear.' }
  ],
  mutton: [
    { title: 'Get ready', text: `Rinse lightly and pat dry. ${WASH}` },
    { title: 'Marinate', text: 'Coat with curd, ginger-garlic paste and spices.' },
    { title: 'Brown and cook', text: 'Brown, then cook covered on low until tender.' },
    { title: 'Check and serve', text: 'The meat should be soft and tender. Rest a few minutes.' }
  ]
};

/** Cook Mode steps for a product, or null when there is nothing safe to say (for example a mixed box). */
export function getCookSteps(product: Pick<Product, 'id' | 'category'>): CookStep[] | null {
  return STEPS[product.id] ?? getCookTemplate(product.id)?.steps ?? BY_CATEGORY[normalizeCategory(product.category)] ?? null;
}

/** Recipe words shown huge and faint behind Cook Mode. Ingredients and spices only. */
const WORDS: Record<string, string[]> = {
  prod_1: ['TURMERIC', 'CHILLI', 'LEMON', 'RAVA', 'CURRY LEAF'],
  prod_2: ['RECHADO', 'RED CHILLI', 'GARLIC', 'LEMON', 'TAMARIND'],
  prod_3: ['GARLIC', 'BUTTER', 'PEPPER', 'PARSLEY', 'LEMON'],
  prod_4: ['CLOVE', 'CARDAMOM', 'CINNAMON', 'GINGER', 'ONION'],
  prod_5: ['PEPPER', 'ROSEMARY', 'GARLIC', 'LEMON', 'BUTTER'],
  prod_6: ['PEPPER', 'CURRY LEAF', 'TURMERIC', 'ONION', 'GARLIC'],
  prod_7: ['AJWAIN', 'GRAM FLOUR', 'MINT', 'CHAAT MASALA', 'LEMON']
};
const WORDS_BY_CATEGORY: Record<string, string[]> = {
  seafood: ['LEMON', 'TURMERIC', 'CHILLI', 'CURRY LEAF'],
  chicken: ['PEPPER', 'GARLIC', 'GINGER', 'HERBS'],
  mutton: ['CLOVE', 'CARDAMOM', 'CINNAMON', 'ONION']
};

/** Background for Cook Mode: the product's own finished-dish photo (shown blurred and dim) and its recipe words. */
export function getCookBackdrop(product: Pick<Product, 'id' | 'category'> & { image?: string; imageUrl?: string }): { image?: string; words: string[] } {
  const visual = PRODUCT_VISUALS_MAP[product.id];
  const image = visual?.cookedImage ?? visual?.rawImage ?? product.image ?? product.imageUrl;
  const words = WORDS[product.id] ?? getCookTemplate(product.id)?.words ?? WORDS_BY_CATEGORY[normalizeCategory(product.category)] ?? [];
  return { image, words };
}
