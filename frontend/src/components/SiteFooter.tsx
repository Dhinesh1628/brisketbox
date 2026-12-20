import React, { useState } from 'react';
import { FeedbackDialog } from './FeedbackDialog';
import { PRIVACY_CHOICES_EVENT } from './ConsentBanner';
import type { LegalType } from './LegalModals';
import { BUSINESS_DETAILS, LEGAL_NAME } from '../config/support';

interface SiteFooterProps {
  onOpenLegal: (type: LegalType) => void;
  onOpenContact: () => void;
  onGroupOrder: () => void;
  onRider: () => void;
  onPartner: () => void;
  onOpenPage: (path: string) => void;
}

const linkClass = 'min-h-[44px] min-w-[44px] sm:min-h-[32px] flex items-center text-left text-xs text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white hover:underline underline-offset-4 cursor-pointer';

export const SiteFooter: React.FC<SiteFooterProps> = ({ onOpenLegal, onOpenContact, onGroupOrder, onRider, onPartner, onOpenPage }) => {
  const [feedback, setFeedback] = useState(false);
  const columns: Array<{ title: string; links: Array<[string, () => void]> }> = [
    {
      title: 'BrisketBox',
      links: [['About us', () => onOpenLegal('about')], ['Contact', onOpenContact], ['Help and support', onOpenContact], ['Order with your building', onGroupOrder], ['Give feedback', () => setFeedback(true)]]
    },
    {
      title: 'Explore',
      links: [['Membership', () => onOpenPage('/membership')], ['Blog and insights', () => onOpenPage('/blog')], ['Careers', () => onOpenPage('/careers')], ['Clients and partners', () => onOpenPage('/partners')], ['Customer reviews', () => onOpenPage('/testimonials')], ['FAQs', () => onOpenPage('/faq')]]
    },
    {
      title: 'Policies',
      links: [['Delivery information', () => onOpenLegal('delivery')], ['Refunds and cancellation', () => onOpenLegal('refund')], ['Terms and conditions', () => onOpenLegal('tos')], ['Privacy policy', () => onOpenLegal('privacy')], ['Cookie choices', () => window.dispatchEvent(new Event(PRIVACY_CHOICES_EVENT))]]
    }
  ];

  return (
    <footer className="border-t border-neutral-200 dark:border-slate-800 bg-white dark:bg-slate-950 mt-8 sm:mt-16 pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-6">
          <div className="col-span-2 md:col-span-1 space-y-2">
            <img src="/images/logo.webp" alt="BrisketBox - Freshness Sealed with Flavour." className="h-10 w-auto max-w-[190px] object-contain dark:hidden" />
            <img src="/images/logo-dark.webp" alt="BrisketBox - Freshness Sealed with Flavour." className="h-10 w-auto max-w-[190px] object-contain hidden dark:block" />
            <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400 max-w-sm">Meat, seafood and eggs, delivered to your door in a cold box.</p>
          </div>
          {columns.map(col => (
            <div key={col.title}>
              <p className="text-sm font-bold text-neutral-900 dark:text-white mb-1">{col.title}</p>
              <ul>
                {col.links.map(([label, go]) => (
                  <li key={label}><button type="button" onClick={go} className={linkClass}>{label}</button></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-neutral-200 dark:border-slate-800 pt-3 flex flex-wrap items-center justify-between gap-x-4">
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            © 2026 BrisketBox.{LEGAL_NAME ? ` Operated by ${LEGAL_NAME}.` : ''}
            {BUSINESS_DETAILS.filter(([label]) => label === 'FSSAI licence number' || label === 'GSTIN').map(([label, value]) => ' · ' + label + ': ' + value)}
          </p>
          <div className="flex flex-wrap gap-x-4">
            <button type="button" onClick={onRider} className={linkClass}>Ride with us</button>
            <button type="button" onClick={onPartner} className={linkClass}>Butcher partners</button>
          </div>
        </div>
      </div>
      {feedback && <FeedbackDialog onClose={() => setFeedback(false)} />}
    </footer>
  );
};
