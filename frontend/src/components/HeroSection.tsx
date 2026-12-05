import { thumbOf } from '../utils/images';
import React, { useState, useEffect, useMemo } from 'react';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useSound } from '../context/SoundContext';
import type { Product } from '../types';
import { getProductWeightOptions, netLabel } from '../utils/weightUtils';
import { useDeliveryInfo } from '../hooks/useDeliveryInfo';
import { QuantityStepper } from './QuantityStepper';

interface HeroSectionProps {
  onExploreCategory: (category: string) => void;
  /** Live catalogue: banner prices, discounts and stock come from here, never from the static copy. */
  products?: Product[];
  pincode?: string;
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

/** Where "explore" leads from each featured product. */
const SLIDE_CATEGORY: Record<string, { value: string; label: string }> = {
  prod_1: { value: 'Fish & Seafood', label: 'fish and seafood' },
  prod_3: { value: 'Fish & Seafood', label: 'fish and seafood' },
  prod_4: { value: 'Tender Mutton', label: 'mutton' },
  prod_6: { value: 'Fresh Chicken', label: 'chicken' }
};

const SLIDE_THUMB: Record<string, string> = { prod_1: 'Surmai', prod_3: 'Prawns', prod_4: 'Mutton', prod_6: 'Chicken' };

const HERO_SLIDES: BannerSlide[] = [
  {
    id: 'prod_1',
    line: 'Thick centre-cut steaks for fry or curry.',
    shortCategory: 'Sea fish · Steaks',
    shortTitle: 'Surmai Steaks',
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
      chillingMethod: 'Cold box',
      cutStyle: 'Center-cut steaks',
      stock: 35,
      image: '/images/products/prod_1.webp'
    }
  },
  {
    id: 'prod_4',
    line: 'Bone-in pieces for curry or biryani.',
    shortCategory: 'Mutton · Curry cut',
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
      chillingMethod: 'Cold box',
      cutStyle: 'Bone-in curry cut',
      stock: 22,
      image: '/images/products/prod_4.webp'
    }
  },
  {
    id: 'prod_6',
    line: 'Lean country chicken in curry pieces.',
    shortCategory: 'Country chicken · Curry cut',
    shortTitle: 'Country Chicken',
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
      chillingMethod: 'Cold box',
      cutStyle: 'Curry cut',
      stock: 45,
      image: '/images/products/prod_6.webp'
    }
  },
  {
    id: 'prod_3',
    line: 'Tail-on, deveined and ready to cook.',
    shortCategory: 'Prawns · Cleaned',
    shortTitle: 'Jumbo Prawns',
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
      chillingMethod: 'Cold box',
      cutStyle: 'Tail-on deveined',
      stock: 28,
      image: '/images/products/prod_3.webp'
    }
  }
];

