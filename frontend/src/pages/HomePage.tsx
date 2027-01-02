import React, { useState, useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Product } from '../types';
import { api } from '../api';
import { HeroSection } from '../components/HeroSection';
import { CategorySection } from '../components/CategorySection';
import { ProductRow } from '../components/ProductRow';
import { CravingBar } from '../components/CravingBar';
import { TrustSection } from '../components/TrustSection';
import { CRAVINGS, groupIntoAisles } from '../utils/cravings';
import { DEFAULT_HONEST_PRODUCTS } from '../data/honestProducts';

import { HomeContent } from '../components/SiteBlocks';

interface HomePageProps {
  onNavigateToCatalog: (category?: string) => void;
  onNavigateToProduct: (productId: string) => void;
  onContact?: () => void;
  pincode?: string;
}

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

  // Shelf names to the catalogue's category names; 'All' and 'More' open the whole catalogue.
  const openCategory = (category: string) => {
    const names: Record<string, string> = { 'Fresh Chicken': 'Chicken', 'Tender Mutton': 'Mutton', 'Fish & Seafood': 'Seafood', 'Combo Box': 'Combos' };
    onNavigateToCatalog(category === 'All' || category === 'More' ? undefined : names[category] || category);
  };

  return (
    <div>
      <HeroSection products={products} onExploreCategory={openCategory} pincode={pincode} />
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 mt-6 sm:mt-10 space-y-6 sm:space-y-12">
      <div className="space-y-5 sm:space-y-7">
        <CategorySection onSelectCategory={openCategory} />
      </div>

      <HomeContent />

      <div data-testid="homepage-product-grid" className="space-y-5 sm:space-y-8">
        <CravingBar
          products={products}
          selected={cravingId}
          onSelect={setCravingId}
          onOpenProduct={onNavigateToProduct}
        />

        {craving ? (
          matches.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-600 dark:text-neutral-400">Nothing here today. Try another pick.</p>
          ) : (
            <ProductRow
              key={craving.id}
              title={`${craving.label}: ${matches.length} ${matches.length === 1 ? 'item' : 'items'}`}
              products={matches}
              onOpenProduct={onNavigateToProduct}
              action={{ label: 'Clear', onClick: () => setCravingId(null) }}
            />
          )
        ) : (
          groupIntoAisles(products).map(aisle => (
            <ProductRow
              key={aisle.title}
              title={aisle.title}
              products={aisle.products}
              onOpenProduct={onNavigateToProduct}
              // The mixed shelf has no category page of its own, and its few items are all in view.
              action={aisle.category === 'All' ? undefined : { label: 'See all', ariaLabel: `See all ${aisle.title}`, onClick: () => openCategory(aisle.category) }}
            />
          ))
        )}

        <button
          type="button"
          onClick={() => onNavigateToCatalog()}
          className="w-full sm:w-auto sm:mx-auto sm:px-8 min-h-[48px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-sm font-bold text-neutral-900 dark:text-white flex items-center justify-center gap-2 cursor-pointer"
        >
          View all {products.length} products <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <TrustSection onContact={onContact} />
      </div>
    </div>
  );
};
