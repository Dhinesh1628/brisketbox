import React, { useState, useEffect, useMemo } from 'react';
import { ArrowRight, Check, ChevronLeft, ChevronRight, ShieldCheck, Clock, ThermometerSnowflake } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useSound } from '../context/SoundContext';
import type { Product } from '../types';

interface HeroSectionProps {
  onExploreCuts: () => void;
  /** Live catalogue: banner prices, discounts and stock come from here, never from the static copy. */
  products?: Product[];
}

interface BannerSlide {
  id: string;
  shortCategory: string;
  shortTitle: string;
  line: string;
  price: number;
  mrp: number;
  unit: string;
  rawImage: string;
  cookedImage: string;
  cookedTitle: string;
  cutTag: string;
  productData: Product;
}

const HERO_SLIDES: BannerSlide[] = [
  {
    id: 'prod_1',
    line: 'Thick centre-cut steaks, cleaned and descaled.',
    shortCategory: 'Sea Fish',
    shortTitle: 'Surmai Seer Steaks',
    price: 649,
    mrp: 699,
    unit: '500g',
    rawImage: '/images/products/prod_1.webp',
    cookedImage: '/images/products/cooked_surmai_tawa_fry.webp',
    cookedTitle: 'Crispy Coastal Tawa Fry',
    cutTag: 'Center Cut Steaks',
    productData: {
      id: 'prod_1',
      name: 'Surmai (Seer Fish) Steaks',
      category: 'fish',
      description: 'Fresh coastal seer fish, center cut into thick steaks. Cleaned and ready for tawa fry.',
      price: 649,
      mrp: 699,
      unit: '500g',
      chillingMethod: 'Chilled with ice packs',
      cutStyle: 'Center-cut steaks',
      stock: 35,
      image: '/images/products/prod_1.webp'
    }
  },
  {
    id: 'prod_4',
    line: 'Bone-in rib and shoulder pieces for curry or biryani.',
    shortCategory: 'Prime Mutton',
    shortTitle: 'Mutton Curry Cut',
    price: 549,
    mrp: 599,
    unit: '500g',
    rawImage: '/images/products/prod_4.webp',
    cookedImage: '/images/products/cooked_mutton_rogan_josh.webp',
    cookedTitle: 'Velvety Rogan Josh',
    cutTag: 'Bone-in Curry Cut',
    productData: {
      id: 'prod_4',
      name: 'Mutton Rogan Josh',
      category: 'mutton',
      description: 'Tender goat cuts with rib and shoulder pieces.',
      price: 549,
      mrp: 599,
      unit: '500g',
      chillingMethod: 'Chilled with ice packs',
      cutStyle: 'Bone-in curry cut',
      stock: 22,
      image: '/images/products/prod_4.webp'
    }
  },
  {
    id: 'prod_6',
    line: 'Lean country chicken in curry pieces.',
    shortCategory: 'Country Poultry',
    shortTitle: 'Nati Koli Chicken',
    price: 389,
    mrp: 429,
    unit: '500g',
    rawImage: '/images/products/prod_6.webp',
    cookedImage: '/images/products/cooked_nati_koli.webp',
    cookedTitle: 'Spiced Pepper Roast',
    cutTag: 'Traditional Curry Cut',
    productData: {
      id: 'prod_6',
      name: 'Country Chicken Curry Cut',
      category: 'chicken',
      description: 'Country chicken cut into curry pieces with firm meat and rich flavor.',
      price: 389,
      mrp: 429,
      unit: '500g',
      chillingMethod: 'Chilled with ice packs',
      cutStyle: 'Curry cut',
      stock: 45,
      image: '/images/products/prod_6.webp'
    }
  },
  {
    id: 'prod_3',
    line: 'Tail-on, deveined and ready to cook.',
    shortCategory: 'Sea Prawns',
    shortTitle: 'Jumbo Sea Prawns',
    price: 599,
    mrp: 679,
    unit: '350g',
    rawImage: '/images/products/prod_3.webp',
    cookedImage: '/images/products/cooked_tiger_prawns.webp',
    cookedTitle: 'Garlic Butter Prawns',
    cutTag: 'Tail-on Deveined',
    productData: {
      id: 'prod_3',
      name: 'Jumbo Prawns',
      category: 'fish',
      description: 'Peeled and deveined prawns with tail-on.',
      price: 599,
      mrp: 679,
      unit: '350g',
      chillingMethod: 'Chilled with ice packs',
      cutStyle: 'Tail-on deveined',
      stock: 28,
      image: '/images/products/prod_3.webp'
    }
  }
];

