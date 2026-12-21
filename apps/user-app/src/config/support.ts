// Business details the website shows in its footer and support pages (confirmed by the business).
export const SITE_URL = 'https://brisketbox.vercel.app';
export const SUPPORT_PHONE = '+917011112666';
export const SUPPORT_PHONE_DISPLAY = '+91 70111 12666';
export const LEGAL_NAME = 'NEWEDGE STORE PRIVATE LIMITED';
export const GSTIN = '19AAJCN0973B1ZH';
export const SERVICE_CITIES = 'Bengaluru, Kolkata and Mumbai';

// Policy and info pages live on the website
export const PAGES = {
  about: '/about',
  contact: '/contact',
  delivery: '/delivery',
  refund: '/refund-policy',
  terms: '/terms',
  privacy: '/privacy',
  rider: '/rider',
  partner: '/partner',
};

// Same wording as the website's "Before you order" section
export const WHY = [
  { icon: 'cut', title: 'Cut for your order', text: 'Prepared for the delivery window you pick.' },
  { icon: 'box', title: 'Cold box', text: 'Your order is packed in a cold box.' },
  { icon: 'time', title: 'You pick the time', text: 'Choose a delivery slot at checkout.' },
  { icon: 'pin', title: 'Handed to you', text: 'You confirm delivery with your own PIN.' },
];

export const FAQ = [
  {
    q: 'How fresh is it, and do I get the full weight?',
    a: 'Orders are cut and packed for your delivery window. Keep meat and fish refrigerated and cook within 2 days. The shop weighs packs: if one is more than 2% under weight, the difference goes back to your wallet or comes off your cash amount. You are never charged extra for a heavier pack.',
  },
  { q: 'How is it packaged?', a: 'In a cold box, to keep it chilled during local delivery.' },
  {
    q: 'How is it delivered?',
    a: `We deliver in ${SERVICE_CITIES}. Follow your order on the tracking page and give the rider your delivery PIN at the door. Delivery is free on orders of ₹499 or more, and ₹40 below that. Pay online or in cash on delivery.`,
  },
  {
    q: 'Can I schedule, change or cancel a delivery?',
    a: 'Yes. Pick a slot at checkout. Scheduled orders can be cancelled or rescheduled (up to twice) until 2 hours before the slot, as long as they are not packed yet. Express delivery is offered only when a shop and rider are free; express orders can be cancelled within 5 minutes.',
  },
  {
    q: 'What if something is wrong with my order?',
    a: 'Contact support as soon as it arrives, with your order number. If you cancel a prepaid order in time, a refund is started.',
  },
];
export const BUSINESS_ADDRESS = 'Ground Floor, 172/7, Picnic Garden Road, Kolkata, West Bengal 700039';
