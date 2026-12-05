import React, { useState, useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Product } from '../types';
import { api } from '../api';
import { HeroSection } from '../components/HeroSection';
import { CategorySection } from '../components/CategorySection';
import { CategoryCards } from '../components/CategoryCards';
import { ProductTile } from '../components/ProductTile';
import { CravingBar } from '../components/CravingBar';
import { TrustSection } from '../components/TrustSection';
import { CRAVINGS, pickAcrossAisles } from '../utils/cravings';
import { DEFAULT_HONEST_PRODUCTS } from '../data/honestProducts';

interface HomePageProps {
  onNavigateToCatalog: (category?: string) => void;
  onNavigateToProduct: (productId: string) => void;
  onContact?: () => void;
  pincode?: string;
}

// Cards in the starter grid (phones show the first six); everything else is one tap away.
const PICKS = 8;

export const HomePage: React.FC<HomePageProps> = ({
  onNavigateToCatalog,
  onNavigateToProduct,
  onContact,
  pincode
}) => {
  const [products, setProducts] = useState<Product[]>(DEFAULT_HONEST_PRODUCTS);
  const [cravingId, setCravingId] = useState<string | null>(null);

  useEffect(() => {
    api.getProducts()
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setProducts(data);
        }
      })
      .catch(() => {});
  }, []);

  const craving = CRAVINGS.find(c => c.id === cravingId);
  const matches = craving ? products.filter(craving.matches) : [];
  const shown = craving ? matches : pickAcrossAisles(products, PICKS);

  // Shelf names to the catalogue's category names; 'All' and 'More' open the whole catalogue.
  const openCategory = (category: string) => {
    const names: Record<string, string> = { 'Fresh Chicken': 'Chicken', 'Tender Mutton': 'Mutton', 'Fish & Seafood': 'Seafood', 'Combo Box': 'Combos' };
    onNavigateToCatalog(category === 'All' || category === 'More' ? undefined : names[category] || category);
  };

  return (
    <div className="space-y-6 sm:space-y-12">
      <div className="space-y-3 sm:space-y-5">
        <CategorySection onSelectCategory={openCategory} />
        <HeroSection products={products} onExploreCategory={openCategory} pincode={pincode} />
      </div>

      <CategoryCards products={products} onSelect={openCategory} />

      <section aria-label="Fresh Cuts Product Grid" data-testid="homepage-product-grid" className="space-y-3">
        <CravingBar
          products={products}
          selected={cravingId}
          onSelect={setCravingId}
          onOpenProduct={onNavigateToProduct}
        />

        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg sm:text-2xl font-black tracking-tight text-neutral-900 dark:text-white" aria-live="polite">
            {craving ? `${craving.label}: ${matches.length} ${matches.length === 1 ? 'item' : 'items'}` : 'Fresh cuts to start with'}
          </h2>
          {craving && (
            <button
              type="button"
              onClick={() => setCravingId(null)}
              className="shrink-0 text-xs font-bold text-neutral-700 dark:text-neutral-300 underline cursor-pointer min-h-[44px] min-w-[44px] px-2"
            >
              Clear
            </button>
          )}
        </div>

        {shown.length === 0 ? (
          <p className="py-10 text-center text-sm text-neutral-600 dark:text-neutral-400">Nothing here today. Try another pick.</p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {shown.map((product, i) => (
              <ProductTile
                key={product.id}
                product={product}
                testId={`product-card-${product.id}`}
                onOpen={onNavigateToProduct}
                className={!craving && i >= 6 ? 'max-md:hidden' : ''}
              />
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => onNavigateToCatalog()}
          className="w-full sm:w-auto sm:mx-auto sm:px-8 min-h-[48px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-sm font-bold text-neutral-900 dark:text-white flex items-center justify-center gap-2 cursor-pointer"
        >
          View all {products.length} products <ArrowRight className="w-4 h-4" />
        </button>
      </section>

      <TrustSection onContact={onContact} />
    </div>
  );
};