export const HeroSection: React.FC<HeroSectionProps> = ({
  onExploreCategory,
  products = [],
  pincode
}) => {
  // Banner copy and photos are fixed, but price, MRP and stock always come from the live product.
  // Slides whose product isn't in the live catalogue are not shown.
  const slides = useMemo(() => {
    const merged = HERO_SLIDES.flatMap(s => {
      const live = products.find(p => p.id === s.id);
      if (!live) return [];
      const price = Number(live.price) || 0;
      const mrp = Number(live.mrp) > price ? Number(live.mrp) : price;
      return [{ ...s, price, mrp, productData: live, inStock: (live.stock ?? 0) > 0 }];
    });
    return merged;
  }, [products]);
  const { addItem } = useCart();
  const { playPopSound } = useSound();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [viewCooked, setViewCooked] = useState(false);
  const [pack, setPack] = useState<string | null>(null);
  const [addedCutId, setAddedCutId] = useState<string | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [slideProgress, setSlideProgress] = useState(0);
  const [touchStart, setTouchStart] = useState<{ x: number; y: number } | null>(null);

  const delivery = useDeliveryInfo(pincode);
  const [quantity, setQuantity] = useState(1);
  // Once someone touches the banner it stops rotating, so it never changes under their finger.
  const [engaged, setEngaged] = useState(false);

  const currentSlide = slides[Math.min(currentIndex, Math.max(0, slides.length - 1))];

  // Reset cooked view whenever slide changes
  useEffect(() => {
    setViewCooked(false);
    setPack(null);
    setQuantity(1);
    setSlideProgress(0);
  }, [currentIndex]);

  // Smooth slide progress counter and auto-advance every 5.5s
  useEffect(() => {
    if (isHovered || engaged) return;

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
  }, [isHovered, engaged, currentIndex]);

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
    setTouchStart({ x: e.targetTouches[0].clientX, y: e.targetTouches[0].clientY });
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStart === null) return;
    const dx = touchStart.x - e.changedTouches[0].clientX;
    const dy = touchStart.y - e.changedTouches[0].clientY;
    setTouchStart(null);
    // A mostly vertical movement is the page scrolling, not a swipe.
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
    setEngaged(true);
    if (dx > 0) handleNext();
    else handlePrev();
  };

  const handleAddToCart = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentSlide?.inStock) return;
    playPopSound();
    addItem(currentSlide.productData, quantity, currentSlide.productData.cutStyle, option.weight, option.price, option.mrp);
    setAddedCutId(currentSlide.id);
    setTimeout(() => setAddedCutId(null), 1800);
  };

  // No banner products in the live catalogue (or still loading): show nothing rather than made-up prices.
  if (!currentSlide) return null;

  const options = getProductWeightOptions(currentSlide.productData);
  const option = options.find(o => o.weight === pack) || options[0];
  const discount = option.mrp > option.price ? Math.round(((option.mrp - option.price) / option.mrp) * 100) : 0;
  const category = SLIDE_CATEGORY[currentSlide.id];
  const added = addedCutId === currentSlide.id;

  return (
    <div>
      {/* Featured cut: swipe the photo or tap a name under it to switch */}
      <section
        aria-label="Meat & Seafood Showcase"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onClickCapture={() => setEngaged(true)}
        className="w-full rounded-2xl md:rounded-3xl overflow-hidden bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-2xs"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 md:items-center">
          <div className="md:p-3">
            <div
              data-testid="hero-photo"
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              className="relative aspect-16/10 md:aspect-4/3 overflow-hidden md:rounded-2xl bg-neutral-100 dark:bg-neutral-800 touch-pan-y"
            >
              <img
                key={`${currentSlide.id}-${viewCooked}`}
                src={viewCooked ? currentSlide.cookedImage : currentSlide.rawImage}
                alt={viewCooked ? `Serving idea: ${currentSlide.cookedTitle}` : currentSlide.shortTitle}
                width={640}
                height={480}
                draggable={false}
                className="w-full h-full object-cover animate-hero-in"
                fetchPriority="high"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-3 md:px-5 pt-10 pb-2.5 md:pb-4">
                <p className="text-lg md:text-3xl font-black tracking-tight leading-tight text-white">
                  Cut to order. <span className="block md:inline">Packed in a cold box.</span>
                </p>
              </div>
            </div>
            {/* Photo thumbnails (wider screens). The cooked dish is a serving idea, not something you can order. */}
            <div className="hidden md:flex gap-2 pt-2">
              {[{ cooked: false, label: 'The cut', src: currentSlide.rawImage }, { cooked: true, label: 'Serving idea', src: currentSlide.cookedImage }].map(v => (
                <button
                  key={v.label}
                  type="button"
                  aria-pressed={viewCooked === v.cooked}
                  onClick={() => setViewCooked(v.cooked)}
                  className={`flex items-center gap-2 min-h-[44px] p-1 pr-3 rounded-lg border text-xs font-bold text-neutral-800 dark:text-neutral-200 cursor-pointer ${viewCooked === v.cooked ? 'border-neutral-900 dark:border-white' : 'border-neutral-200 dark:border-neutral-700'}`}
                >
                  <img src={thumbOf(v.src)} alt="" loading="lazy" className="w-12 h-9 rounded-md object-cover" />
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          {/* Other featured cuts: right under the photo on phones, along the bottom on wider screens */}
          <div className="flex items-center gap-2 border-b md:border-b-0 md:border-t border-neutral-200 dark:border-neutral-800 p-1.5 md:p-2 md:order-last md:col-span-2">
            <button type="button" onClick={handlePrev} aria-label="Previous culinary cut" className="hidden md:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 cursor-pointer">
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="flex-1 grid grid-cols-4 gap-1 md:gap-2">
              {slides.map((slide, idx) => {
                const isActive = slide.id === currentSlide.id;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    aria-label={`Show ${slide.shortTitle}`}
                    aria-pressed={isActive}
                    onClick={() => { setSlideProgress(0); setCurrentIndex(idx); }}
                    className={`relative min-w-0 min-h-[44px] flex items-center justify-center md:justify-start gap-1 md:gap-2 px-0.5 py-1 md:p-1 rounded-xl overflow-hidden cursor-pointer transition ${isActive ? 'bg-neutral-100 dark:bg-neutral-800' : ''}`}
                  >
                    <img src={thumbOf(slide.rawImage)} alt="" className={`shrink-0 w-6 h-6 md:w-11 md:h-11 rounded-lg object-cover border-2 ${isActive ? 'border-emerald-600' : 'border-transparent'}`} />
                    <span className="min-w-0 truncate text-xs font-bold text-neutral-700 dark:text-neutral-300">{SLIDE_THUMB[slide.id]}</span>
                    {isActive && !engaged && (
                      <span className="absolute bottom-0 left-0 h-0.5 bg-emerald-600 md:hidden" aria-hidden="true" style={{ width: `${slideProgress}%` }} />
                    )}
                  </button>
                );
              })}
            </div>
            <button type="button" onClick={handleNext} aria-label="Next culinary cut" className="hidden md:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 cursor-pointer">
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <div className="p-3 md:p-8">
            <div className="space-y-3 md:max-w-md md:mx-auto">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">{currentSlide.shortCategory}</p>
                <h1 className="text-xl md:text-4xl font-black text-neutral-900 dark:text-white tracking-tight leading-tight md:mt-1">
                  {currentSlide.shortTitle}
                </h1>
                <p className="text-sm md:text-base text-neutral-600 dark:text-neutral-300 mt-1 line-clamp-1 md:line-clamp-2">{currentSlide.line}</p>
              </div>

              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-2xl md:text-3xl font-black text-neutral-900 dark:text-white">₹{option.price}</span>
                {discount > 0 && (
                  <>
                    <span className="text-sm text-neutral-600 dark:text-neutral-400 line-through">₹{option.mrp}</span>
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">{discount}% OFF</span>
                  </>
                )}
                <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">{netLabel(option.netWeight)}</span>
              </div>

              {options.length > 1 && (
                <div className="flex gap-2" role="group" aria-label="Pack size">
                  {options.map(o => (
                    <button
                      key={o.weight}
                      type="button"
                      aria-pressed={o.weight === option.weight}
                      onClick={() => setPack(o.weight)}
                      className={`min-h-[44px] flex-1 rounded-lg border text-xs font-bold cursor-pointer transition ${
                        o.weight === option.weight
                          ? 'border-neutral-900 dark:border-white bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
                          : 'border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200'
                      }`}
                    >
                      {o.weight} pack
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2">
                <div className="hidden md:block shrink-0">
                  <QuantityStepper
                    quantity={quantity}
                    min={1}
                    itemName={currentSlide.shortTitle}
                    onIncrement={() => setQuantity(q => q + 1)}
                    onDecrement={() => setQuantity(q => Math.max(1, q - 1))}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={!currentSlide.inStock}
                  className={`btn-buy-primary flex-1 min-h-[48px] rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-xs cursor-pointer active:scale-95 disabled:opacity-60 ${added ? 'bg-emerald-700 hover:bg-emerald-800' : ''}`}
                >
                  {!currentSlide.inStock ? 'Out of stock' : added ? (
                    <><Check className="w-4 h-4 stroke-[3]" /><span>Added to Cart</span></>
                  ) : (
                    <><span>Add to Cart</span><ArrowRight className="w-4 h-4" /></>
                  )}
                </button>
              </div>

              {/* Phones already show the slot in the location bar */}
              {delivery.nextSlot && (
                <p className="hidden md:flex items-center gap-1.5 text-sm text-neutral-700 dark:text-neutral-300" data-testid="hero-next-slot">
                  <Clock className="w-4 h-4 shrink-0" /> Next delivery slot: {delivery.nextSlot}
                </p>
              )}

              <button
                type="button"
                onClick={() => onExploreCategory(category?.value || 'All')}
                className="w-full min-h-[44px] text-sm font-bold text-neutral-800 dark:text-neutral-200 underline underline-offset-4 cursor-pointer"
              >
                Explore all {category?.label || 'cuts'}
              </button>
            </div>
          </div>
        </div>
      </section>

    </div>
  );
};
