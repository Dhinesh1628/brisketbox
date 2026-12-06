import React, { useState, useEffect, lazy, Suspense } from 'react';
import { 
  ChevronRight, Plus, Check, Truck, Snowflake
} from 'lucide-react';
import type { Product } from '../types';
import { api } from '../api';
import { useCart } from '../context/CartContext';
import { useSound } from '../context/SoundContext';
import { QuantityStepper } from '../components/QuantityStepper';
import { DEFAULT_HONEST_PRODUCTS } from '../data/honestProducts';
import { getProductWeightOptions, netLabel } from '../utils/weightUtils';
import { PRODUCT_VISUALS_MAP } from '../data/productVisuals';
import { useDeliveryInfo } from '../hooks/useDeliveryInfo';

import CookingGuideCard from '../components/CookingGuideCard';

const RecipePlanner = lazy(() => import('../components/RecipePlanner'));

interface ProductDetailPageProps {
  productId: string;
  onNavigateHome: () => void;
  onNavigateCatalog: () => void;
  onOpenCart: () => void;
  /** Delivery pincode, when the customer has chosen an address. */
  pincode?: string;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  productId,
  onNavigateHome,
  onNavigateCatalog,
  onOpenCart,
  pincode
}) => {
  const [product, setProduct] = useState<Product | null>(() => {
    return DEFAULT_HONEST_PRODUCTS.find(p => p.id === productId) || null;
  });
  const [loading, setLoading] = useState<boolean>(!product);
  const [selectedWeight, setSelectedWeight] = useState<string>('500g');
  const [viewCooked, setViewCooked] = useState<boolean>(false);
  const [quantity, setQuantity] = useState<number>(1);
  const [justAdded, setJustAdded] = useState<boolean>(false);

  const { items, addItem, updateQuantity } = useCart();
  const { playPopSound } = useSound();

  const delivery = useDeliveryInfo(pincode);

  useEffect(() => {
    setQuantity(1);
    setViewCooked(false);
  }, [productId]);

  useEffect(() => {
    api.getProduct(productId)
      .then((p) => {
        if (p) {
          setProduct(p);
          const opts = getProductWeightOptions(p);
          if (opts.length > 0) setSelectedWeight(opts[0].weight);
        }
      })
      .catch(() => {
        const fallback = DEFAULT_HONEST_PRODUCTS.find(p => p.id === productId);
        if (fallback) setProduct(fallback);
      })
      .finally(() => setLoading(false));
  }, [productId]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 min-h-[400px]">
        <div className="w-8 h-8 border-3 border-neutral-900 dark:border-neutral-100 border-t-transparent rounded-full animate-spin mb-3" />
        <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Loading cut details...</span>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-12 text-center space-y-4 my-8 max-w-lg mx-auto">
        <h2 className="text-lg font-bold text-neutral-900 dark:text-white">Cut Not Found</h2>
        <p className="text-xs text-neutral-600 dark:text-neutral-400">This fresh cut may be out of stock or seasonal.</p>
        <button
          onClick={onNavigateCatalog}
          className="btn-buy-primary px-5 py-2.5 rounded-xl text-sm font-bold cursor-pointer"
        >
          Back to Catalog
        </button>
      </div>
    );
  }

  const weightOptions = getProductWeightOptions(product);
  const option = weightOptions.find(o => o.weight === selectedWeight) || weightOptions[0];

  // Serving-idea photo only where this product really has its own.
  const cookedImg = PRODUCT_VISUALS_MAP[product.id]?.cookedImage;
  const rawImg = product.image || product.imageUrl || `/images/products/${product.id}.webp`;

  const inCartItem = items.find(i => i.product.id === product.id && i.selectedWeight === option.weight);
  const inCartQty = inCartItem?.quantity || 0;
  const soldOut = typeof product.stock === 'number' && product.stock <= 0;
  const isEggs = product.category?.toLowerCase() === 'eggs';

  const price = option.price;
  const savingsPercent = option.mrp > price ? Math.round(((option.mrp - price) / option.mrp) * 100) : 0;

  const handleAdd = () => {
    playPopSound();
    addItem(product, quantity, product.cutStyle, option.weight, price, option.mrp);
    setQuantity(1);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 2000);
  };

  const facts = [
    ['Cut type', product.cutStyle],
    ['Net weight', option.netWeight],
    ['Gross weight', option.grossWeight],
    ['Pieces', option.pieces],
    ['Serves', option.serves?.replace(/^serves\s*/i, '')]
  ].filter(([, v]) => Boolean(v)) as Array<[string, string]>;

  const buyControls = (compact: boolean) => {
    if (soldOut) {
      return <span className="flex-1 min-h-[48px] rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 text-sm font-bold flex items-center justify-center px-4">Sold out</span>;
    }
    if (inCartQty > 0) {
      return (
        <div className="flex items-center gap-2">
          <QuantityStepper
            quantity={inCartQty}
            onIncrement={() => updateQuantity(inCartItem!.id || product.id, inCartQty + 1)}
            onDecrement={() => updateQuantity(inCartItem!.id || product.id, inCartQty - 1)}
            itemName={product.name}
          />
          <button type="button" onClick={onOpenCart} className="px-4 min-h-[48px] rounded-xl bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 font-bold text-sm cursor-pointer">
            {compact ? 'Cart' : 'View cart'}
          </button>
        </div>
      );
    }
    return (
      <div className="flex flex-1 items-center gap-2">
        {!compact && (
          <QuantityStepper
            quantity={quantity}
            onIncrement={() => setQuantity(q => Math.min(20, q + 1))}
            onDecrement={() => setQuantity(q => Math.max(1, q - 1))}
            itemName={product.name}
          />
        )}
        <button type="button" onClick={handleAdd} className="btn-buy-primary flex-1 px-5 min-h-[48px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer active:scale-95">
          {justAdded ? <Check className="w-4 h-4 stroke-[3]" /> : <Plus className="w-4 h-4 stroke-[2.5]" />}
          <span>{justAdded ? 'Added' : compact ? 'Add to Cart' : `Add to Cart · ₹${price * quantity}`}</span>
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6 pb-24 sm:pb-8 max-w-6xl mx-auto" data-testid="product-detail-page">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-neutral-600 dark:text-neutral-400 min-w-0">
        <button onClick={onNavigateHome} className="hover:text-neutral-950 dark:hover:text-white cursor-pointer shrink-0 whitespace-nowrap min-h-[44px] min-w-[44px] px-1">Home</button>
        <ChevronRight className="w-3.5 h-3.5 shrink-0" />
        <button onClick={onNavigateCatalog} className="hover:text-neutral-950 dark:hover:text-white cursor-pointer shrink-0 whitespace-nowrap min-h-[44px] min-w-[44px] px-1">All cuts</button>
        <ChevronRight className="w-3.5 h-3.5 shrink-0" />
        <span className="font-bold text-neutral-900 dark:text-white truncate">{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-10 items-start">
        <div className="space-y-2 lg:sticky lg:top-24">
          <div className="aspect-4/3 rounded-2xl overflow-hidden bg-neutral-100 dark:bg-neutral-800">
            <img
              src={viewCooked && cookedImg ? cookedImg : rawImg}
              alt={viewCooked ? `Serving idea for ${product.name}` : product.name}
              className="w-full h-full object-cover"
              fetchPriority="high"
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.src.endsWith('/images/placeholder.webp')) img.src = '/images/placeholder.webp';
              }}
            />
          </div>
          {cookedImg && (
            <div className="flex gap-2">
              {[{ cooked: false, label: 'The cut', src: rawImg }, { cooked: true, label: 'Serving idea', src: cookedImg }].map(v => (
                <button
                  key={v.label}
                  type="button"
                  aria-pressed={viewCooked === v.cooked}
                  onClick={() => setViewCooked(v.cooked)}
                  className={`flex items-center gap-2 min-h-[44px] p-1 pr-3 rounded-lg border text-xs font-bold text-neutral-800 dark:text-neutral-200 cursor-pointer ${viewCooked === v.cooked ? 'border-neutral-900 dark:border-white' : 'border-neutral-200 dark:border-neutral-700'}`}
                >
                  <img src={v.src} alt="" loading="lazy" className="w-12 h-9 rounded-md object-cover" />
                  {v.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">{product.category}</p>
            <h1 className="text-2xl sm:text-3xl font-black text-neutral-900 dark:text-white tracking-tight leading-tight">{product.name}</h1>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-3xl font-black text-neutral-900 dark:text-white">₹{price}</span>
              {savingsPercent > 0 && (
                <>
                  <span className="text-sm text-neutral-600 dark:text-neutral-400 line-through">₹{option.mrp}</span>
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">{savingsPercent}% OFF</span>
                </>
              )}
              <span className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">{netLabel(option.netWeight)}</span>
            </div>
            <p className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">{product.description}</p>
          </div>

          {weightOptions.length > 1 && (
            <div className="space-y-2">
              <p className="text-sm font-bold text-neutral-900 dark:text-white">Pack size</p>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Pack size">
                {weightOptions.map(opt => (
                  <button
                    key={opt.weight}
                    type="button"
                    aria-pressed={option.weight === opt.weight}
                    onClick={() => setSelectedWeight(opt.weight)}
                    className={`p-2.5 min-h-[44px] rounded-lg border text-left cursor-pointer ${option.weight === opt.weight ? 'border-neutral-900 dark:border-white ring-1 ring-neutral-900 dark:ring-white' : 'border-neutral-300 dark:border-neutral-700'}`}
                  >
                    <span className="block text-sm font-bold text-neutral-900 dark:text-white">{opt.weight}</span>
                    <span className="block text-xs text-neutral-600 dark:text-neutral-400">₹{opt.price} · {netLabel(opt.netWeight)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-3">{buyControls(false)}</div>

          <ul className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 divide-y divide-neutral-200 dark:divide-neutral-800 text-sm">
            <li className="flex gap-3 p-3">
              <Truck className="w-5 h-5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <div className="text-neutral-700 dark:text-neutral-300">
                <p className="font-bold text-neutral-900 dark:text-white">Delivery</p>
                {delivery.expressAvailable && <p>Express delivery available now (₹{delivery.expressFee} extra).</p>}
                <p>{delivery.nextSlot ? `Next slot: ${delivery.nextSlot}.` : 'Choose your delivery slot at checkout.'}</p>
                <p>Free delivery on orders of ₹499 or more, otherwise ₹40.</p>
              </div>
            </li>
            <li className="flex gap-3 p-3">
              <Snowflake className="w-5 h-5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <div className="text-neutral-700 dark:text-neutral-300">
                <p className="font-bold text-neutral-900 dark:text-white">Storage and preparation</p>
                <p>{isEggs ? 'Keep eggs refrigerated and cook thoroughly.' : 'Keep refrigerated, cook within 2 days and cook thoroughly before eating.'}</p>
              </div>
            </li>
          </ul>

          <dl className="grid grid-cols-2 gap-x-4 text-sm">
            {facts.map(([k, v]) => (
              <div key={k} className="py-2 border-b border-neutral-200 dark:border-neutral-800">
                <dt className="text-xs text-neutral-600 dark:text-neutral-400">{k}</dt>
                <dd className="font-bold text-neutral-900 dark:text-white">{v}</dd>
              </div>
            ))}
          </dl>

          <CookingGuideCard product={product} />

          <Suspense fallback={null}>
            <RecipePlanner product={product} />
          </Suspense>
        </div>
      </div>

      <div
        data-testid="mobile-product-sticky-bar"
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white dark:bg-neutral-900 border-t border-neutral-200 dark:border-neutral-800 p-3 shadow-[0_-4px_20px_rgba(0,0,0,0.1)] flex items-center justify-between gap-3"
      >
        <div className="flex flex-col shrink-0">
          <span className="text-lg font-black text-neutral-900 dark:text-white">₹{price}</span>
          <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">{option.weight} pack</span>
        </div>
        <div className="flex flex-1 justify-end">{buyControls(true)}</div>
      </div>
    </div>
  );
};
