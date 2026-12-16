import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Truck,
} from 'lucide-react';
import type { Product } from '../types';
import { useCart } from '../context/CartContext';
import { useSound } from '../context/SoundContext';
import { getProductWeightOptions } from '../utils/weightUtils';
import { QuantityStepper } from './QuantityStepper';

const FreshnessStudio3D = lazy(() => import('./FreshnessStudio3D'));

interface HeroSectionProps {
  products: Product[];
  onExploreCategory: (category: string) => void;
  pincode?: string;
}

const HERO_PICK_IDS = ['prod_1', 'prod_4', 'prod_6', 'prod_3', 'prod_2'];
const SLIDE_MS = 5500;

export const HeroSection: React.FC<HeroSectionProps> = ({ products, onExploreCategory }) => {
  const { items, addItem, updateQuantity } = useCart();
  const { playPopSound } = useSound();

  const slides = useMemo(() => {
    const picked = HERO_PICK_IDS
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));
    const list = picked.length > 0 ? picked : products.slice(0, 5);
    return list;
  }, [products]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [engaged, setEngaged] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [selectedWeights, setSelectedWeights] = useState<Record<string, string>>({});
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [addToBoxTrigger, setAddToBoxTrigger] = useState(0);
  const [boxToast, setBoxToast] = useState(false);
  const [enable3D, setEnable3D] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const safeIndex = slides.length > 0 ? currentIndex % slides.length : 0;
  const activeProduct = slides[safeIndex];

  // Progressive enhancement: load Three.js + GSAP on first user interaction so initial `/` bundle stays <= 170 KB gzipped
  useEffect(() => {
    if (enable3D) return;
    const activate = () => setEnable3D(true);
    window.addEventListener('pointermove', activate, { once: true, passive: true });
    window.addEventListener('pointerdown', activate, { once: true, passive: true });
    window.addEventListener('touchstart', activate, { once: true, passive: true });
    window.addEventListener('scroll', activate, { once: true, passive: true });
    window.addEventListener('keydown', activate, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointermove', activate);
      window.removeEventListener('pointerdown', activate);
      window.removeEventListener('touchstart', activate);
      window.removeEventListener('scroll', activate);
      window.removeEventListener('keydown', activate);
    };
  }, [enable3D]);

  useEffect(() => {
    if (engaged || isHovered || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % slides.length);
    }, SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [engaged, isHovered, slides.length]);

  if (!activeProduct) return null;

  const options = getProductWeightOptions(activeProduct);
  const currentWeight = selectedWeights[activeProduct.id] || options[0]?.weight || activeProduct.unit || '500g';
  const activeOpt = options.find((o) => o.weight === currentWeight) || options[0];
  const price = activeOpt ? activeOpt.price : activeProduct.price;
  const mrp = activeOpt ? activeOpt.mrp : activeProduct.mrp || 0;
  const off = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
  const inCart = items.find(
    (i) => i.product.id === activeProduct.id && (i.selectedWeight || i.product.unit || '500g') === (activeOpt?.weight || currentWeight)
  );
  const qty = inCart?.quantity || 0;
  const imgSrc = activeProduct.image || activeProduct.imageUrl || `/images/products/${activeProduct.id}.webp`;

  const goTo = (nextIdx: number) => {
    setEngaged(true);
    setCurrentIndex((nextIdx + slides.length) % slides.length);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setPointer({ x, y });
  };

  const handleAddToBox = () => {
    playPopSound();
    addItem(activeProduct, 1, activeProduct.cutStyle, activeOpt?.weight || currentWeight, price, mrp);
    setAddToBoxTrigger((n) => n + 1);
    setBoxToast(true);
    window.setTimeout(() => setBoxToast(false), 1800);
  };

  return (
    <section
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setPointer({ x: 0, y: 0 });
      }}
      onPointerMove={handlePointerMove}
      className="relative overflow-hidden rounded-3xl bg-[#0B0C10] border border-white/10 shadow-2xl text-white"
    >
      {/* Atmospheric crimson & chilled-blue studio glow */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full bg-[#E31845]/20 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-24 right-0 w-96 h-96 rounded-full bg-[#87DFFF]/10 blur-3xl" aria-hidden="true" />

      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center p-5 sm:p-8 lg:p-10">
        {/* Left: Editorial Copy & Product Controls */}
        <div className="lg:col-span-6 space-y-4 sm:space-y-5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.16em] text-[#FF6B8A]">
            <Sparkles className="w-4 h-4" />
            <span>Chef&apos;s Spotlight</span>
          </div>

          <div>
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.06]">
              <span className="text-white block">Fresh Cuts.</span>
              <span className="text-[#E31845] block">Better Meals.</span>
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-[#A7AFBD] max-w-lg leading-relaxed">
              {activeProduct.description || 'Premium-quality meat and seafood, prepared fresh for your kitchen.'}
            </p>
          </div>

          {/* Active 3D Product Details */}
          <div className="rounded-2xl bg-[#15171D]/90 border border-white/10 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#87DFFF]">{activeProduct.category}</p>
                <h2 className="text-lg sm:text-xl font-extrabold text-white">{activeProduct.name}</h2>
              </div>
              <div className="text-right">
                <div className="flex items-baseline gap-2 justify-end">
                  <span className="text-xl sm:text-2xl font-black text-white">₹{price}</span>
                  {mrp > price && <span className="text-xs text-[#A7AFBD] line-through">₹{mrp}</span>}
                </div>
                {off > 0 && (
                  <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-[#E31845] text-white text-xs font-extrabold">
                    {off}% OFF
                  </span>
                )}
              </div>
            </div>

            {options.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {options.slice(0, 3).map((o) => {
                  const selected = o.weight === (activeOpt?.weight || currentWeight);
                  return (
                    <button
                      key={o.weight}
                      type="button"
                      onClick={() => {
                        setEngaged(true);
                        setSelectedWeights((prev) => ({ ...prev, [activeProduct.id]: o.weight }));
                      }}
                      className={`min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-full text-xs font-bold border transition cursor-pointer ${
                        selected
                          ? 'bg-[#E31845] text-white border-[#E31845]'
                          : 'bg-[#0B0C10] text-[#A7AFBD] border-white/15 hover:border-white/40'
                      }`}
                    >
                      {o.weight}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {qty === 0 ? (
                <button
                  type="button"
                  onClick={handleAddToBox}
                  className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#E31845] hover:bg-[#c8133b] active:scale-95 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-lg shadow-[#E31845]/25 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add to Box</span>
                </button>
              ) : (
                <QuantityStepper
                  quantity={qty}
                  onIncrement={() => updateQuantity(inCart!.id || activeProduct.id, qty + 1)}
                  onDecrement={() => updateQuantity(inCart!.id || activeProduct.id, qty - 1)}
                  itemName={activeProduct.name}
                />
              )}

              <button
                type="button"
                onClick={() => onExploreCategory(activeProduct.category)}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition cursor-pointer"
              >
                <span>Explore Fresh Cuts</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {boxToast && (
                <span className="text-xs font-bold text-[#87DFFF]" role="status">
                  Added to box
                </span>
              )}
            </div>
          </div>

          {/* Trust Strip */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold text-[#A7AFBD] pt-1">
            <span className="inline-flex items-center gap-1.5">
              <Snowflake className="w-3.5 h-3.5 text-[#87DFFF]" />
              Chilled Delivery
            </span>
            <span className="hidden sm:inline text-white/20">|</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#E31845]" />
              Freshly Prepared
            </span>
            <span className="hidden sm:inline text-white/20">|</span>
            <span className="inline-flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-[#87DFFF]" />
              Scheduled Slots
            </span>
          </div>
        </div>

        {/* Right: 3D Freshness Studio Stage */}
        <div ref={stageRef} className="lg:col-span-6 relative flex flex-col items-center">
          {/* Top-right Chilled Pill (no numeric temp literal) */}
          <div className="self-end mb-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#15171D]/90 border border-[#87DFFF]/40 text-[#87DFFF] text-xs font-bold">
            <Snowflake className="w-3.5 h-3.5" />
            <span>CHILLED COLD BOX</span>
          </div>

          <div className="relative w-full h-[270px] sm:h-[340px] lg:h-[400px] rounded-2xl bg-gradient-to-b from-[#15171D]/60 to-[#0B0C10] border border-white/10 overflow-hidden">
            {enable3D ? (
              <Suspense
                fallback={
                  <div className="w-full h-full flex items-center justify-center p-4">
                    <img
                      src={imgSrc}
                      alt={activeProduct.name}
                      className="w-56 h-56 sm:w-72 sm:h-72 object-cover rounded-full border-2 border-[#E31845]/50 shadow-2xl"
                    />
                  </div>
                }
              >
                <FreshnessStudio3D
                  productId={activeProduct.id}
                  imageUrl={imgSrc}
                  productName={activeProduct.name}
                  category={activeProduct.category}
                  addToBoxTrigger={addToBoxTrigger}
                  pointer={pointer}
                />
              </Suspense>
            ) : (
              <div className="w-full h-full flex items-center justify-center p-4">
                <div className="relative flex items-center justify-center">
                  <div className="absolute -inset-6 rounded-full bg-[#E31845]/15 blur-2xl" aria-hidden="true" />
                  <img
                    src={imgSrc}
                    alt={activeProduct.name}
                    className="relative w-56 h-56 sm:w-72 sm:h-72 object-cover rounded-full border-2 border-[#E31845]/50 shadow-2xl"
                    onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/images/hero_banner_meat.webp'; }}
                  />
                </div>
              </div>
            )}

            {/* Left / Right Arrows */}
            <button
              type="button"
              onClick={() => goTo(safeIndex - 1)}
              aria-label="Previous culinary cut"
              className="absolute left-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] w-11 h-11 rounded-full bg-[#15171D]/85 border border-white/15 hover:border-[#E31845] flex items-center justify-center text-white transition cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => goTo(safeIndex + 1)}
              aria-label="Next culinary cut"
              className="absolute right-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] w-11 h-11 rounded-full bg-[#15171D]/85 border border-white/15 hover:border-[#E31845] flex items-center justify-center text-white transition cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Product Switcher Pills (wrapped cleanly, no horizontal overflow) */}
          <div className="mt-3 w-full flex flex-wrap items-center justify-center gap-2">
            {slides.map((slide, idx) => {
              const isActive = idx === safeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => goTo(idx)}
                  aria-label={`Show ${slide.name}`}
                  aria-pressed={isActive}
                  className={`min-h-[44px] px-3 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap transition cursor-pointer inline-flex items-center gap-2 ${
                    isActive
                      ? 'bg-[#E31845] text-white border-[#E31845]'
                      : 'bg-[#15171D] text-[#A7AFBD] border-white/10 hover:border-white/30 hover:text-white'
                  }`}
                >
                  <img
                    src={slide.image || slide.imageUrl || `/images/products/${slide.id}.webp`}
                    alt=""
                    className="w-6 h-6 rounded-full object-cover shrink-0"
                    onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/images/hero_banner_meat.webp'; }}
                  />
                  <span>{slide.name.split('(')[0].trim()}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
