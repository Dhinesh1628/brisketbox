import { Flame } from 'lucide-react';
import type { Product } from '../types';
import { getCookingGuide } from '../data/cookingGuides';

/** "How to cook it" card for the product page. Shows nothing when there is no guide. */
export default function CookingGuideCard({ product }: { product: Product }) {
  const guide = getCookingGuide(product);
  if (!guide) return null;

  return (
    <section
      data-testid="cooking-guide"
      aria-label={`How to cook ${product.name}`}
      className="p-4 sm:p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-3"
    >
      <h2 className="flex items-center gap-2 text-sm font-bold text-neutral-900 dark:text-white">
        <Flame className="w-4 h-4" aria-hidden="true" /> How to cook it
      </h2>

      <ul className="space-y-2 text-sm text-neutral-700 dark:text-neutral-300">
        {guide.methods.map(m => (
          <li key={m.name}>
            <span className="font-bold text-neutral-900 dark:text-white">{m.name}: </span>
            {m.how}
          </li>
        ))}
      </ul>

      {guide.tips.length > 0 && (
        <ul className="list-disc pl-5 space-y-1 text-sm text-neutral-700 dark:text-neutral-300">
          {guide.tips.map(t => <li key={t}>{t}</li>)}
        </ul>
      )}

      <p className="text-sm text-neutral-800 dark:text-neutral-200">
        <span className="font-bold">Is it done? </span>{guide.doneCheck}
      </p>
    </section>
  );
}
