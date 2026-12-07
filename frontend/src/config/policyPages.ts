/** Address, title and description of each policy page. Kept free of components so the router can import it cheaply. */
export type PolicyKind = 'tos' | 'privacy' | 'refund' | 'delivery' | 'about' | 'contact' | 'faq';

export const POLICY_PATHS: Record<PolicyKind, string> = {
  tos: '/terms',
  privacy: '/privacy',
  refund: '/refund-policy',
  delivery: '/delivery',
  about: '/about',
  contact: '/contact',
  faq: '/faq'
};

export const POLICY_TITLES: Record<PolicyKind, string> = {
  tos: 'Terms and Conditions',
  privacy: 'Privacy Policy',
  refund: 'Refunds and Cancellation',
  delivery: 'Delivery Information',
  about: 'About BrisketBox',
  contact: 'Contact us',
  faq: 'Frequently asked questions'
};

export const POLICY_DESCRIPTIONS: Record<PolicyKind, string> = {
  tos: 'The terms for ordering meat, seafood and eggs from BrisketBox.',
  privacy: 'What BrisketBox collects, why, and how you can have it deleted.',
  refund: 'When you can cancel an order, how refunds work, and what we do about weight or quality problems.',
  delivery: 'Where BrisketBox delivers, delivery fees, and how your order arrives.',
  about: 'What BrisketBox does and who is behind it.',
  contact: 'How to reach BrisketBox support.',
  faq: 'Answers about delivery, cancellations, refunds, payment and cooking.'
};
