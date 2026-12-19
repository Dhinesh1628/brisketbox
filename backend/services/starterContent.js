// First draft of the website text, added from the admin panel. Only facts the shop already states,
// plus ordinary kitchen food-safety advice. No reviews, clients, people or job openings: those
// must be real and are added by the business.
const post = (key, title, summary, image, body) => ({ type: 'post', key, title, summary, image, body, tag: 'Kitchen notes' });
const section = (key, title, body, extra = {}) => ({ type: 'section', key, title, body, ...extra });
const faq = (order, title, body) => ({ type: 'faq', order, title, body });

export const STARTER_CONTENT = [
  section('home-banner', 'Delivery is free from ₹499', '', {
    summary: 'Below that it is ₹40. We deliver in Bengaluru, Kolkata and Mumbai.', link: '/delivery', image: ''
  }),
  section('home-intro', 'Meat, fish and eggs from a butcher shop near you',
    'You order online. A partner butcher shop prepares it, we pack it in a cold box, and a rider brings it to your door in the slot you picked.\n\nAt the door you give the rider your delivery PIN, so the box goes to the right person.'),
  section('about-story', 'How an order works',
    'BrisketBox does not run one big warehouse. We work with butcher shops, and the shop prepares your order.\n\nYou choose the cut, the pack size and a delivery slot. The shop gets it ready for that slot. A rider picks it up in a cold box and hands it over when you share your PIN.',
    { image: '/images/hero_banner_meat.webp' }),
  section('about-mission', 'What we are trying to do',
    'Make buying meat and fish at home as straightforward as buying it from a butcher you know: a clear price, the weight you paid for, and a time that suits you.'),
  section('about-vision', 'Where we want to get to',
    'Good local butchers reaching more homes in their own city, without having to build an app or a delivery team of their own.'),
  section('contact-details', 'Before you write',
    'If it is about an order, keep the order number handy. For a weight or quality problem, contact us as soon as the box arrives.'),

  post('storing-raw-meat', 'How long raw meat and fish keep in the fridge',
    'Short version: not long. Cook it soon or freeze it.', '/images/products/sc_mutton_boneless.webp',
    'Put the pack in the fridge as soon as it arrives. Keep it on the lowest shelf, on a plate, so nothing drips on other food. The fridge should be at 4°C or colder.\n\nRaw chicken, fish, prawns and mince are best cooked within a day or two. Whole cuts of mutton can wait three to five days.\n\nIf you will not get to it in time, freeze it on the first day. Split it into meal-sized portions first, press the air out and write the date on the bag.\n\nIf something smells sour or feels slimy, do not cook it.'),
  post('thawing-safely', 'Thawing without the risk',
    'The kitchen counter is the worst place to do it.', '/images/products/sc_chicken_curry_small.webp',
    'The easiest way is to move the pack from the freezer to the fridge the night before. Put it on a plate to catch the water.\n\nIn a hurry, keep it sealed in its bag and sit it in cold water, changing the water every half hour. Cook it straight after.\n\nA microwave defrost setting also works, as long as you cook immediately.\n\nDo not leave meat out on the counter to thaw. The outside warms up long before the middle does.'),
  post('choosing-and-cleaning-fish', 'Fresh fish: what to check when it arrives',
    'Smell, eyes and flesh tell you most of it.', '/images/products/sc_fish_rohu.webp',
    'Fresh fish smells clean, like water, and not sharply fishy.\n\nOn a whole fish, look for clear eyes that are not sunken, red or pink gills, and flesh that springs back when you press it.\n\nRinse gently if you need to, pat it dry, and rub in salt and turmeric just before cooking. Cook it the same day if you can.'),

  faq(1, 'How long can I keep raw meat in the fridge?', 'Chicken, fish, prawns and mince: a day or two. Mutton cuts: three to five days. Freeze it if you need longer.'),
  faq(2, 'Should I wash raw chicken?', 'No. Washing splashes bacteria around the sink and worktop. Cooking it through is what makes it safe.'),
  faq(3, 'How do I know chicken is cooked?', 'The juices run clear and there is no pink near the bone. With a thermometer, the thickest part should read 74°C.'),
  faq(4, 'I run a butcher shop. Can I sell through BrisketBox?', 'Yes, you can apply from the Butcher partners link at the bottom of the page.'),
  faq(5, 'Can I deliver for BrisketBox?', 'You can apply from the Ride with us link at the bottom of the page.')
];
