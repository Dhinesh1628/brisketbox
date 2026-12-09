import type { CookingGuide } from './cookingGuides';
import type { CookStep } from './cookSteps';

/**
 * Cooking help for the catalog products that have no hand-written guide (the sc_ products):
 * one template per kind of cut, mapped by product id below. Plain kitchen guidance only:
 * no temperatures in numbers, no delivery promises, and times are stored as seconds.
 * Have someone who cooks read these before relying on them.
 */
export interface CookTemplate {
  guide: CookingGuide;
  steps: CookStep[];
  /** Recipe words shown huge and faint behind Cook Mode. */
  words: string[];
}

const WASH = 'Wash your hands and the board after touching raw meat or fish.';
const DONE_FISH = 'Cook until the flesh turns opaque and flakes easily with a fork.';
const DONE_POULTRY = 'Cook until no pink remains and juices run clear. Cut the thickest piece open to check.';
const DONE_MEAT = 'Cook until no pink remains inside and the meat is tender.';

const step = (title: string, text: string, seconds?: number): CookStep => ({ title, text, seconds });

const fishPieces: CookTemplate = {
  guide: {
    methods: [
      { name: 'Fry, then jhol', how: 'Marinate with turmeric and salt, fry lightly, then simmer in a thin onion-ginger gravy.' },
      { name: 'Fish fry', how: 'Rub with chilli, turmeric and salt, then shallow fry on medium heat, turning once.' }
    ],
    tips: ['Pat dry before frying so it browns and does not splash.', 'Turn only once so the pieces stay whole.'],
    doneCheck: DONE_FISH
  },
  steps: [
    step('Get ready', `Rinse lightly and pat the pieces dry. ${WASH}`),
    step('Marinate', 'Rub with turmeric and salt. Rest in the fridge.', 900),
    step('Fry the first side', 'Heat oil on medium. Lay the pieces in and leave them alone.', 150),
    step('Turn and fry', 'Turn once and fry the other side until lightly golden.', 150),
    step('Simmer in the gravy', 'Slide the pieces into your simmering gravy. Cook covered on low.', 480),
    step('Check and serve', `${DONE_FISH} Serve with rice.`)
  ],
  words: ['TURMERIC', 'MUSTARD OIL', 'GINGER', 'NIGELLA', 'GREEN CHILLI']
};

const hilsa: CookTemplate = {
  guide: {
    methods: [
      { name: 'Shorshe ilish', how: 'Cook in a mustard paste gravy with green chillies, covered, on low heat.' },
      { name: 'Steamed', how: 'Coat in mustard paste and steam in a closed box until cooked through.' }
    ],
    tips: ['Handle gently. Hilsa is soft and breaks easily.', 'Grind the mustard with salt and green chilli just before using. Long grinding or long cooking turns it bitter.', 'Hilsa has many fine bones, so eat slowly.'],
    doneCheck: DONE_FISH
  },
  steps: [
    step('Get ready', `Rinse gently and pat dry. ${WASH}`),
    step('Marinate', 'Coat with salt, turmeric and mustard paste. Rest in the fridge.', 900),
    step('Build the gravy', 'Warm mustard oil on low. Add green chillies and a little water.'),
    step('Cook gently', 'Lay the pieces in. Cover and cook on low. Shake the pan, do not stir.', 600),
    step('Check and serve', `${DONE_FISH} Serve with plain rice.`)
  ],
  words: ['MUSTARD', 'GREEN CHILLI', 'TURMERIC', 'MUSTARD OIL']
};

const smallWholeFish: CookTemplate = {
  guide: {
    methods: [
      { name: 'Jhal', how: 'Marinate and quickly fry, then cook briefly in a hot mustard-chilli gravy.' },
      { name: 'Crisp fry', how: 'Coat in rice flour or rava and shallow fry on medium heat.' }
    ],
    tips: ['Small fish cook fast. Overcooking dries them out.', 'Cook the same day you get them.'],
    doneCheck: DONE_FISH
  },
  steps: [
    step('Get ready', `Rinse lightly and pat dry. ${WASH}`),
    step('Marinate', 'Coat with turmeric, chilli and salt.', 600),
    step('Heat the pan', 'Heat oil on medium.'),
    step('Fry the first side', 'Lay the fish in without crowding.', 120),
    step('Turn and fry', 'Turn once and fry the other side.', 120),
    step('Check and serve', `${DONE_FISH} Serve at once while crisp.`)
  ],
  words: ['TURMERIC', 'CHILLI', 'RICE FLOUR', 'LEMON']
};

