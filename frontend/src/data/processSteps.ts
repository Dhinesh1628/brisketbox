/** What the step looks like on screen: a light sweep, plain drift, warm glow and steam, or a finished-dish sweep. */
export type StepKind = 'cut' | 'season' | 'cook' | 'serve';

/**
 * Camera framing for a step, like a shot list. fx / fy is where the camera looks (0 to 100,
 * % across and down the photo). zoom is how close it starts. A wide shot is zoom 1; macro
 * close-ups are about 1.5 to 1.8 (higher looks soft on a phone).
 * photo says which picture: the raw cut, the finished dish, or a specific image.
 */
export interface Shot {
  photo?: 'raw' | 'cooked' | string;
  fx: number;
  fy: number;
  zoom: number;
}

export interface ProcessStep {
  title: string;
  text: string;
  kind: StepKind;
  shot: Shot;
}

const wide = (photo?: Shot['photo']): Shot => ({ photo, fx: 50, fy: 50, zoom: 1 });
const hero = (): Shot => ({ photo: 'cooked', fx: 50, fy: 55, zoom: 1 });
const at = (fx: number, fy: number, zoom = 1.7, photo?: Shot['photo']): Shot => ({ photo, fx, fy, zoom });

/**
 * "From cut to plate" steps, written for each product's own process.
 * Every step is a different shot of the real product photos: wide, then close-ups on
 * different parts, then the finished dish. The last 'Serve' step shows the dish name.
 * Products without an entry show no story.
 */
export const PROCESS_STEPS: Record<string, ProcessStep[]> = {
  prod_1: [
    { title: 'Cleaned and cut', text: 'Fresh surmai cut into neat steaks, cleaned and chilled.', kind: 'cut', shot: wide() },
    { title: 'Marinate', text: 'Rub with turmeric, chilli, salt and a little lemon.', kind: 'season', shot: at(30, 32) },
    { title: 'Pan fry', text: 'Coat in rava and shallow fry, turning once.', kind: 'cook', shot: at(68, 62) },
    { title: 'Serve', text: 'Crisp outside, flaky inside, with lemon.', kind: 'serve', shot: hero() }
  ],
  prod_2: [
    { title: 'Cleaned whole', text: 'Degilled and gutted, ready to cook.', kind: 'cut', shot: wide() },
    { title: 'Score and stuff', text: 'Make shallow cuts and fill with red rechado masala.', kind: 'season', shot: at(82, 82) },
    { title: 'Shallow fry', text: 'Fry on medium heat, turning once.', kind: 'cook', shot: at(24, 20, 1.6) },
    { title: 'Serve', text: 'Flaky white flesh with a tangy red crust.', kind: 'serve', shot: hero() }
  ],
  prod_3: [
    { title: 'Peeled and deveined', text: 'Tail-on and completely deveined, chilled for delivery.', kind: 'cut', shot: wide() },
    { title: 'Pat dry', text: 'Dry well so they sear instead of steam.', kind: 'season', shot: at(38, 28) },
    { title: 'Quick toss', text: 'Toss in hot butter and garlic until they turn pink.', kind: 'cook', shot: at(76, 62) },
    { title: 'Serve', text: 'Juicy prawns with fresh herbs.', kind: 'serve', shot: hero() }
  ],
  prod_4: [
    { title: 'Curry cut', text: 'Cut into curry-size pieces.', kind: 'cut', shot: wide() },
    { title: 'Brown', text: 'Sear with onion and whole spices for a deep base.', kind: 'cook', shot: at(66, 34) },
    { title: 'Slow simmer', text: 'Simmer covered, or pressure cook, until tender.', kind: 'cook', shot: at(24, 48) },
    { title: 'Serve', text: 'Soft meat in a rich, aromatic gravy.', kind: 'serve', shot: hero() }
  ],
  prod_5: [
    { title: 'Trimmed fillets', text: 'Boneless breast, trimmed of excess fat.', kind: 'cut', shot: wide() },
    { title: 'Flatten and season', text: 'Flatten thick parts so it cooks evenly, then season.', kind: 'season', shot: at(42, 36) },
    { title: 'Skillet sear', text: 'Sear on medium heat until golden on both sides.', kind: 'cook', shot: at(34, 78) },
    { title: 'Serve', text: 'Rest before slicing to keep it juicy.', kind: 'serve', shot: hero() }
  ],
  prod_6: [
    { title: 'Bone-in curry cut', text: 'Cleaned country chicken, cut for curry.', kind: 'cut', shot: wide() },
    { title: 'Marinate', text: 'Pepper, turmeric and curry leaves. An hour or more if you can.', kind: 'season', shot: at(42, 36) },
    { title: 'Rustic simmer', text: 'Cook covered on low heat. It is firmer than farm chicken.', kind: 'cook', shot: at(80, 68) },
    { title: 'Serve', text: 'Peppery, robust and village-style.', kind: 'serve', shot: hero() }
  ],
  prod_7: [
    { title: 'Marinated cubes', text: 'Boneless fish cubes in a spiced marinade, ready to cook.', kind: 'cut', shot: wide('raw') },
    { title: 'Add the crunch', text: 'Coat in gram flour and ajwain for the crust.', kind: 'season', shot: at(56, 34, 1.6, 'raw') },
    { title: 'Crisp fry', text: 'Fry or air fry without crowding the pan.', kind: 'cook', shot: at(30, 55, 1.6, 'raw') },
    { title: 'Serve', text: 'Street-style, with mint chutney.', kind: 'serve', shot: hero() }
  ],
  // The Feast Box has three real finished-dish photos, so each cooking step shows its own dish.
  prod_8: [
    { title: 'Three packs', text: 'Surmai steaks, sea prawns and mutton biryani cut.', kind: 'cut', shot: wide('raw') },
    { title: 'Tawa fry the steaks', text: 'Surmai steaks on a hot tawa, turned once.', kind: 'cook', shot: wide('/images/products/cooked_surmai_tawa_fry.webp') },
    { title: 'Toss the prawns', text: 'A quick toss in butter and garlic.', kind: 'cook', shot: wide('/images/products/cooked_tiger_prawns.webp') },
    { title: 'Simmer the mutton', text: 'Slow simmered until the meat is soft. Then bring it all to one table.', kind: 'serve', shot: wide('/images/products/cooked_mutton_rogan_josh.webp') }
  ]
};
