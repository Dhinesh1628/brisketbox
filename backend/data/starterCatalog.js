/**
 * Starter catalogue: everyday cuts for Bengaluru, Kolkata and Mumbai (chicken, mutton, fish, eggs).
 * Admin adds these once from Admin -> Products ("Add starter catalogue"); products that already
 * exist (same id) are skipped, so pressing it twice is harmless. Prices are drafts: edit them in
 * Admin -> Products. Prices follow Licious Bangalore listings (December 2026), with
 * pack sizes matched to theirs; duck eggs have no Licious listing and keep a draft price. Pictures are plain "photo coming soon" cards until real shop photos are uploaded.
 */

const IMG = {
  'Fresh Chicken': '/images/products/placeholder-chicken.webp',
  'Tender Mutton': '/images/products/placeholder-mutton.webp',
  'Fish & Seafood': '/images/products/placeholder-fish.webp',
  Eggs: '/images/products/placeholder-eggs.webp'
};

/** Placeholder picture for a category (used when a product has no photo yet). */
export const placeholderImageFor = (category) => {
  const c = String(category || '').toLowerCase();
  if (c.includes('chicken')) return IMG['Fresh Chicken'];
  if (c.includes('mutton') || c.includes('goat')) return IMG['Tender Mutton'];
  if (c.includes('fish') || c.includes('seafood')) return IMG['Fish & Seafood'];
  if (c.includes('egg')) return IMG.Eggs;
  return '/images/placeholder.webp';
};

/**
 * Products that have their own photo at frontend/public/images/products/<id>.webp.
 * Listed here (not looked up on disk) because the server on Vercel does not have the site's image
 * files. Add an id when you add its photo; a test checks this list matches the files.
 */
export const STARTER_PHOTO_IDS = new Set([
  'sc_chicken_curry_small', 'sc_chicken_curry_large', 'sc_chicken_curry_family', 'sc_chicken_curry_skin',
  'sc_chicken_thigh_boneless', 'sc_chicken_drumsticks', 'sc_chicken_wings', 'sc_chicken_lollipop', 'sc_chicken_mince', 'sc_chicken_liver',
  'sc_mutton_boneless', 'sc_mutton_mince', 'sc_mutton_chops', 'sc_mutton_shoulder_curry', 'sc_mutton_paya', 'sc_mutton_liver', 'sc_mutton_brain',
  'sc_fish_rohu', 'sc_fish_katla', 'sc_fish_bhetki', 'sc_fish_pabda', 'sc_fish_hilsa', 'sc_fish_rawas', 'sc_fish_bombil', 'sc_fish_basa', 'sc_fish_small_prawns', 'sc_fish_crab', 'sc_fish_squid_rings', 'sc_fish_bangda',
  'sc_eggs_classic_6', 'sc_eggs_classic_12', 'sc_eggs_classic_30', 'sc_eggs_brown_6', 'sc_eggs_country_6', 'sc_eggs_duck_6'
]);

/** True for the plain "photo coming soon" pictures. */
export const isPlaceholderImage = (src) => !src || /\/images\/(products\/placeholder-[a-z]+|placeholder)\.webp$/.test(String(src));