const bangda: CookTemplate = {
  guide: {
    methods: [
      { name: 'Rava fry', how: 'Make shallow slits, marinate with chilli and turmeric, coat in rava and shallow fry on medium heat.' },
      { name: 'Curry', how: 'Fry lightly, then simmer in a coconut or tamarind gravy.' }
    ],
    tips: ['Make shallow slits on both sides so the masala goes in and the thick body cooks evenly.', 'Bangda is oily, so it needs little oil in the pan.'],
    doneCheck: DONE_FISH
  },
  steps: [
    step('Get ready', `Rinse lightly, pat dry and make shallow slits on both sides. ${WASH}`),
    step('Marinate', 'Rub chilli, turmeric, salt and lemon into the slits. Rest in the fridge.', 900),
    step('Coat and heat', 'Coat in rava. Heat a little oil in a pan on medium.'),
    step('Fry the first side', 'Lay the fish in. Leave it alone so the crust sets.', 270),
    step('Turn and fry', 'Turn once and fry the other side.', 270),
    step('Check and serve', `${DONE_FISH} Serve with lemon.`)
  ],
  words: ['CHILLI', 'TURMERIC', 'RAVA', 'LEMON', 'CURRY LEAF']
};

const fishSteaksTawa: CookTemplate = {
  guide: {
    methods: [
      { name: 'Tawa fry', how: 'Marinate with chilli, turmeric and lemon. Shallow fry on medium heat, turning once.' },
      { name: 'Koli-style curry', how: 'Add to a simmering coconut or tamarind gravy for the last few minutes.' }
    ],
    tips: ['Pat dry before frying so it browns.', 'Turn only once so the steaks stay whole.'],
    doneCheck: DONE_FISH
  },
  steps: [
    step('Get ready', `Pat the steaks dry with a paper towel. ${WASH}`),
    step('Marinate', 'Rub with chilli, turmeric, salt and a squeeze of lemon. Rest in the fridge.', 1200),
    step('Heat the tawa', 'Heat a tawa on medium with a little oil. Dust the steaks with rava.'),
    step('Fry the first side', 'Lay the steaks in. Do not move them.', 240),
    step('Turn and fry', 'Turn once and fry the other side.', 240),
    step('Check and serve', `${DONE_FISH} Serve with lemon.`)
  ],
  words: ['CHILLI', 'TURMERIC', 'LEMON', 'RAVA', 'CURRY LEAF']
};

const fishFillet: CookTemplate = {
  guide: {
    methods: [
      { name: 'Pan fry', how: 'Season and fry in a little oil on medium heat, turning once with a wide spatula.' },
      { name: 'Fish fingers', how: 'Cut into strips, coat in crumbs and shallow fry until golden.' }
    ],
    tips: ['Pat very dry. Fillets are soft and easily break.', 'Turn only once.'],
    doneCheck: DONE_FISH
  },
  steps: [
    step('Get ready', `Pat the fillets very dry. ${WASH}`),
    step('Season', 'Season with salt, pepper and lemon. Add a light coat of flour if you like.', 300),
    step('Heat the pan', 'Heat a pan on medium with a little oil.'),
    step('Fry the first side', 'Lay the fillets in gently. Leave them alone.', 150),
    step('Turn and finish', 'Turn once with a wide spatula and cook the other side. Thin fillets cook fast.', 120),
    step('Check and serve', `${DONE_FISH} Serve with lemon.`)
  ],
  words: ['LEMON', 'PEPPER', 'BREADCRUMB', 'GARLIC']
};

const prawns: CookTemplate = {
  guide: {
    methods: [
      { name: 'Koliwada', how: 'Coat in spiced gram flour batter and deep or shallow fry until crisp.' },
      { name: 'Prawn curry', how: 'Add to a ready masala for the last few minutes of cooking.' }
    ],
    tips: ['Prawns cook fast. Overcooking makes them rubbery.', 'Pat dry before they go in the pan.'],
    doneCheck: 'Cook until they turn pink and opaque, and curl into a loose C shape.'
  },
  steps: [
    step('Get ready', `Pat the prawns very dry. ${WASH}`),
    step('Season', 'Toss with turmeric, chilli, salt and lemon.', 600),
    step('Heat the pan', 'Heat oil on medium-high.'),
    step('Cook the first side', 'Lay the prawns in one layer. Do not crowd the pan.', 60),
    step('Turn and finish', 'Turn and cook until pink and curled. Small prawns need very little time.', 60),
    step('Serve', 'Take them off the heat at once.')
  ],
  words: ['TURMERIC', 'CHILLI', 'GARLIC', 'LEMON', 'CURRY LEAF']
};

