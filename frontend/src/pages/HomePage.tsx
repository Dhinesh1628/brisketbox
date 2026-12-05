import React, { useState, useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Product } from '../types';
import { api } from '../api';
import { HeroSection } from '../components/HeroSection';
import { CategorySection } from '../components/CategorySection';
import { ProductTile } from '../components/ProductTile';
import { CravingBar } from '../components/CravingBar';
import { CRAVINGS, groupIntoAisles } from '../utils/cravings';
import { DEFAULT_HONEST_PRODUCTS } from '../data/honestProducts';

interface HomePageProps {
  onNavigateToCatalog: (category?: string) => void;
  onNavigateToProduct: (productId: string) => void;
}

// Cuts per swipe row; the rest are one tap away on "See all".
const AISLE_LIMIT = 8;

export const HomePage: React.FC<HomePageProps> = ({
  onNavigateToCatalog,
  onNavigateToProduct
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

  // Shelf names to the catalogue's category names; 'All' and 'More' open the whole catalogue.
  const openCategory = (category: string) => {
    const names: Record<string, string> = { 'Fresh Chicken': 'Chicken', 'Tender Mutton': 'Mutton', 'Fish & Seafood': 'Seafood', 'Combo Box': 'Combos' };
    onNavigateToCatalog(category === 'All' || category === 'More' ? undefined : names[category] || category);
  };

  return (
    <div className="space-y-4 sm:space-y-6 pb-12">
      <CategorySection onSelectCategory={openCategory} />

      <HeroSection
        products={products}
        onExploreCuts={() => onNavigateToCatalog()}
      />

      <CravingBar
        products={products}
        selected={cravingId}
        onSelect={setCravingId}
        onOpenProduct={onNavigateToProduct}
      />

      <section aria-label="Fresh Cuts Product Grid" data-testid="homepage-product-grid">
        {!craving ? (
          <div className="space-y-6">
            {groupIntoAisles(products).map(aisle => (
              <div key={aisle.category} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base sm:text-lg font-black text-neutral-900 dark:text-white tracking-tight">
                    <span aria-hidden="true">{aisle.emoji} </span>{aisle.title}
                  </h2>
                  <button
                    type="button"
                    onClick={() => openCategory(aisle.category)}
                    className="shrink-0 text-xs font-bold text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white flex items-center gap-1 cursor-pointer min-h-[44px] min-w-[44px] px-2"
                  >
                    <span>See all {aisle.products.length}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pt-1 pb-3 scrollbar-none">
                  {aisle.products.slice(0, AISLE_LIMIT).map(product => (
                    <ProductTile
                      key={product.id}
                      product={product}
                      testId={`product-card-${product.id}`}
                      onOpen={onNavigateToProduct}
                      className="snap-start shrink-0 w-[160px] sm:w-[200px]"
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-black text-neutral-900 dark:text-white tracking-tight" aria-live="polite">
                {craving.label}: {matches.length} {matches.length === 1 ? 'cut' : 'cuts'}
              </h2>
              <button
                type="button"
                onClick={() => setCravingId(null)}
                className="shrink-0 text-xs font-bold text-neutral-700 dark:text-neutral-300 underline cursor-pointer min-h-[44px] min-w-[44px] px-2"
              >
                Show all aisles
              </button>
            </div>
            {matches.length === 0 ? (
              <p className="py-10 text-center text-sm text-neutral-600 dark:text-neutral-400">Nothing here today. Try another pick.</p>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                {matches.map(product => (
                  <ProductTile key={product.id} product={product} testId={`product-card-${product.id}`} onOpen={onNavigateToProduct} />
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
