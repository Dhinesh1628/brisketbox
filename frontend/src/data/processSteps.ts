/** What the step looks like on screen: a knife slash, falling spices, sizzle and steam, or a sparkling finish. */
export type StepKind = 'cut' | 'season' | 'cook' | 'serve';

export interface ProcessStep {
  title: string;
  text: string;
  kind: StepKind;
}

/**
 * "From cut to plate" steps, written for each product's own process.
 * The last step is the finished dish; its name comes from productVisuals.
 * Products without an entry show no step list.
 */
export const PROCESS_STEPS: Record<string, ProcessStep[]> = {
  prod_1: [
    { title: 'Cleaned and cut', text: 'Fresh surmai cut into neat steaks, cleaned and chilled.', kind: 'cut' },
    { title: 'Marinate', text: 'Rub with turmeric, chilli, salt and a little lemon.', kind: 'season' },
    { title: 'Pan fry', text: 'Coat in rava and shallow fry, turning once.', kind: 'cook' },
    { title: 'Serve', text: 'Crisp outside, flaky inside, with lemon.', kind: 'serve' }
  ],
  prod_2: [
    { title: 'Cleaned whole', text: 'Degilled and gutted, ready to cook.', kind: 'cut' },
    { title: 'Score and stuff', text: 'Make shallow cuts and fill with red rechado masala.', kind: 'season' },
    { title: 'Shallow fry', text: 'Fry on medium heat, turning once.', kind: 'cook' },
    { title: 'Serve', text: 'Flaky white flesh with a tangy red crust.', kind: 'serve' }
  ],
  prod_3: [
    { title: 'Peeled and deveined', text: 'Tail-on and completely deveined, chilled for delivery.', kind: 'cut' },
    { title: 'Pat dry', text: 'Dry well so they sear instead of steam.', kind: 'season' },
    { title: 'Quick toss', text: 'Toss in hot butter and garlic until they turn pink.', kind: 'cook' },
    { title: 'Serve', text: 'Juicy prawns with fresh herbs.', kind: 'serve' }
  ],
  prod_4: [
    { title: 'Curry cut', text: 'Cut into curry-size pieces.', kind: 'cut' },
    { title: 'Brown', text: 'Sear with onion and whole spices for a deep base.', kind: 'cook' },
    { title: 'Slow simmer', text: 'Simmer covered, or pressure cook, until tender.', kind: 'cook' },
    { title: 'Serve', text: 'Soft meat in a rich, aromatic gravy.', kind: 'serve' }
  ],
  prod_5: [
    { title: 'Trimmed fillets', text: 'Boneless breast, trimmed of excess fat.', kind: 'cut' },
    { title: 'Flatten and season', text: 'Flatten thick parts so it cooks evenly, then season.', kind: 'season' },
    { title: 'Skillet sear', text: 'Sear on medium heat until golden on both sides.', kind: 'cook' },
    { title: 'Serve', text: 'Rest before slicing to keep it juicy.', kind: 'serve' }
  ],
  prod_6: [
    { title: 'Bone-in curry cut', text: 'Cleaned country chicken, cut for curry.', kind: 'cut' },
    { title: 'Marinate', text: 'Pepper, turmeric and curry leaves. An hour or more if you can.', kind: 'season' },
    { title: 'Rustic simmer', text: 'Cook covered on low heat. It is firmer than farm chicken.', kind: 'cook' },
    { title: 'Serve', text: 'Peppery, robust and village-style.', kind: 'serve' }
  ],
  prod_7: [
    { title: 'Marinated cubes', text: 'Boneless fish cubes in a spiced marinade, ready to cook.', kind: 'cut' },
    { title: 'Add the crunch', text: 'Coat in gram flour and ajwain for the crust.', kind: 'season' },
    { title: 'Crisp fry', text: 'Fry or air fry without crowding the pan.', kind: 'cook' },
    { title: 'Serve', text: 'Street-style, with mint chutney.', kind: 'serve' }
  ],
  prod_8: [
    { title: 'Three packs', text: 'Surmai steaks, sea prawns and mutton biryani cut.', kind: 'cut' },
    { title: 'Cook each its own way', text: 'Tawa fry the steaks, toss the prawns, simmer the mutton.', kind: 'cook' },
    { title: 'Serve together', text: 'One table, three dishes.', kind: 'serve' }
  ]
};