const crab: CookTemplate = {
  guide: {
    methods: [
      { name: 'Crab masala', how: 'Cook an onion-tomato masala, then add the crab pieces and cook covered.' },
      { name: 'Crab curry', how: 'Simmer the pieces in a coconut or tamarind gravy.' }
    ],
    tips: ['Crack the claws lightly before cooking so the masala gets in.', 'Keep a bowl handy for shells.'],
    doneCheck: 'Cook until the shells turn bright orange-red and the meat is opaque and firm.'
  },
  steps: [
    step('Get ready', `Rinse the pieces well. Lightly crack the claws. ${WASH}`),
    step('Make the masala', 'Cook onion, ginger-garlic and tomato in oil until soft, then add spices.', 420),
    step('Add the crab', 'Add the crab pieces and coat in the masala.'),
    step('Cook covered', 'Cover and cook on medium-low. Stir once or twice. Add a splash of water if it dries.', 1080),
    step('Check and serve', 'The shells should be bright orange-red and the meat firm and opaque. Rest briefly.')
  ],
  words: ['GINGER', 'GARLIC', 'TOMATO', 'CORIANDER', 'PEPPER']
};

const squid: CookTemplate = {
  guide: {
    methods: [
      { name: 'Quick fry', how: 'Fry in hot oil for only a minute or two until just opaque.' },
      { name: 'Butter garlic', how: 'Toss in hot butter and garlic for a minute, then take off the heat.' }
    ],
    tips: ['Cook very briefly or very long. In between, squid turns rubbery.', 'Pat dry so it fries and does not steam.'],
    doneCheck: 'Cook until the rings turn white and opaque and are just firm.'
  },
  steps: [
    step('Get ready', `Pat the rings very dry. ${WASH}`),
    step('Season', 'Toss with salt, pepper and lemon. Add flour or batter if you like.'),
    step('Heat the pan', 'Heat oil on high until very hot.'),
    step('Cook fast', 'Add the rings in a single layer and cook only briefly.', 90),
    step('Serve', 'Take them out at once. Overcooked squid turns rubbery.')
  ],
  words: ['GARLIC', 'BUTTER', 'LEMON', 'PEPPER']
};

const muttonBoneless: CookTemplate = {
  guide: {
    methods: [
      { name: 'Pepper fry', how: 'Marinate, brown with onion, then cook covered on low until tender and dry roast.' },
      { name: 'Quick curry', how: 'Brown, add masala and water, and pressure cook until soft.' }
    ],
    tips: ['Brown the meat well for a deeper flavour.', 'Test one piece before you stop cooking.'],
    doneCheck: DONE_MEAT
  },
  steps: [
    step('Get ready', `Rinse lightly and pat dry. ${WASH}`),
    step('Marinate', 'Coat with curd, ginger-garlic paste, pepper and salt. Rest in the fridge.', 900),
    step('Brown', 'Brown onion in oil, then add the meat and cook on medium-high.', 360),
    step('Cook covered', 'Add a little water. Cover and cook on low until tender, or pressure cook.', 1500),
    step('Dry roast', 'Uncover and stir on higher heat until the masala clings.', 300),
    step('Check and serve', 'The meat should be soft with no pink inside. Finish with pepper.')
  ],
  words: ['PEPPER', 'GINGER', 'GARLIC', 'CURRY LEAF', 'ONION']
};

const muttonCurryCut: CookTemplate = {
  guide: {
    methods: [
      { name: 'Kosha or rassa', how: 'Brown with onion and spices, then cook covered until the meat is tender.' },
      { name: 'Pressure cook', how: 'Pressure cook the marinated pieces, then reduce the gravy.' }
    ],
    tips: ['Brown the meat first for a deeper flavour.', 'Cooking time depends on the pieces. Test one before you stop.'],
    doneCheck: DONE_MEAT
  },
  steps: [
    step('Get ready', `Rinse lightly and pat dry. ${WASH}`),
    step('Marinate', 'Coat with curd, ginger-garlic paste, salt and spices. Rest in the fridge.', 1800),
    step('Brown', 'Brown sliced onion in oil, then add the meat and stir on medium-high.', 480),
    step('Add spices and water', 'Add your masala and a little water. Cover the pot.'),
    step('Slow cook', 'Cook covered on low until tender. Stir now and then. A pressure cooker is much faster.', 3000),
    step('Check and serve', 'The meat should be soft and come off the bone easily. Rest briefly.')
  ],
  words: ['CLOVE', 'CARDAMOM', 'CINNAMON', 'GINGER', 'ONION']
};

