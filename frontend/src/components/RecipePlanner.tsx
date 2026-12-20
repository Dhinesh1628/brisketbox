import { useEffect, useState } from 'react';
import { ChefHat, Loader2 } from 'lucide-react';
import { api, type RecipeSummary, type RecipePlan } from '../api';
import { useCart } from '../context/CartContext';
import type { Product } from '../types';

const PEOPLE = [2, 4, 6, 8, 10];

/**
 * "Cooking for N?" planner on the product page: picks the cheapest mix of packs for a recipe and
 * adds them all in one tap. Prices come from the server, the same as checkout charges.
 */
export default function RecipePlanner({ product }: { product: Product }) {
  const { addBundle } = useCart();
  const [recipes, setRecipes] = useState<RecipeSummary[]>([]);
  const [recipeId, setRecipeId] = useState('');
  const [people, setPeople] = useState(4);
  const [plan, setPlan] = useState<RecipePlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.getRecipes(product.id)
      .then(list => {
        if (cancelled) return;
        setRecipes(list);
        setRecipeId(list[0]?.id || '');
      })
      .catch(() => { if (!cancelled) setRecipes([]); });
    return () => { cancelled = true; };
  }, [product.id]);

  useEffect(() => {
    if (!recipeId) { setPlan(null); return; }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api.getRecipePlan(recipeId, people)
      .then(p => { if (!cancelled) setPlan(p); })
      .catch(err => { if (!cancelled) { setPlan(null); setError(err.message || 'Could not work out the packs.'); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [recipeId, people]);

  if (recipes.length === 0) return null;

  const addAll = () => {
    if (!plan) return;
    addBundle(
      plan.items.map(it => ({ product, quantity: it.quantity, selectedWeight: it.selectedWeight, unitPrice: it.unitPrice })),
      `${plan.recipe.title} for ${plan.people}`
    );
  };

  return (
    <section className="mt-6 p-4 sm:p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-3" aria-label="Recipe planner">
      <h2 className="flex items-center gap-2 text-sm font-bold text-neutral-900 dark:text-white">
        <ChefHat className="w-4 h-4" /> Cooking for a crowd?
      </h2>

      {recipes.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {recipes.map(r => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRecipeId(r.id)}
              className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer ${recipeId === r.id ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900' : 'border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'}`}
            >
              {r.title}
            </button>
          ))}
        </div>
      )}
      {recipes.length === 1 && <p className="text-xs text-neutral-600 dark:text-neutral-400">{recipes[0].title}</p>}

      <div className="flex items-center gap-2 flex-wrap" role="radiogroup" aria-label="Number of people">
        <span className="text-xs text-neutral-600 dark:text-neutral-400">People:</span>
        {PEOPLE.map(n => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={people === n}
            onClick={() => setPeople(n)}
            className={`min-w-[44px] min-h-[44px] px-3 rounded-lg text-xs font-bold cursor-pointer ${people === n ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900' : 'border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'}`}
          >
            {n}
          </button>
        ))}
      </div>

      {loading && <div className="flex items-center gap-2 text-xs text-neutral-500"><Loader2 className="w-4 h-4 animate-spin" /> Working out the packs…</div>}
      {error && !loading && <p className="text-xs text-neutral-700 dark:text-neutral-300">{error}</p>}
      {plan && !loading && (
        <>
          <p className="text-xs text-neutral-700 dark:text-neutral-300">
            About {plan.recipe.gramsPerPerson}g per person, so {plan.gramsNeeded}g in all. Best-value packs ({plan.gramsPacked}g):
          </p>
          <ul className="text-sm text-neutral-800 dark:text-neutral-200 space-y-1">
            {plan.items.map(it => (
              <li key={it.selectedWeight} className="flex justify-between gap-3">
                <span>{it.quantity} × {it.selectedWeight}</span>
                <span className="font-semibold">₹{it.lineTotal}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={addAll}
            className="btn-buy-primary w-full py-3 rounded-xl text-sm font-bold min-h-[44px] cursor-pointer active:scale-95"
          >
            Add all to cart (₹{plan.total})
          </button>
        </>
      )}
    </section>
  );
}