// [id, name, category, price, mrp, unit, netWeight, grossWeight, pieces, serves, cutStyle, description, stock?]
const ROWS = [
  // Chicken (10)
  ['sc_chicken_curry_small', 'Chicken Curry Cut - Small Pieces', 'Fresh Chicken', 205, 244, '500g', '500g', '550g', '12-18 Pieces', 'Serves 4', 'Curry Cut', 'Bone-in pieces from the whole bird, cut small for curries, biryani and saaru.'],
  ['sc_chicken_curry_large', 'Chicken Curry Cut - Large Pieces', 'Fresh Chicken', 205, 244, '500g', '500g', '550g', '7-11 Pieces', 'Serves 3-4', 'Curry Cut', 'Bigger bone-in pieces that stay juicy in slow-cooked gravies and roasts.'],
  ['sc_chicken_curry_family', 'Chicken Curry Cut - Family Pack', 'Fresh Chicken', 390, 453, '1kg', '1kg', '1.1kg', '24-36 Pieces', 'Serves 6', 'Curry Cut', 'A 1 kg pack of small curry-cut pieces for family meals and Sunday cooking.'],
  ['sc_chicken_curry_skin', 'Chicken Curry Cut with Skin - Small Pieces', 'Fresh Chicken', 217, 241, '500g', '500g', '550g', '12-14 Pieces', 'Serves 4', 'Curry Cut', 'Skin-on small curry-cut pieces for a richer curry, saaru and biryani.'],
  ['sc_chicken_thigh_boneless', 'Chicken Thigh Boneless', 'Fresh Chicken', 348, 414, '450g', '450g', '480g', '3-5 Pieces', 'Serves 3', 'Boneless Fillet', 'Boneless thigh meat that stays tender for tikka, kebabs and stir-fries.'],
  ['sc_chicken_drumsticks', 'Chicken Drumsticks - Pack of 6', 'Fresh Chicken', 318, 378, '6 pcs', '450-500g', '520g', '6 Pieces', 'Serves 2-3', 'Assorted Cuts', 'Six skinless drumsticks for tandoori, fry and ghee roast.'],
  ['sc_chicken_wings', 'Chicken Wings - Pack of 8', 'Fresh Chicken', 165, 174, '8 pcs', '8 wings', '8 wings', '8 Pieces', 'Serves 2', 'Assorted Cuts', 'Whole wings, cleaned, for chilli chicken, fry and barbecue.'],
  ['sc_chicken_lollipop', 'Chicken Lollipop - Pack of 10', 'Fresh Chicken', 215, 226, '10 pcs', '10 pieces', '10 pieces', '10 Pieces', 'Serves 2', 'Assorted Cuts', 'Wing lollipops, frenched and ready to marinate for a party starter.'],
  ['sc_chicken_mince', 'Chicken Mince (Keema)', 'Fresh Chicken', 329, 347, '450g', '450g', '470g', 'Minced', 'Serves 3-4', 'Assorted Cuts', 'Freshly minced boneless chicken for keema, kebabs and cutlets.'],
  ['sc_chicken_liver', 'Chicken Liver', 'Fresh Chicken', 175, 185, '350g', '350g', '370g', '7-9 Pieces', 'Serves 2-3', 'Assorted Cuts', 'Cleaned chicken liver for a quick masala fry.'],
  // Mutton (7)
  ['sc_mutton_boneless', 'Goat Boneless', 'Tender Mutton', 615, 676, '250g', '250g', '270g', '7-8 Pieces', 'Serves 2-3', 'Boneless Fillet', 'Lean boneless goat pieces for pepper fry, kebabs and quick curries.'],
  ['sc_mutton_mince', 'Goat Mince (Keema)', 'Tender Mutton', 375, 436, '225g', '225g', '240g', 'Minced', 'Serves 1-2', 'Assorted Cuts', 'Freshly minced goat meat for keema pav, kheema unde and seekh kebab.'],
  ['sc_mutton_chops', 'Goat Chops (Ribs & Chops)', 'Tender Mutton', 579, 623, '300g', '300g', '320g', '3-5 Pieces', 'Serves 1-2', 'Assorted Cuts', 'Rib and shoulder chops for mutton chaap and pepper chops.'],
  ['sc_mutton_shoulder_curry', 'Goat Shoulder Curry Cut', 'Tender Mutton', 995, 1093, '500g', '500g', '520g', '10-14 Pieces', 'Serves 3-4', 'Curry Cut', 'Bone-in shoulder pieces for kosha mangsho, rassa and slow curries.'],
  ['sc_mutton_paya', 'Goat Paya (Trotters) - 6 Pieces', 'Tender Mutton', 295, 307, '6 pcs', '6 trotters', '6 trotters', '6 Trotters', 'Serves 2', 'Assorted Cuts', 'Cleaned and cut trotters for paya and kaal soup.'],
  ['sc_mutton_liver', 'Goat Liver', 'Tender Mutton', 239, 249, '100g', '100g', '110g', 'Chunks', 'Serves 1-2', 'Assorted Cuts', 'Fresh goat liver in chunks for a masala fry.'],
  ['sc_mutton_brain', 'Goat Brain (Bheja) - 2 Pieces', 'Tender Mutton', 319, 375, '2 pcs', '2 pieces', '2 pieces', '2 Pieces', 'Serves 2-3', 'Whole Cleaned', 'Cleaned goat brain for bheja fry.'],
  // Fish & seafood (12)
  ['sc_fish_rohu', 'Rohu - Bengali Cut', 'Fish & Seafood', 284, 355, '500g', '500g', '520g', '6-9 Pieces', 'Serves 3', 'Steaks', 'Freshwater rohu in Bengali-style pieces for macher jhol and fish fry.'],
  ['sc_fish_katla', 'Katla - Bengali Cut', 'Fish & Seafood', 407, 509, '500g', '500g', '520g', '6-10 Pieces', 'Serves 3-4', 'Steaks', 'Katla in Bengali-style pieces for doi katla and kalia.'],
  ['sc_fish_bhetki', 'Bhetki (Sea Bass) - Curry Cut', 'Fish & Seafood', 689, 755, '300g', '300g', '320g', '5-10 Pieces', 'Serves 2-3', 'Steaks', 'Bhetki in curry-cut pieces for paturi, fish fry and kalia.'],
  ['sc_fish_pabda', 'Pabda - Whole Cleaned', 'Fish & Seafood', 366, 455, '350g', '350g', '370g', '4-8 Fish', 'Serves 3-4', 'Whole Cleaned', 'Small whole pabda, cleaned and gutted, for pabda jhal.'],
  ['sc_fish_hilsa', 'Hilsa (Ilish) - Whole Fish, Curry Cut', 'Fish & Seafood', 2899, 3219, '1 fish', '1 fish', '1 fish', 'Whole fish, cut', 'Serves 2-3', 'Steaks', 'Seasonal hilsa for shorshe ilish. Available only when in season.', 0],
  ['sc_fish_bangda', 'Bangda (Indian Mackerel) - Whole Cleaned', 'Fish & Seafood', 459, 499, '500g', '450-500g', '520g', '3-5 Fish', 'Serves 2-3', 'Whole Cleaned', 'Whole mackerel, cleaned with tail, for rava fry and curry.'],
  ['sc_fish_rawas', 'Rawas (Indian Salmon) Steaks', 'Fish & Seafood', 1168, 1425, '350g', '350g', '370g', '3-5 Steaks', 'Serves 1-2', 'Steaks', 'Rawas steaks for tawa fry and Koli-style curry.'],
  ['sc_fish_bombil', 'Bombil (Bombay Duck) - Cleaned', 'Fish & Seafood', 209, 265, '300g', '300g', '320g', '6-10 Fish', 'Serves 2-3', 'Whole Cleaned', 'Cleaned bombil for crisp bombil fry. Very delicate: cook the same day.'],
  ['sc_fish_basa', 'Basa Fillet', 'Fish & Seafood', 393, 529, '450g', '450g', '470g', '1-3 Fillets', 'Serves 2-3', 'Boneless Fillet', 'Mild boneless fillets for fish fingers, fry and grilling.'],
  ['sc_fish_small_prawns', 'Small Prawns - Cleaned & Deveined', 'Fish & Seafood', 377, 445, '250g', '250g', '260g', '40-55 Pieces', 'Serves 3-4', 'Whole Cleaned', 'Small prawns, shelled and deveined, for koliwada, kolambi curry and pulao.'],
  ['sc_fish_crab', 'Mud Crab - Cleaned', 'Fish & Seafood', 1349, 1349, '500g', '500g', '550g', '2-4 Crabs', 'Serves 2-3', 'Whole Cleaned', 'Cleaned and cut mud crab for crab masala and crab curry.'],
  ['sc_fish_squid_rings', 'Squid Rings', 'Fish & Seafood', 980, 1065, '350g', '350g', '370g', '60-80 Rings', 'Serves 5-6', 'Assorted Cuts', 'Cleaned squid cut into rings for fry and butter-garlic.'],
  // Eggs (6)
  ['sc_eggs_classic_6', 'Classic Eggs - Pack of 6', 'Eggs', 93, 111, '6 pcs', '6 eggs', '6 eggs', '6 Eggs', 'Serves 2-3', 'Whole', 'Farm-fresh white eggs.'],
  ['sc_eggs_classic_12', 'Classic Eggs - Pack of 12', 'Eggs', 180, 222, '12 pcs', '12 eggs', '12 eggs', '12 Eggs', 'Serves 4-6', 'Whole', 'Farm-fresh white eggs, family pack.'],
  ['sc_eggs_classic_30', 'Classic Eggs - Tray of 30', 'Eggs', 438, 555, '30 pcs', '30 eggs', '30 eggs', '30 Eggs', 'Serves 10+', 'Whole', 'A full tray of farm-fresh white eggs.'],
  ['sc_eggs_brown_6', 'Brown Eggs - Pack of 6', 'Eggs', 125, 147, '6 pcs', '6 eggs', '6 eggs', '6 Eggs', 'Serves 2-3', 'Whole', 'Brown-shell eggs.'],
  ['sc_eggs_country_6', 'Country (Nati) Eggs - Pack of 6', 'Eggs', 137, 159, '6 pcs', '6 eggs', '6 eggs', '6 Eggs', 'Serves 2-3', 'Whole', 'Smaller country-hen eggs with a rich yolk.'],
  ['sc_eggs_duck_6', 'Duck Eggs - Pack of 6', 'Eggs', 129, 149, '6 pcs', '6 eggs', '6 eggs', '6 Eggs', 'Serves 2-3', 'Whole', 'Duck eggs (hansher dim) for dim-er dalna and curries.']
];

export const STARTER_CATALOG = ROWS.map(([id, name, category, price, mrp, unit, netWeight, grossWeight, pieces, serves, cutStyle, description, stock = 20]) => {
  const img = STARTER_PHOTO_IDS.has(id) ? `/images/products/${id}.webp` : IMG[category];
  return {
    id,
    name,
    category,
    description,
    price,
    mrp,
    unit,
    netWeight,
    grossWeight,
    pieces,
    serves,
    eta: 'Scheduled Delivery',
    chillingMethod: 'Cold Chain',
    catchDate: '',
    origin: '',
    cutStyle,
    stock,
    image: img,
    imageUrl: img
  };
});