const keema: CookTemplate = {
  guide: {
    methods: [
      { name: 'Keema masala', how: 'Brown onion, add the mince, break it up and cook with spices until dry.' },
      { name: 'Kebabs or cutlets', how: 'Mix with spices and herbs, shape, and shallow fry until cooked through.' }
    ],
    tips: ['Break up the mince as it cooks so it does not clump.', 'Mince spoils faster than whole cuts. Cook it the same day.'],
    doneCheck: 'Cook until no pink remains anywhere and the mince is browned and crumbly.'
  },
  steps: [
    step('Get ready', `Keep the mince chilled until you cook. ${WASH}`),
    step('Brown the onion', 'Brown chopped onion with ginger-garlic in oil.', 360),
    step('Add the mince', 'Add the mince and break it up with the back of a spoon. Stir often.', 480),
    step('Spice and cover', 'Add masala and a splash of water. Cover and cook on low.', 600),
    step('Dry it down', 'Uncover and stir until the moisture is gone and the mince is browned.', 240),
    step('Check and serve', 'No pink should remain. Finish with coriander and serve hot.')
  ],
  words: ['ONION', 'GINGER', 'GARLIC', 'GARAM MASALA', 'CORIANDER']
};

const muttonChops: CookTemplate = {
  guide: {
    methods: [
      { name: 'Chaap', how: 'Marinate well, cook covered until tender, then sear to finish.' },
      { name: 'Pepper chops', how: 'Cook with pepper and onion, then sear in a hot pan.' }
    ],
    tips: ['Chops need a long marinate or slow cooking to turn tender.', 'Rest after searing for a juicier bite.'],
    doneCheck: DONE_MEAT
  },
  steps: [
    step('Get ready', `Pat the chops dry. ${WASH}`),
    step('Marinate', 'Coat with curd, ginger-garlic paste, pepper and salt. Rest in the fridge.', 1800),
    step('Cook until tender', 'Cook covered on low, or pressure cook, until almost tender.', 1500),
    step('Sear the first side', 'Heat a pan on medium-high with a little oil and sear.', 180),
    step('Turn and sear', 'Turn once and sear the other side.', 180),
    step('Rest and serve', 'No pink should remain. Rest a few minutes before serving.', 180)
  ],
  words: ['PEPPER', 'GINGER', 'GARLIC', 'CLOVE', 'CURD']
};

const paya: CookTemplate = {
  guide: {
    methods: [
      { name: 'Paya soup', how: 'Rinse and blanch, then pressure cook for a long time with onion and whole spices.' },
      { name: 'Kaal soup', how: 'Slow cook with ginger, pepper and turmeric until the broth turns thick.' }
    ],
    tips: ['Rinse and blanch first to keep the broth clear.', 'Paya needs a long, slow cook. Do not rush it.'],
    doneCheck: 'Cook until the meat is soft and falls off the bone, and the broth is thick.'
  },
  steps: [
    step('Get ready', `Rinse the pieces very well under running water. ${WASH}`),
    step('Blanch', 'Boil in water for a short while, drain and rinse again.', 480),
    step('Start the base', 'Cook onion, ginger-garlic and whole spices in oil, then add the paya and turmeric.', 420),
    step('Pressure cook', 'Add plenty of water. Pressure cook until the meat is very soft.', 3000),
    step('Check and thicken', 'Open only when the pressure has fully dropped. The meat should fall off the bone. If it is still firm, cook it longer. Simmer to thicken.', 600),
    step('Serve', 'Serve hot with bread, and a squeeze of lemon.')
  ],
  words: ['GINGER', 'PEPPER', 'TURMERIC', 'CLOVE', 'CARDAMOM']
};

