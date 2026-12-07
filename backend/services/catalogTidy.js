/**
 * One-off catalogue tidy requested by the business (December 2026): short product names, and net
 * weights equal to the pack size where the business confirmed it. Each change applies only while the product still has the old value, so
 * it runs harmlessly more than once and never overwrites something admin has edited since.
 */
export const SIMPLE_NAMES = [
  ['prod_1', 'Mangalore Surmai Tawa Fry (Large Steaks)', 'Surmai Steaks'],
  ['prod_2', 'Crispy Rechado White Pomfret (Whole Cleaned)', 'White Pomfret'],
  ['prod_3', 'Butter Garlic Jumbo Prawns (Cleaned & Deveined)', 'Jumbo Prawns'],
  ['prod_4', 'Kashmiri Mutton Rogan Josh (Curry & Biryani Cut)', 'Mutton Curry Cut'],
  ['prod_5', 'Golden Herb Butter Chicken Breast (Boneless Fillets)', 'Chicken Breast'],
  ['prod_6', 'Andhra Nati Koli Pepper Roast (Country Chicken Cut)', 'Country Chicken'],
  ['prod_7', 'Crispy Amritsari Fish Tikka (Ready to Cook)', 'Fish Tikka'],
  ['prod_8', 'Grand Coastal Feast Box (Surmai + Prawns + Mutton)', 'Feast Box'],
  ['sc_chicken_curry_small', 'Chicken Curry Cut - Small Pieces', 'Chicken Curry Cut (Small)'],
  ['sc_chicken_curry_large', 'Chicken Curry Cut - Large Pieces', 'Chicken Curry Cut (Large)'],
  ['sc_chicken_curry_family', 'Chicken Curry Cut - Family Pack', 'Chicken Family Pack'],
  ['sc_chicken_curry_skin', 'Chicken Curry Cut with Skin - Small Pieces', 'Chicken With Skin'],
  ['sc_chicken_drumsticks', 'Chicken Drumsticks - Pack of 6', 'Chicken Drumsticks'],
  ['sc_chicken_wings', 'Chicken Wings - Pack of 8', 'Chicken Wings'],
  ['sc_chicken_lollipop', 'Chicken Lollipop - Pack of 10', 'Chicken Lollipop'],
  ['sc_chicken_mince', 'Chicken Mince (Keema)', 'Chicken Keema'],
  ['sc_mutton_mince', 'Goat Mince (Keema)', 'Goat Keema'],
  ['sc_mutton_chops', 'Goat Chops (Ribs & Chops)', 'Goat Chops'],
  ['sc_mutton_paya', 'Goat Paya (Trotters) - 6 Pieces', 'Goat Paya'],
  ['sc_mutton_brain', 'Goat Brain (Bheja) - 2 Pieces', 'Goat Brain'],
  ['sc_fish_rohu', 'Rohu - Bengali Cut', 'Rohu'],
  ['sc_fish_katla', 'Katla - Bengali Cut', 'Katla'],
  ['sc_fish_bhetki', 'Bhetki (Sea Bass) - Curry Cut', 'Bhetki'],
  ['sc_fish_pabda', 'Pabda - Whole Cleaned', 'Pabda'],
  ['sc_fish_hilsa', 'Hilsa (Ilish) - Whole Fish, Curry Cut', 'Hilsa'],
  ['sc_fish_rawas', 'Rawas (Indian Salmon) Steaks', 'Rawas Steaks'],
  ['sc_fish_bangda', 'Bangda (Indian Mackerel) - Whole Cleaned', 'Bangda'],
  ['sc_fish_bombil', 'Bombil (Bombay Duck) - Cleaned', 'Bombil'],
  ['sc_fish_small_prawns', 'Small Prawns - Cleaned & Deveined', 'Small Prawns'],
  ['sc_fish_crab', 'Mud Crab - Cleaned', 'Mud Crab'],
  ['sc_eggs_classic_6', 'Classic Eggs - Pack of 6', 'Eggs (6)'],
  ['sc_eggs_classic_12', 'Classic Eggs - Pack of 12', 'Eggs (12)'],
  ['sc_eggs_classic_30', 'Classic Eggs - Tray of 30', 'Eggs (30)'],
  ['sc_eggs_brown_6', 'Brown Eggs - Pack of 6', 'Brown Eggs (6)'],
  ['sc_eggs_country_6', 'Country (Nati) Eggs - Pack of 6', 'Country Eggs (6)'],
  ['sc_eggs_duck_6', 'Duck Eggs - Pack of 6', 'Duck Eggs (6)']
];

/** Packs the business confirmed are filled to the full pack size: [id, pack size, old net weight]. */
export const FULL_NET_PACKS = [
  ['prod_1', '500g', '450g'],
  ['prod_2', '400g', '380g'],
  ['prod_3', '350g', '300g'],
  ['prod_4', '500g', '450g'],
  ['prod_6', '600g', '550g']
];

/** Product descriptions rewritten (December 2026): [id, old description, new description]. */
export const DESCRIPTIONS = [
  [ 'sc_eggs_classic_6', 'Farm-fresh white eggs.', 'White eggs in a pack of 6, for omelettes, bhurji, boiled eggs and egg curry.' ],
  [ 'sc_eggs_classic_12', 'Farm-fresh white eggs, family pack.', 'White eggs in a pack of 12, a family pack for breakfasts, baking and curries.' ],
  [ 'sc_eggs_classic_30', 'A full tray of farm-fresh white eggs.', 'A full tray of 30 white eggs for big families, baking and bulk cooking.' ],
  [ 'sc_eggs_brown_6', 'Brown-shell eggs.', 'Brown-shell eggs in a pack of 6, for breakfast, egg curry and baking.' ]
];

export function catalogTidyOperations() {
  return [
    ...SIMPLE_NAMES.map(([id, from, to]) => ({ updateOne: { filter: { id, name: from }, update: { $set: { name: to } } } })),
    ...DESCRIPTIONS.map(([id, from, to]) => ({ updateOne: { filter: { id, description: from }, update: { $set: { description: to } } } })),
    ...FULL_NET_PACKS.map(([id, unit, netWeight]) => ({ updateOne: { filter: { id, unit, netWeight }, update: { $set: { netWeight: unit } } } }))
  ];
}

let done = null;

/** Runs once per server instance; a failure is logged and retried on a later request. */
export function tidyCatalogOnce(Product) {
  if (!done) {
    done = Product.bulkWrite(catalogTidyOperations(), { ordered: false }).catch(err => {
      console.error('[Catalog tidy] failed:', err?.message || err);
      done = null;
    });
  }
  return done;
}
