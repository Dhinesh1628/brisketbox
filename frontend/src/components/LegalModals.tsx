import React, { useRef } from 'react';
import { X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { SUPPORT_EMAIL, LEGAL_NAME } from '../config/support';
import { SERVICE_CITY_LIST } from '../utils/serviceArea';

export type LegalType = 'tos' | 'privacy' | 'refund' | 'delivery' | 'about';

export const LEGAL_TITLES: Record<LegalType, string> = {
  tos: 'Terms and Conditions',
  privacy: 'Privacy Policy',
  refund: 'Refunds and Cancellation',
  delivery: 'Delivery Information',
  about: 'About BrisketBox'
};

// The refund and delivery text mirrors services/orderPolicy.js, pricingService.js and orderService.js.
export const SECTIONS: Record<'refund' | 'delivery' | 'about', Array<[string, string]>> = {
  refund: [
    ['Scheduled orders', 'Cancel free, or reschedule up to twice, until 2 hours before your slot starts, as long as the order is not yet packed.'],
    ['Express orders', 'Cancel free within 5 minutes of ordering. Express orders cannot be rescheduled.'],
    ['Just placed', 'Any order can be cancelled free within 5 minutes of placing it, if it has not been packed.'],
    ['Refunds', 'When a prepaid order is cancelled, a refund is started to your original payment or your BrisketBox wallet. Cash on delivery orders have nothing to refund.'],
    ['Weight and quality', 'A pack more than 2% under weight is refunded for the difference. For any other problem, contact support as soon as the order arrives, with your order number.']
  ],
  delivery: [
    ['Where we deliver', `${SERVICE_CITY_LIST}.`],
    ['When', 'Choose a delivery slot at checkout. Express delivery is offered only when a shop and a rider are available near you.'],
    ['Fees', 'Delivery is free on orders of ₹499 or more, and ₹40 below that. Express delivery has an extra fee, shown at checkout.'],
    ['At the door', 'Give the rider your delivery PIN. For cash orders, pay the exact amount shown.'],
    ['Packaging', 'Orders are packed in a cold box.']
  ],
  about: [
    ['What we do', 'BrisketBox sells meat, seafood and eggs online. Orders are prepared by partner butcher shops and brought to you by delivery riders.'],
    ['Where', `We deliver in ${SERVICE_CITY_LIST}.`],
    ['Company', LEGAL_NAME ? `${LEGAL_NAME}, operating as BrisketBox.` : 'BrisketBox.']
  ]
};

/** The policy text, shared by the pop-up and the real pages (/privacy, /terms, ...). */
export const LegalBody: React.FC<{ type: LegalType; className?: string }> = ({ type, className = '' }) => (
  type === 'refund' || type === 'delivery' || type === 'about' ? (
          <div className={`space-y-4 ${className}`}>
            {SECTIONS[type].map(([heading, text]) => (
              <p key={heading}><strong>{heading}:</strong> {text}</p>
            ))}
          </div>
        ) : type === 'tos' ? (
          <div className={`space-y-4 ${className}`}>
            <p>
              <strong>1. Fresh Delivery & Quality:</strong> Every order is cut fresh and packed in a cold box. If your order arrives damaged, contact customer support promptly for resolution or replacement.
            </p>
            <p>
              <strong>2. Delivery Timing:</strong> Orders are prepared and scheduled for your selected delivery window. Times may vary based on route conditions and local weather.
            </p>
            <p>
              <strong>3. Product Quality Support:</strong> Orders are packed in a cold box to keep meat and fish chilled during local delivery. If you have any packaging concerns upon arrival, reach out to our support team.
            </p>
            <p>
              <strong>4. Order Cancellations & Delivery Slots:</strong> Scheduled orders can be cancelled or rescheduled (up to twice) until 2 hours before the slot, if not yet packed. Express orders can be cancelled within 5 minutes of ordering.
            </p>
            <p>
              <strong>5. Governing Law:</strong> These terms are governed by the laws of India, under the jurisdiction of courts in Bengaluru, Karnataka.
            </p>
          </div>
        ) : (
          <div className={`space-y-4 ${className}`}>
            <p>
              <strong>1. Information Collection:</strong> We collect your name, delivery address, and contact number solely for order fulfillment, delivery updates, and customer support.
            </p>
            <p>
              <strong>2. Data Usage:</strong> Your delivery coordinates are shared only with the assigned local delivery partner (in the city your order is delivered in) to complete your drop-off.
            </p>
            <p>
              <strong>3. Payment Security:</strong> We do not store debit/credit card numbers or UPI PINs. Transactions are processed through RBI-licensed payment gateways.
            </p>
            <p>
              <strong>4. Account Deletion & Rights:</strong> Under the Digital Personal Data Protection Act (DPDP), you can request complete erasure of your profile and address history by contacting {SUPPORT_EMAIL || 'BrisketBox support through the Contact form'}.
            </p>
            <p>
              <strong>5. Chat assistant:</strong> Questions you type into the chat assistant may be processed by a third-party AI service so it can write an answer. We send only the text of your question and our public product list, never your phone number, address, orders or cart. Please do not type personal details into the chat.
            </p>
            <p>
              <strong>6. Voice search:</strong> If you use voice search in the app, your short recording is sent to a third-party speech service to turn it into text. BrisketBox does not store the recording. You can type your search instead.
            </p>
            <p>
              <strong>7. Job applications:</strong> If you apply for a role, we keep your name, email, phone number, message and résumé link so we can consider your application. Contact us to have it deleted.
            </p>
            <p>
              <strong>8. Website and app statistics and feedback:</strong> We count page or screen views, visits and steps such as adding to the cart as daily totals, on the website and in the BrisketBox app, without cookies or anything that identifies you. If you allow it, Google Analytics also sets cookies to measure how the website is used; you can change that choice under "Cookie choices" at the bottom of the page. Feedback you send, and crash reports from your browser, are stored so we can fix problems.
            </p>
          </div>
        )
);

interface LegalModalProps {
  type: LegalType | null;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ type, onClose }) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(Boolean(type), modalRef, onClose);

  if (!type) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4">
      <div onClick={onClose} className="fixed inset-0 bg-black/75 backdrop-blur-xs" />

      <div 
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-modal-title"
        tabIndex={-1}
        className="relative w-full max-w-2xl bg-white border border-neutral-200 rounded-2xl shadow-xl p-6 text-neutral-700 z-10 max-h-[85vh] overflow-y-auto focus:outline-none"
      >
        <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
          <h2 id="legal-modal-title" className="text-base font-semibold text-neutral-900">
            {LEGAL_TITLES[type]}
          </h2>
          <button 
            onClick={onClose} 
            className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-neutral-500 hover:text-neutral-900 p-1 focus-visible:ring-2 focus-visible:ring-[#d11243]"
            aria-label="Close legal terms dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <LegalBody type={type} className="mt-4 text-xs leading-relaxed text-neutral-600" />

        <div className="mt-6 pt-3 border-t border-neutral-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-medium rounded-md"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