const offalLiver: CookTemplate = {
  guide: {
    methods: [
      { name: 'Masala fry', how: 'Cook with onion and spices on medium heat until fully cooked and the masala clings.' }
    ],
    tips: ['Liver cooks quickly and turns hard if overcooked, but it must be cooked all the way through.', 'Rinse well and cut into even pieces.'],
    doneCheck: 'Cook until no pink or red remains inside any piece.'
  },
  steps: [
    step('Get ready', `Rinse well and cut into even pieces. ${WASH}`),
    step('Marinate', 'Coat with turmeric, chilli, pepper and salt.', 600),
    step('Start the onions', 'Cook sliced onion in oil until golden.', 300),
    step('Add the liver', 'Add the pieces and stir on medium heat. Cook covered for part of the time.', 480),
    step('Dry fry', 'Uncover and stir until the masala clings.', 180),
    step('Check and serve', 'Cut a piece open. No pink or red should remain inside.')
  ],
  words: ['PEPPER', 'ONION', 'TURMERIC', 'CURRY LEAF', 'CHILLI']
};

const brain: CookTemplate = {
  guide: {
    methods: [
      { name: 'Bheja fry', how: 'Cook gently with onion, tomato and spices, breaking it up as it firms.' }
    ],
    tips: ['Rinse very gently. Brain is soft and breaks easily.', 'It must be cooked all the way through until firm.'],
    doneCheck: 'Cook until it is firm and opaque all through and no raw, soft or pink parts remain.'
  },
  steps: [
    step('Get ready', `Rinse very gently in cold water and drain. ${WASH}`),
    step('Make the masala', 'Cook onion, ginger-garlic, green chilli and tomato in oil.', 420),
    step('Add the brain', 'Add it whole and let it start to set before you stir.'),
    step('Cook through', 'Break it up gently and cook on medium-low, stirring often, until firm.', 480),
    step('Check and serve', 'Nothing should look raw, soft or pink. Finish with pepper and coriander.')
  ],
  words: ['ONION', 'GINGER', 'GREEN CHILLI', 'PEPPER', 'CORIANDER']
};

const chickenCurrySmall: CookTemplate = {
  guide: {
    methods: [
      { name: 'Curry or biryani', how: 'Marinate, brown with onion, then cook covered on low heat until done.' },
      { name: 'Saaru', how: 'Cook in a thin spiced broth with pepper and curry leaves.' }
    ],
    tips: ['Marinate for 30 minutes or more for flavour.', 'Brown the onions well for a deeper gravy.'],
    doneCheck: DONE_POULTRY
  },
  steps: [
    step('Get ready', `Rinse lightly and pat dry. ${WASH}`),
    step('Marinate', 'Coat with curd, turmeric, chilli and salt. Rest in the fridge.', 900),
    step('Start the base', 'Cook onion and tomato in oil until soft, then add the chicken.', 420),
    step('Cook covered', 'Cover and cook on low, stirring now and then.', 1200),
    step('Check and serve', `${DONE_POULTRY} Add water if you want more gravy.`)
  ],
  words: ['TURMERIC', 'CHILLI', 'ONION', 'CORIANDER', 'GARAM MASALA']
};

const chickenCurryLarge: CookTemplate = {
  ...chickenCurrySmall,
  steps: [
    step('Get ready', `Rinse lightly and pat dry. ${WASH}`),
    step('Marinate', 'Coat with curd, turmeric, chilli and salt. Rest in the fridge.', 1200),
    step('Start the base', 'Cook onion and tomato in oil until soft, then add the chicken.', 420),
    step('Cook covered', 'Cover and cook on low. Larger pieces need a little longer.', 1500),
    step('Check and serve', `${DONE_POULTRY} Add water if you want more gravy.`)
  ]
};

const chickenThigh: CookTemplate = {
  guide: {
    methods: [
      { name: 'Tikka', how: 'Marinate in curd and spices, then pan sear, grill or bake until cooked through.' },
      { name: 'Stir fry', how: 'Cut into pieces and cook quickly on high heat with vegetables.' }
    ],
    tips: ['Thigh stays tender, so it forgives a little extra cooking.', 'Marinate for at least 30 minutes.'],
    doneCheck: DONE_POULTRY
  },
  steps: [
    step('Get ready', `Pat dry and trim any extra fat. ${WASH}`),
    step('Marinate', 'Coat with curd, ginger-garlic paste, chilli and salt. Rest in the fridge.', 1800),
    step('Heat the pan', 'Heat a pan on medium with a little oil, or heat your grill.'),
    step('Cook the first side', 'Lay the pieces in without crowding.', 240),
    step('Turn and finish', 'Turn once and cook until no pink remains.', 240),
    step('Rest and serve', 'Cut the thickest piece open to check. Rest before serving.', 180)
  ],
  words: ['CURD', 'GINGER', 'GARLIC', 'CHILLI', 'LEMON']
};

