import React from 'react';
import { LegalBody, SECTIONS } from '../components/LegalModals';
import { POLICY_PATHS, POLICY_TITLES, type PolicyKind } from '../config/policyPages';
import { BUSINESS_DETAILS, SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_DISPLAY } from '../config/support';
import { SERVICE_CITY_LIST } from '../utils/serviceArea';
import { AboutContent, ContactDetails, ExtraFaq, Paragraphs, useSiteContent } from '../components/SiteBlocks';

// Every answer repeats the published policy text (LegalModals.tsx). Nothing new is promised here.
const refund = Object.fromEntries(SECTIONS.refund);
const delivery = Object.fromEntries(SECTIONS.delivery);
const FAQ: Array<[string, string]> = [
  ['Where do you deliver?', `${SERVICE_CITY_LIST}.`],
  ['How much is delivery?', delivery['Fees']],
  ['Can I cancel or change my order?', `${refund['Scheduled orders']} ${refund['Just placed']}`],
  ['How do refunds work?', refund['Refunds']],
  ['What if my pack is light or something is wrong?', refund['Weight and quality']],
  ['How can I pay?', 'Pay online, or pay cash on delivery.'],
  ['How do I cook what I ordered?', 'Open any product page. Most have a "How to cook it" card and a "Start cooking, step by step" button with timers.'],
  ['How do I delete my data?', 'Contact support and ask for your profile and address history to be erased.']
];

interface PolicyPageProps {
  kind: PolicyKind;
  onOpenContactForm: () => void;
  onNavigate: (path: string) => void;
}

export const PolicyPage: React.FC<PolicyPageProps> = ({ kind, onOpenContactForm, onNavigate }) => {
  const showBusiness = kind === 'about' || kind === 'contact';
  const hasDirectContact = Boolean(SUPPORT_EMAIL || SUPPORT_PHONE);
  // a policy the admin published replaces the built-in wording
  const { items } = useSiteContent('section');
  const override = kind === 'privacy' || kind === 'tos' ? items?.find(i => i.key === kind && i.body) : undefined;

  return (
    <article className="max-w-2xl mx-auto py-4 sm:py-8 space-y-4" data-testid={`policy-page-${kind}`}>
      <h1 className="text-2xl font-black tracking-tight text-neutral-900 dark:text-white">{POLICY_TITLES[kind]}</h1>

      {kind === 'faq' ? (
        <dl className="space-y-4">
          {FAQ.map(([q, a]) => (
            <div key={q}>
              <dt className="text-sm font-bold text-neutral-900 dark:text-white">{q}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">{a}</dd>
            </div>
          ))}
        </dl>
      ) : override ? (
        <div className="space-y-3"><Paragraphs text={override.body} /></div>
      ) : kind === 'contact' ? (
        <div className="space-y-3 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
          <p>Questions about an order, a refund or your data? Send us a message and we will reply.</p>
          <ContactDetails />
          {hasDirectContact && (
            <ul className="space-y-1">
              {SUPPORT_EMAIL && <li>Email: <a className="font-semibold underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></li>}
              {SUPPORT_PHONE && <li>Phone: <a className="font-semibold underline" href={`tel:${SUPPORT_PHONE}`}>{SUPPORT_PHONE_DISPLAY}</a></li>}
            </ul>
          )}
          <button
            type="button"
            onClick={onOpenContactForm}
            className="btn-buy-primary min-h-[48px] px-6 rounded-xl text-sm font-bold cursor-pointer"
          >
            Send us a message
          </button>
        </div>
      ) : (
        <LegalBody type={kind} className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-300" />
      )}

      {kind === 'faq' && <ExtraFaq />}
      {kind === 'about' && <AboutContent />}

      {showBusiness && BUSINESS_DETAILS.length > 0 && (
        <dl className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-1 text-sm text-neutral-700 dark:text-neutral-300" data-testid="business-details">
          {BUSINESS_DETAILS.map(([label, value]) => (
            <div key={label}><dt className="inline font-semibold">{label}: </dt><dd className="inline">{value}</dd></div>
          ))}
        </dl>
      )}

      <div className="pt-3 flex flex-wrap gap-3 text-sm">
        <button type="button" onClick={() => onNavigate('/')} className="min-h-[44px] underline font-semibold cursor-pointer">Back to shop</button>
        {kind !== 'faq' && <button type="button" onClick={() => onNavigate(POLICY_PATHS.faq)} className="min-h-[44px] underline font-semibold cursor-pointer">Questions and answers</button>}
      </div>
    </article>
  );
};

export default PolicyPage;
