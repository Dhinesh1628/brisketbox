import { CreditCard, RotateCcw, ShieldCheck, Truck } from 'lucide-react-native';
import { SERVICE_CITIES } from './support';

/** Support questions. Every answer describes what the app, server or business actually does. */
export const FAQ_CATEGORIES = [
  {
    title: 'Orders & Delivery',
    icon: Truck,
    items: [
      { q: 'How do I track my order?', a: 'Open the Orders tab and tap "Track order" on the order.' },
      { q: 'What are delivery hours?', a: `You pick a 2-hour delivery slot at checkout, between 6 AM and 10 PM, in ${SERVICE_CITIES}.` },
      { q: 'Can I change my delivery address after ordering?', a: "Yes, if the order hasn't been dispatched. Contact support immediately." },
      { q: "What if I'm not home during delivery?", a: 'The rider will call you. Delivery is confirmed with your own PIN, and you can choose a delivery instruction at checkout.' },
    ],
  },
  {
    title: 'Products & Quality',
    icon: ShieldCheck,
    items: [
      { q: 'How fresh are the products?', a: 'Orders are cut and packed for your delivery window, in a cold box. Keep meat and fish refrigerated and cook within 2 days.' },
      { q: 'What if I receive a wrong item?', a: "Contact us within 2 hours with a photo. We'll replace or refund immediately." },
      { q: 'Are products halal?', a: 'Yes, all our chicken and mutton are sourced from halal-certified partners.' },
    ],
  },
  {
    title: 'Payments & Wallet',
    icon: CreditCard,
    items: [
      { q: 'What payment methods are accepted?', a: 'UPI, cards, net banking, cash on delivery, and your BrisketBox Wallet balance.' },
      { q: 'How does the wallet work?', a: 'Refunds and weight adjustments are credited to your BrisketBox Wallet, and you can use the balance at checkout.' },
      { q: 'Is there a minimum order?', a: 'No minimum. Delivery is free on orders of ₹499 or more, and ₹40 below that.' },
    ],
  },
  {
    title: 'Cooler Returns',
    icon: RotateCcw,
    items: [
      { q: 'How do I return the cold box?', a: 'Open Account → Pickup, choose a time and send the request to our support team. They will confirm the pickup and your ₹250 deposit refund.' },
      { q: 'What if the box is damaged?', a: "Normal wear is fine. Significant damage may incur a fee (we'll confirm before charging)." },
    ],
  },
];

export const TICKET_STATUS: Record<string, { label: string; bg: string; fg: string }> = {
  OPEN: { label: 'Open', bg: '#FFF7E6', fg: '#92400E' },
  IN_PROGRESS: { label: 'In progress', bg: '#EFF6FF', fg: '#1D4ED8' },
  RESOLVED: { label: 'Resolved', bg: '#ECFDF5', fg: '#168653' },
};