const drumsticks: CookTemplate = {
  guide: {
    methods: [
      { name: 'Tandoori or ghee roast', how: 'Score, marinate well, then cook covered and finish in a hot pan or oven.' },
      { name: 'Fry', how: 'Marinate, then fry on medium heat, turning, until cooked through.' }
    ],
    tips: ['Score the drumsticks so the marinade goes in.', 'Cook on medium heat so the outside does not burn before the inside is done.'],
    doneCheck: DONE_POULTRY
  },
  steps: [
    step('Get ready', `Pat dry and make two or three cuts in each drumstick. ${WASH}`),
    step('Marinate', 'Coat with curd, chilli, ginger-garlic and salt. Rest in the fridge.', 1800),
    step('Cook covered', 'Cook on medium-low in a covered pan, turning now and then.', 900),
    step('Crisp the outside', 'Uncover and cook on medium-high, turning until browned.', 300),
    step('Check and serve', `${DONE_POULTRY} Rest before serving.`)
  ],
  words: ['CURD', 'CHILLI', 'GINGER', 'GARLIC', 'GHEE']
};

const wings: CookTemplate = {
  guide: {
    methods: [
      { name: 'Fry or air fry', how: 'Marinate, then fry or air fry, turning once, until crisp and cooked through.' },
      { name: 'Chilli chicken', how: 'Fry the wings, then toss in a hot sauce with onion and capsicum.' }
    ],
    tips: ['Pat dry well so the skin crisps.', 'Do not crowd the pan or the air fryer.'],
    doneCheck: DONE_POULTRY
  },
  steps: [
    step('Get ready', `Pat the wings very dry. ${WASH}`),
    step('Marinate', 'Coat with salt, pepper, chilli and a little cornflour. Rest in the fridge.', 900),
    step('Heat up', 'Heat the oil on medium, or set the air fryer.'),
    step('Cook the first side', 'Lay the wings in a single layer on medium heat so they cook through before they darken.', 420),
    step('Turn and finish', 'Turn and cook until deep golden and crisp.', 420),
    step('Check and serve', `${DONE_POULTRY} Toss in sauce if you like.`)
  ],
  words: ['CHILLI', 'GARLIC', 'PEPPER', 'SOY', 'LEMON']
};

const lollipop: CookTemplate = {
  guide: {
    methods: [
      { name: 'Fried lollipop', how: 'Marinate, coat in a light batter and fry on medium heat until crisp and cooked through.' }
    ],
    tips: ['Fry on medium heat so the inside cooks before the outside darkens.', 'Drain on paper before serving.'],
    doneCheck: DONE_POULTRY
  },
  steps: [
    step('Get ready', `Pat the pieces dry. ${WASH}`),
    step('Marinate', 'Coat with ginger-garlic, chilli, soy and salt. Rest in the fridge.', 1800),
    step('Add the coating', 'Dip in a light batter of flour and cornflour.'),
    step('Fry', 'Fry on medium heat, turning now and then, until deep golden.', 480),
    step('Check and serve', `${DONE_POULTRY} Drain and serve hot.`)
  ],
  words: ['GINGER', 'GARLIC', 'CHILLI', 'SOY', 'CORNFLOUR']
};

const chickenKeema: CookTemplate = {
  ...keema,
  guide: {
    ...keema.guide,
    doneCheck: DONE_POULTRY
  },
  steps: [
    step('Get ready', `Keep the mince chilled until you cook. ${WASH}`),
    step('Brown the onion', 'Brown chopped onion with ginger-garlic in oil.', 360),
    step('Add the mince', 'Add the mince and break it up as it cooks. Stir often.', 420),
    step('Spice and cover', 'Add masala and a splash of water. Cover and cook on low.', 600),
    step('Check and serve', 'No pink should remain anywhere. Finish with coriander and serve hot.')
  ]
};

