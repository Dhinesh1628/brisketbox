import React from 'react';
import { Scissors, PackageCheck, CalendarClock, KeyRound, ChevronDown } from 'lucide-react';
import { SERVICE_CITY_LIST } from '../utils/serviceArea';

// Every statement here must describe something the business or the server actually does.
const REASONS = [
  { icon: Scissors, title: 'Cut for your order', text: 'Prepared for the delivery window you pick.' },
  { icon: PackageCheck, title: 'Packed cold', text: 'Insulated packaging with gel ice packs.' },
  { icon: CalendarClock, title: 'You pick the time', text: 'Choose a delivery slot at checkout.' },
  { icon: KeyRound, title: 'Handed to you', text: 'You confirm delivery with your own PIN.' }
];

const QUESTIONS = [
  {
    q: 'How fresh is it, and do I get the full weight?',
    a: 'Orders are cut and packed for your delivery window. Keep meat and fish refrigerated and cook within 2 days. The shop weighs packs: if one is more than 2% under weight, the difference goes back to your wallet or comes off your cash amount. You are never charged extra for a heavier pack.'
  },
  {
    q: 'How is it packaged?',
    a: 'In insulated packaging with food-grade gel ice packs, to keep it chilled during local delivery.'
  },
  {
    q: 'How is it delivered?',
    a: `We deliver in ${SERVICE_CITY_LIST}. Follow your order on the tracking page and give the rider your delivery PIN at the door. Delivery is free on orders of ₹499 or more, and ₹40 below that. Pay online or in cash on delivery.`
  },
  {
    q: 'Can I schedule, change or cancel a delivery?',
    a: 'Yes. Pick a slot at checkout. Scheduled orders can be cancelled or rescheduled (up to twice) until 2 hours before the slot, as long as they are not packed yet. Express delivery is offered only when a shop and rider are free; express orders can be cancelled within 5 minutes.'
  },
  {
    q: 'What if something is wrong with my order?',
    a: 'Contact support as soon as it arrives, with your order number. If you cancel a prepaid order in time, a refund is started.'
  }
];

export const TrustSection: React.FC<{ onContact?: () => void }> = ({ onContact }) => (
  <div className="space-y-6 sm:space-y-12">
    <section aria-labelledby="why-brisketbox" className="space-y-3">
      <h2 id="why-brisketbox" className="text-lg sm:text-2xl font-black tracking-tight text-neutral-900 dark:text-white">Why BrisketBox</h2>
      <ul className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-y border-neutral-200 dark:border-neutral-800 py-4 sm:py-6">
        {REASONS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="space-y-1">
            <Icon className="w-5 h-5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <h3 className="text-sm font-bold text-neutral-900 dark:text-white">{title}</h3>
            <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400">{text}</p>
          </li>
        ))}
      </ul>
    </section>

    <section aria-labelledby="your-questions" className="grid gap-3 lg:grid-cols-[1fr_2fr] lg:gap-8">
      <div className="space-y-1">
        <h2 id="your-questions" className="text-lg sm:text-2xl font-black tracking-tight text-neutral-900 dark:text-white">Before you order</h2>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">Straight answers about your food and your delivery.</p>
        {onContact && (
          <button type="button" onClick={onContact} className="min-h-[44px] text-sm font-bold text-emerald-700 dark:text-emerald-400 underline underline-offset-4 cursor-pointer">
            Ask us something else
          </button>
        )}
      </div>
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 divide-y divide-neutral-200 dark:divide-neutral-800">
        {QUESTIONS.map(({ q, a }) => (
          <details key={q} className="group px-4">
            <summary className="flex items-center justify-between gap-3 min-h-[52px] py-2 text-sm font-bold text-neutral-900 dark:text-white cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              {q}
              <ChevronDown className="w-4 h-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <p className="pb-4 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">{a}</p>
          </details>
        ))}
      </div>
    </section>
  </div>
);