export const HeroSection: React.FC<HeroSectionProps> = ({
  onExploreCuts,
  products = []
}) => {
  // Banner copy and photos are fixed, but price, MRP and stock always come from the live product.
  // Slides whose product isn't in the live catalogue are not shown.
  const slides = useMemo(() => {
    const merged = HERO_SLIDES.flatMap(s => {
      const live = products.find(p => p.id === s.id);
      if (!live) return [];
      const price = Number(live.price) || 0;
      const mrp = Number(live.mrp) > price ? Number(live.mrp) : price;
      // Pack size comes from the live product too: the fixed copy said 500g for 450g and 550g packs.
      const unit = live.netWeight || live.unit || s.unit;
      return [{ ...s, price, mrp, unit, productData: live, inStock: (live.stock ?? 0) > 0 }];
    });
    return merged;
  }, [products]);
  const { addItem } = useCart();
  const { playPopSound } = useSound();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [viewCooked, setViewCooked] = useState(false);
  const [addedCutId, setAddedCutId] = useState<string | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [slideProgress, setSlideProgress] = useState(0);
  const [touchStart, setTouchStart] = useState<number | null>(null);

  const currentSlide = slides[Math.min(currentIndex, Math.max(0, slides.length - 1))];

  // Reset cooked view whenever slide changes
  useEffect(() => {
    setViewCooked(false);
    setSlideProgress(0);
  }, [currentIndex]);

  // Smooth slide progress counter and auto-advance every 5.5s
  useEffect(() => {
    if (isHovered) return;

    const intervalTime = 55;
    const totalTicks = 5500 / intervalTime;

    const timer = setInterval(() => {
      setSlideProgress((prev) => {
        if (prev >= 100) {
          setCurrentIndex((current) => (slides.length ? (current + 1) % slides.length : 0));
          return 0;
        }
        return prev + (100 / totalTicks);
      });
    }, intervalTime);

    return () => clearInterval(timer);
  }, [isHovered, currentIndex]);

  const handleNext = () => {
    setSlideProgress(0);
    setCurrentIndex((prev) => (slides.length ? (prev + 1) % slides.length : 0));
  };

  const handlePrev = () => {
    setSlideProgress(0);
    setCurrentIndex((prev) => slides.length ? (prev - 1 + slides.length) % slides.length : 0);
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea' || (document.activeElement as HTMLElement)?.isContentEditable) {
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStart(e.targetTouches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStart === null) return;
    const touchEnd = e.changedTouches[0].clientX;
    const diff = touchStart - touchEnd;
    if (diff > 50) handleNext();
    if (diff < -50) handlePrev();
    setTouchStart(null);
  };

  const handleAddToCart = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentSlide?.inStock) return;
    playPopSound();
    addItem(
      currentSlide.productData,
      1,
      currentSlide.cutTag,
      currentSlide.unit,
      currentSlide.price,
      currentSlide.mrp
    );
    setAddedCutId(currentSlide.id);
    setTimeout(() => setAddedCutId(null), 1800);
  };

  // No banner products in the live catalogue (or still loading): show nothing rather than made-up prices.
  if (!currentSlide) return null;

  const discount = currentSlide.mrp > currentSlide.price
    ? Math.round(((currentSlide.mrp - currentSlide.price) / currentSlide.mrp) * 100)
    : 0;
  const added = addedCutId === currentSlide.id;

  return (
    <div className="space-y-3">
      {/* Featured cut: the photo comes first, with nothing floating on top of it */}
      <section
        aria-label="Meat & Seafood Showcase"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="w-full rounded-2xl md:rounded-3xl overflow-hidden bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-2xs"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 md:items-center">
          <div className="relative aspect-16/10 md:aspect-4/3 overflow-hidden bg-neutral-100 dark:bg-neutral-800">
            <img
              key={`${currentSlide.id}-${viewCooked}`}
              src={viewCooked ? currentSlide.cookedImage : currentSlide.rawImage}
              alt={viewCooked ? currentSlide.cookedTitle : currentSlide.shortTitle}
              width={640}
              height={480}
              className="w-full h-full object-cover"
              fetchPriority="high"
            />
          </div>

          <div className="p-3 md:p-8 space-y-3">
            <div>
              <h1 className="text-xl md:text-3xl font-black text-neutral-900 dark:text-white tracking-tight leading-tight">
                {currentSlide.shortTitle}
              </h1>
              <p className="text-sm text-neutral-600 dark:text-neutral-300 mt-1 line-clamp-1 md:line-clamp-2">
                {viewCooked ? `Serving idea: ${currentSlide.cookedTitle}` : currentSlide.line}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="text-2xl font-black text-neutral-900 dark:text-white">₹{currentSlide.price}</span>
                <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">/ {currentSlide.unit}</span>
                {discount > 0 && (
                  <>
                    <span className="text-xs text-neutral-600 dark:text-neutral-400 line-through">₹{currentSlide.mrp}</span>
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">{discount}% OFF</span>
                  </>
                )}
              </div>

              <div className="shrink-0 flex rounded-full bg-neutral-100 dark:bg-neutral-800 p-0.5" role="group" aria-label="Photo shown">
                {[{ cooked: false, label: 'Raw' }, { cooked: true, label: 'Cooked' }].map(v => (
                  <button
                    key={v.label}
                    type="button"
                    aria-pressed={viewCooked === v.cooked}
                    onClick={() => setViewCooked(v.cooked)}
                    className={`min-h-[44px] min-w-[44px] px-3 rounded-full text-xs font-bold cursor-pointer transition ${
                      viewCooked === v.cooked
                        ? 'bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleAddToCart}
              disabled={!currentSlide.inStock}
              className={`btn-buy-primary w-full min-h-[48px] rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-xs cursor-pointer active:scale-95 disabled:opacity-60 ${added ? 'bg-emerald-700 hover:bg-emerald-800' : ''}`}
            >
              {!currentSlide.inStock ? 'Out of stock' : added ? (
                <><Check className="w-4 h-4 stroke-[3]" /><span>Added to Cart</span></>
              ) : (
                <><span>Add to Cart</span><ArrowRight className="w-4 h-4" /></>
              )}
            </button>

            <button
              type="button"
              onClick={onExploreCuts}
              className="w-full min-h-[44px] text-xs font-bold text-neutral-700 dark:text-neutral-300 underline cursor-pointer"
            >
              View all cuts
            </button>
          </div>
        </div>

        {/* Other featured cuts */}
        <div className="flex items-center gap-2 border-t border-neutral-200 dark:border-neutral-800 p-2">
          <button type="button" onClick={handlePrev} aria-label="Previous culinary cut" className="hidden md:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 cursor-pointer">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 grid grid-cols-4 gap-2">
            {slides.map((slide, idx) => {
              const isActive = slide.id === currentSlide.id;
              return (
                <button
                  key={slide.id}
                  type="button"
                  aria-label={`Show ${slide.shortTitle}`}
                  aria-pressed={isActive}
                  onClick={() => { setSlideProgress(0); setCurrentIndex(idx); }}
                  className={`flex flex-col md:flex-row items-center gap-1 md:gap-2 p-1 rounded-xl cursor-pointer transition ${isActive ? 'bg-neutral-100 dark:bg-neutral-800' : ''}`}
                >
                  <img src={slide.rawImage} alt="" className={`w-11 h-11 rounded-lg object-cover border-2 ${isActive ? 'border-emerald-600' : 'border-transparent'}`} />
                  <span className="text-xs font-bold text-neutral-700 dark:text-neutral-300 truncate max-w-full">{slide.shortCategory.split(' ').pop()}</span>
                  <span className="block h-0.5 w-full md:hidden rounded-full overflow-hidden" aria-hidden="true">
                    {isActive && <span className="block h-full bg-emerald-600" style={{ width: `${slideProgress}%` }} />}
                  </span>
                </button>
              );
            })}
          </div>
          <button type="button" onClick={handleNext} aria-label="Next culinary cut" className="hidden md:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 cursor-pointer">
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </section>

      {/* One consistent promise, in one row */}
      <ul className="grid grid-cols-3 gap-2">
        {[
          { Icon: Clock, label: 'Cut to order' },
          { Icon: ThermometerSnowflake, label: 'Delivered chilled' },
          { Icon: ShieldCheck, label: 'Cleaned & sealed' }
        ].map(({ Icon, label }) => (
          <li key={label} className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-2 flex flex-col items-center text-center gap-1">
            <Icon className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200 leading-tight">{label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