const chickenLiver: CookTemplate = {
  ...offalLiver,
  guide: {
    ...offalLiver.guide,
    tips: ['Chicken liver cooks fast and turns hard if overcooked, but it must be cooked all the way through.', 'Rinse well and trim away any green or bitter bits.']
  },
  steps: [
    step('Get ready', `Rinse well and trim. ${WASH}`),
    step('Marinate', 'Coat with turmeric, chilli, pepper and salt.', 300),
    step('Start the onions', 'Cook sliced onion in oil until golden.', 300),
    step('Add the liver', 'Add and cook on medium heat, stirring.', 360),
    step('Check and serve', 'Cut a piece open. No pink or red should remain inside.')
  ]
};

const eggs: CookTemplate = {
  guide: {
    methods: [
      { name: 'Boil', how: 'Lower into boiling water, cook, then cool in cold water before peeling.' },
      { name: 'Fry or scramble', how: 'Cook on medium heat until the whites are fully set.' }
    ],
    tips: ['Check for cracks before cooking and discard cracked eggs.', 'Keep refrigerated until you cook them.'],
    doneCheck: 'Cook until the white is firm and the yolk is no longer runny.'
  },
  steps: [
    step('Get ready', 'Check each egg for cracks. Wash your hands after touching raw eggs.'),
    step('Boil', 'Lower the eggs gently into boiling water. This time gives firm, fully set yolks.', 600),
    step('Cool', 'Move to cold water so they stop cooking and peel easily.', 180),
    step('Peel and serve', 'Tap gently, peel under water, and serve with salt and pepper.')
  ],
  words: ['PEPPER', 'SALT', 'CHILLI', 'ONION']
};

const duckEggs: CookTemplate = {
  ...eggs,
  guide: {
    ...eggs.guide,
    methods: [
      { name: 'Dim-er dalna', how: 'Boil, peel and fry lightly, then simmer in a spiced gravy.' },
      { name: 'Boil', how: 'Duck eggs are bigger, so cook them a little longer than hen eggs.' }
    ]
  },
  steps: [
    step('Get ready', 'Check each egg for cracks. Wash your hands after touching raw eggs.'),
    step('Boil', 'Lower the eggs gently into boiling water. Duck eggs are bigger and need longer.', 780),
    step('Cool', 'Move to cold water so they stop cooking and peel easily.', 180),
    step('Peel and fry', 'Peel, then fry lightly in oil with turmeric until golden.', 180),
    step('Simmer and serve', 'Add to your gravy and simmer briefly. Serve with rice.', 300)
  ],
  words: ['TURMERIC', 'ONION', 'GINGER', 'CUMIN']
};

/** Which template each catalog product uses. Products with a hand-written guide are not listed. */
const BY_ID: Record<string, CookTemplate> = {
  sc_fish_rohu: fishPieces,
  sc_fish_katla: fishPieces,
  sc_fish_bhetki: fishPieces,
  sc_fish_hilsa: hilsa,
  sc_fish_pabda: smallWholeFish,
  sc_fish_bombil: smallWholeFish,
  sc_fish_bangda: bangda,
  sc_fish_rawas: fishSteaksTawa,
  sc_fish_basa: fishFillet,
  sc_fish_small_prawns: prawns,
  sc_fish_crab: crab,
  sc_fish_squid_rings: squid,
  sc_mutton_boneless: muttonBoneless,
  sc_mutton_shoulder_curry: muttonCurryCut,
  sc_mutton_mince: keema,
  sc_mutton_chops: muttonChops,
  sc_mutton_paya: paya,
  sc_mutton_liver: offalLiver,
  sc_mutton_brain: brain,
  sc_chicken_curry_small: chickenCurrySmall,
  sc_chicken_curry_family: chickenCurrySmall,
  sc_chicken_curry_skin: chickenCurrySmall,
  sc_chicken_curry_large: chickenCurryLarge,
  sc_chicken_thigh_boneless: chickenThigh,
  sc_chicken_drumsticks: drumsticks,
  sc_chicken_wings: wings,
  sc_chicken_lollipop: lollipop,
  sc_chicken_mince: chickenKeema,
  sc_chicken_liver: chickenLiver,
  sc_eggs_classic_6: eggs,
  sc_eggs_classic_12: eggs,
  sc_eggs_classic_30: eggs,
  sc_eggs_brown_6: eggs,
  sc_eggs_country_6: eggs,
  sc_eggs_duck_6: duckEggs
};

export function getCookTemplate(productId: string): CookTemplate | undefined {
  return BY_ID[productId];
}
