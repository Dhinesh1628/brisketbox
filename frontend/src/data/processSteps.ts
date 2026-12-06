export interface ProcessStep {
  title: string;
  text: string;
}

/**
 * "From cut to plate" steps, written for each product's own process.
 * The last step is the finished dish; its name comes from productVisuals.
 * Products without an entry show no step list.
 */
export const PROCESS_STEPS: Record<string, ProcessStep[]> = {
  prod_1: [
    { title: 'Cleaned and cut', text: 'Fresh surmai cut into neat steaks, cleaned and chilled.' },
    { title: 'Marinate', text: 'Rub with turmeric, chilli, salt and a little lemon.' },
    { title: 'Pan fry', text: 'Coat in rava and shallow fry, turning once.' },
    { title: 'Serve', text: 'Crisp outside, flaky inside, with lemon.' }
  ],
  prod_2: [
    { title: 'Cleaned whole', text: 'Degilled and gutted, ready to cook.' },
    { title: 'Score and stuff', text: 'Make shallow cuts and fill with red rechado masala.' },
    { title: 'Shallow fry', text: 'Fry on medium heat, turning once.' },
    { title: 'Serve', text: 'Flaky white flesh with a tangy red crust.' }
  ],
  prod_3: [
    { title: 'Peeled and deveined', text: 'Tail-on and completely deveined, chilled for delivery.' },
    { title: 'Pat dry', text: 'Dry well so they sear instead of steam.' },
    { title: 'Quick toss', text: 'Toss in hot butter and garlic until they turn pink.' },
    { title: 'Serve', text: 'Juicy prawns with fresh herbs.' }
  ],
  prod_4: [
    { title: 'Curry cut', text: 'Cut into curry-size pieces.' },
    { title: 'Brown', text: 'Sear with onion and whole spices for a deep base.' },
    { title: 'Slow simmer', text: 'Simmer covered, or pressure cook, until tender.' },
    { title: 'Serve', text: 'Soft meat in a rich, aromatic gravy.' }
  ],
  prod_5: [
    { title: 'Trimmed fillets', text: 'Boneless breast, trimmed of excess fat.' },
    { title: 'Flatten and season', text: 'Flatten thick parts so it cooks evenly, then season.' },
    { title: 'Skillet sear', text: 'Sear on medium heat until golden on both sides.' },
    { title: 'Serve', text: 'Rest before slicing to keep it juicy.' }
  ],
  prod_6: [
    { title: 'Bone-in curry cut', text: 'Cleaned country chicken, cut for curry.' },
    { title: 'Marinate', text: 'Pepper, turmeric and curry leaves. An hour or more if you can.' },
    { title: 'Rustic simmer', text: 'Cook covered on low heat. It is firmer than farm chicken.' },
    { title: 'Serve', text: 'Peppery, robust and village-style.' }
  ],
  prod_7: [
    { title: 'Marinated cubes', text: 'Boneless fish cubes in a spiced marinade, ready to cook.' },
    { title: 'Add the crunch', text: 'Coat in gram flour and ajwain for the crust.' },
    { title: 'Crisp fry', text: 'Fry or air fry without crowding the pan.' },
    { title: 'Serve', text: 'Street-style, with mint chutney.' }
  ],
  prod_8: [
    { title: 'Three packs', text: 'Surmai steaks, sea prawns and mutton biryani cut.' },
    { title: 'Cook each its own way', text: 'Tawa fry the steaks, toss the prawns, simmer the mutton.' },
    { title: 'Serve together', text: 'One table, three dishes.' }
  ]
};
